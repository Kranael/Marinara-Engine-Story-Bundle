// The content rating of a chat decides which connections it may use, on every path to a key. An NSFW chat must never
// reach a Claude, ChatGPT or Grok subscription or Anthropic's API; an SFW chat must never spend money per request.
// No model is called here: the rule sits where the key is handed out, before any provider exists.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-content-rating-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const {
  chatRatingMetadata,
  connectionsForContentRating,
  contentRatingConflict,
  createConnectionSchema,
  ENGINE_OWNED_METADATA_KEY_PREFIXES,
} = await import("../../../packages/shared/src/index.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { assertActiveChatConnectionsFit, ContentRatingConnectionError, runInChatRatingScope } =
  await import("../../../packages/server/src/services/generation/content-rating-context.js");
const { resolveAgentConnectionRequest } =
  await import("../../../packages/server/src/services/generation/agent-resolution.js");
const { migrateStoryBundleRatingRow } =
  await import("../../../packages/server/src/db/story-bundle-scenario-migration.js");

// An installed package may not claim the metadata keys the rating lives in.
for (const key of Object.keys(
  chatRatingMetadata({ rating: "sfw", agentConnectionId: null, fallbackConnectionId: null }),
)) {
  assert.ok(
    ENGINE_OWNED_METADATA_KEY_PREFIXES.some(
      (prefix) => key.startsWith(prefix) && /^[A-Z]/u.test(key.slice(prefix.length)),
    ),
    `${key} is reserved for the Engine`,
  );
}

// The rule itself.
for (const provider of ["claude_subscription", "openai_chatgpt", "grok_subscription"]) {
  assert.equal(contentRatingConflict({ provider }, "nsfw"), "nsfw_subscription", provider);
  assert.equal(contentRatingConflict({ provider }, "sfw"), null, provider);
}
assert.equal(contentRatingConflict({ provider: "anthropic" }, "nsfw"), "nsfw_anthropic");
assert.equal(
  contentRatingConflict({ provider: "custom", baseUrl: "https://api.anthropic.com/v1" }, "nsfw"),
  "nsfw_anthropic",
  "a custom address to Anthropic is still Anthropic",
);
assert.equal(contentRatingConflict({ provider: "nanogpt" }, "nsfw"), null);
assert.equal(contentRatingConflict({ provider: "nanogpt" }, "sfw"), "sfw_pay_per_use");
assert.equal(
  contentRatingConflict({ provider: "custom", baseUrl: "https://router.example.com/v1" }, "sfw"),
  "sfw_pay_per_use",
);
for (const rating of ["sfw", "nsfw"] as const) {
  assert.equal(contentRatingConflict({ provider: "custom", baseUrl: "http://127.0.0.1:5001/v1" }, rating), null);
  assert.equal(contentRatingConflict({ provider: "image_generation" }, rating), null, "pictures are not rated");
}

// Bundles saved before the rating moved out of the Game setup.
assert.equal(migrateStoryBundleRatingRow({ gameConfig: JSON.stringify({ rating: "nsfw" }) }).rating, "nsfw");
assert.equal("rating" in migrateStoryBundleRatingRow({ gameConfig: null }), false);
assert.equal(
  "rating" in migrateStoryBundleRatingRow({ gameConfig: JSON.stringify({ rating: "sfw" }) }),
  false,
  "the old editor filled in sfw by itself, so the user is asked instead",
);
assert.equal(
  migrateStoryBundleRatingRow({ rating: null, gameConfig: JSON.stringify({ rating: "nsfw" }) }).rating,
  null,
  "a row that already has the column keeps it",
);

const db = await createFileNativeDB();
try {
  const connections = createConnectionsStorage(db);
  const chats = createChatsStorage(db);
  const connect = async (name: string, provider: string, flags: Record<string, unknown> = {}) => {
    const row = await connections.create(
      createConnectionSchema.parse({ name, provider, model: `${name}-model`, apiKey: "test-key", ...flags }),
    );
    assert.ok(row?.id, name);
    return row.id as string;
  };
  const claude = await connect("Claude plan", "claude_subscription", { defaultForAgents: true, fallbackForMain: true });
  const chatgpt = await connect("ChatGPT plan", "openai_chatgpt", { fallbackForAgents: true, useForRandom: true });
  const nano = await connect("NanoGPT", "nanogpt", { useForRandom: true });
  const nanoCheap = await connect("NanoGPT cheap", "nanogpt");

  const startChat = async (
    connectionId: string,
    policy?: { rating: "sfw" | "nsfw"; agentConnectionId: string | null; fallbackConnectionId: string | null },
  ) => {
    const chat = await chats.create({
      name: "Rated",
      mode: "roleplay",
      characterIds: [],
      groupId: null,
      personaId: null,
      promptPresetId: null,
      connectionId,
    });
    assert.ok(chat);
    if (policy) await chats.patchMetadata(chat.id, chatRatingMetadata(policy));
    return chat.id;
  };
  const blocked = (conflict: string) => (error: unknown) =>
    error instanceof ContentRatingConnectionError && error.statusCode === 409 && error.params.conflict === conflict;

  const nsfw = await startChat(nano, { rating: "nsfw", agentConnectionId: nanoCheap, fallbackConnectionId: null });
  await runInChatRatingScope(nsfw, async () => {
    assert.equal((await connections.getWithKey(nano))?.id, nano);
    await assert.rejects(connections.getWithKey(claude), blocked("nsfw_subscription"));
    await assert.rejects(connections.getWithKey(chatgpt), blocked("nsfw_subscription"));
    assert.equal((await connections.getDefaultForAgents())?.id, nanoCheap, "agents use the chat's own choice");
    assert.equal(await connections.getFallbackForMain(), null, "the global Claude fallback is not used");
    assert.equal(await connections.getFallbackForAgents(), null, "the global ChatGPT fallback is not used");
    assert.deepEqual(
      (await connections.listRandomPool()).map((row: { id: string }) => row.id),
      [nano],
      "the random pool only draws allowed connections",
    );
    await assertActiveChatConnectionsFit(db, connections, nano);
    await assert.rejects(assertActiveChatConnectionsFit(db, connections, claude), blocked("nsfw_subscription"));
    // Work that outlives the call that started it stays in its chat.
    await new Promise((resolve) => setTimeout(resolve, 1));
    await assert.rejects(connections.getWithKey(claude), blocked("nsfw_subscription"));
  });

  // A stored choice that does not fit (hand-edited, imported) stops the turn instead of being used or skipped.
  const broken = await startChat(nano, { rating: "nsfw", agentConnectionId: claude, fallbackConnectionId: chatgpt });
  await runInChatRatingScope(broken, async () => {
    await assert.rejects(assertActiveChatConnectionsFit(db, connections, nano), blocked("nsfw_subscription"));
    await assert.rejects(connections.getDefaultForAgents(), blocked("nsfw_subscription"));
    await assert.rejects(connections.getFallbackForMain(), blocked("nsfw_subscription"));
  });

  const sfw = await startChat(claude, { rating: "sfw", agentConnectionId: null, fallbackConnectionId: chatgpt });
  await runInChatRatingScope(sfw, async () => {
    assert.equal((await connections.getWithKey(claude))?.id, claude);
    assert.equal(await connections.getDefaultForAgents(), null, "no agents choice: agents use the chat's Model");
    assert.equal((await connections.getFallbackForMain())?.id, chatgpt);
    await assert.rejects(connections.getWithKey(nano), blocked("sfw_pay_per_use"));
  });

  // Two chats at once never see each other's rating.
  await Promise.all([
    runInChatRatingScope(nsfw, () => assert.rejects(connections.getWithKey(claude), blocked("nsfw_subscription"))),
    runInChatRatingScope(sfw, async () => assert.equal((await connections.getWithKey(claude))?.id, claude)),
  ]);

  // Chats without a rating, and work outside a chat, behave as before.
  const unrated = await startChat(nano);
  await runInChatRatingScope(unrated, async () => {
    assert.equal((await connections.getWithKey(claude))?.id, claude);
    assert.equal((await connections.getDefaultForAgents())?.id, claude);
    assert.equal((await connections.getFallbackForMain())?.id, claude);
  });
  assert.equal((await connections.getDefaultForAgents())?.id, claude);

  // An agent's own global connection never overrides the chat's choice.
  const agentRequest = (chatMetadata: Record<string, unknown>) =>
    resolveAgentConnectionRequest({
      agentType: "prose-guardian",
      configuredConnectionId: claude,
      defaultAgentConnectionId: claude,
      chatMetadata,
      localSidecarAvailable: false,
    });
  assert.equal(
    agentRequest(chatRatingMetadata({ rating: "nsfw", agentConnectionId: nanoCheap, fallbackConnectionId: null })),
    nanoCheap,
  );
  assert.equal(
    agentRequest(chatRatingMetadata({ rating: "nsfw", agentConnectionId: null, fallbackConnectionId: null })),
    null,
  );
  assert.equal(agentRequest({}), claude);

  assert.deepEqual(
    connectionsForContentRating(await connections.list(), "nsfw")
      .map((row: { id: string }) => row.id)
      .sort(),
    [nano, nanoCheap].sort(),
    "the start dialog offers exactly what the server accepts",
  );
} finally {
  await db._fileStore.close();
  rmSync(dataDir, { recursive: true, force: true });
}
