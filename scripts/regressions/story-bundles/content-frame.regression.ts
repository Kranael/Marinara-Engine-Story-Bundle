// What a rated world sends: its content frame first, once, on every text request of the chat, and the rating macros.
// A local HTTP server stands in for the provider, so this checks the request that really leaves the Engine.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-content-frame-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const {
  buildContentFrame,
  chatRatingMetadata,
  CONTENT_FRAME_HEADINGS,
  CONTENT_FRAMES_SETTINGS_KEY,
  createConnectionSchema,
  DEFAULT_CONTENT_FRAMES,
  resolveMacros,
  withContentFrame,
} = await import("../../../packages/shared/src/index.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createLLMProvider } = await import("../../../packages/server/src/services/llm/provider-registry.js");
const { ratedNegativePrompt, runInChatRatingScope } =
  await import("../../../packages/server/src/services/generation/content-rating-context.js");

// Text: the bundle adds to the standing rules, an empty replacement never switches them off.
assert.ok(buildContentFrame("sfw", { sfw: "  " }).includes(DEFAULT_CONTENT_FRAMES.sfw));
assert.ok(buildContentFrame("sfw", {}, "Es ist Winter.").endsWith("Ergänzung für diese Welt:\nEs ist Winter."));
const once = withContentFrame([{ role: "user", content: "Hallo" }], buildContentFrame("sfw"));
assert.deepEqual(withContentFrame(once, buildContentFrame("sfw")), once, "the frame is never added twice");

// Macros.
const macroContext = { user: "U", char: "C", characters: ["C"], variables: {} };
const macro = (text: string, contentRating?: "sfw" | "nsfw") => resolveMacros(text, { ...macroContext, contentRating });
assert.equal(macro("{{rating}}|{{isNsfw}}", "nsfw"), "nsfw|true");
assert.equal(macro("{{rating}}|{{isNsfw}}", "sfw"), "sfw|false");
assert.equal(macro("{{rating}}|{{isNsfw}}"), "|false");
assert.equal(macro("{{#if isNsfw}}A{{else}}B{{/if}}", "nsfw"), "A");
assert.equal(macro("{{#if isNsfw}}A{{else}}B{{/if}}", "sfw"), "B");
assert.equal(macro('{{#if rating == "sfw"}}A{{else}}B{{/if}}', "sfw"), "A");

type Sent = { messages: Array<{ role: string; content: string }> };
const sent: Sent[] = [];
const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    sent.push(JSON.parse(body) as Sent);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] }),
    );
  });
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;

const db = await createFileNativeDB();
try {
  const connections = createConnectionsStorage(db);
  const chats = createChatsStorage(db);
  const connection = await connections.create(
    createConnectionSchema.parse({ name: "Local", provider: "custom", baseUrl, model: "test-model", apiKey: "" }),
  );
  assert.ok(connection?.id);
  const createChat = async (rating: "sfw" | "nsfw" | null) => {
    const chat = await chats.create({
      name: "Framed",
      mode: "roleplay",
      characterIds: [],
      groupId: null,
      personaId: null,
      promptPresetId: null,
      connectionId: connection.id as string,
    });
    assert.ok(chat);
    if (rating) {
      await chats.patchMetadata(
        chat.id,
        chatRatingMetadata({ rating, agentConnectionId: null, fallbackConnectionId: null, note: "Es ist Winter." }),
      );
    }
    return chat.id;
  };
  /** A request as an agent or summary makes it: fetch the key, build the provider, ask. */
  const ask = async (chatId: string) => {
    sent.length = 0;
    await runInChatRatingScope(chatId, async () => {
      const conn = await connections.getWithKey(connection.id as string);
      assert.ok(conn);
      const provider = createLLMProvider(conn.provider, baseUrl, conn.apiKey);
      await provider.chatComplete(
        [
          { role: "system", content: "Du bist ein Agent." },
          { role: "user", content: "Los." },
        ],
        { model: "test-model", stream: false },
      );
    });
    assert.equal(sent.length, 1);
    return sent[0]!.messages;
  };

  const sfwChat = await createChat("sfw");
  const framed = await ask(sfwChat);
  assert.equal(framed[0]?.role, "system");
  assert.ok(framed[0]?.content.startsWith(CONTENT_FRAME_HEADINGS.sfw));
  assert.ok(framed[0]?.content.includes("Es ist Winter."));
  assert.ok(framed.some((message) => message.content.includes("Du bist ein Agent.")));

  const nsfwChat = await createChat("nsfw");
  assert.ok((await ask(nsfwChat))[0]?.content.startsWith(CONTENT_FRAME_HEADINGS.nsfw));

  // The user's own text replaces the standard one, under the same heading.
  await createAppSettingsStorage(db).set(CONTENT_FRAMES_SETTINGS_KEY, JSON.stringify({ sfw: "Eigener Text." }));
  const replaced = await ask(sfwChat);
  assert.ok(replaced[0]?.content.startsWith(`${CONTENT_FRAME_HEADINGS.sfw}\nEigener Text.`));

  const plain = await ask(await createChat(null));
  assert.equal(
    plain.some((message) => message.content.includes("[Inhaltsrahmen dieser Welt")),
    false,
    "a chat without a rating sends exactly what it sent before",
  );

  // Pictures of an NSFW chat always exclude childlike depictions; other chats keep their own negative prompt.
  await runInChatRatingScope(nsfwChat, async () => {
    await connections.getWithKey(connection.id as string);
    assert.match(ratedNegativePrompt(undefined) ?? "", /child/u);
    assert.match(ratedNegativePrompt("blurry") ?? "", /child.*blurry/u);
  });
  await runInChatRatingScope(sfwChat, async () => {
    await connections.getWithKey(connection.id as string);
    assert.equal(ratedNegativePrompt("blurry"), "blurry");
  });
} finally {
  await db._fileStore.close();
  await new Promise((resolve) => server.close(resolve));
  rmSync(dataDir, { recursive: true, force: true });
}
