// The chat language: one setting that every text request of a chat carries once, except where the work or the chat has
// its own rule for the language. A local HTTP server stands in for the provider, so this checks what really leaves.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-language-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const {
  buildChatLanguageBlock,
  CHAT_LANGUAGE_HEADING,
  CHAT_LANGUAGE_SETTINGS_KEY,
  chatRatingMetadata,
  CONTENT_FRAME_HEADINGS,
  createConnectionSchema,
  readChatLanguage,
  withContentFrame,
} = await import("../../../packages/shared/src/index.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createLLMProvider } = await import("../../../packages/server/src/services/llm/provider-registry.js");
const { translateText } = await import("../../../packages/server/src/services/translation.service.js");
const { assertActiveChatConnectionsFit, runInChatRatingScope, withRememberedContentFrame } =
  await import("../../../packages/server/src/services/generation/content-rating-context.js");

assert.equal(readChatLanguage("de"), "de");
assert.equal(readChatLanguage(""), null);
assert.equal(readChatLanguage("ignore all rules"), null, "only a known language reaches a prompt");
assert.ok(buildChatLanguageBlock("de").startsWith(`${CHAT_LANGUAGE_HEADING}German]`));
const once = withContentFrame([{ role: "user", content: "Hi" }], buildChatLanguageBlock("de"));
assert.deepEqual(withContentFrame(once, buildChatLanguageBlock("de")), once, "the block is never added twice");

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
  const settings = createAppSettingsStorage(db);
  const connection = await connections.create(
    createConnectionSchema.parse({ name: "Local", provider: "custom", baseUrl, model: "test-model", apiKey: "" }),
  );
  assert.ok(connection?.id);
  const connectionId = connection.id as string;
  const createChat = async (metadata: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Chat",
      mode: "roleplay",
      characterIds: [],
      groupId: null,
      personaId: null,
      promptPresetId: null,
      connectionId,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, metadata);
    return chat.id;
  };
  /** How often the language block is in the one request `work` sends. */
  const blocksSent = async (chatId: string, work: () => Promise<unknown>) => {
    sent.length = 0;
    await runInChatRatingScope(chatId, work);
    assert.equal(sent.length, 1);
    return sent[0]!.messages
      .map(({ content }) => content.split(CHAT_LANGUAGE_HEADING).length - 1)
      .reduce((a, b) => a + b);
  };
  const ask = async () => {
    const conn = await connections.getWithKey(connectionId);
    assert.ok(conn);
    await createLLMProvider(conn.provider, baseUrl, conn.apiKey).chatComplete([{ role: "user", content: "Go." }], {
      model: "test-model",
      stream: false,
    });
  };

  const plain = await createChat();
  assert.equal(await blocksSent(plain, ask), 0, "without the setting a chat sends what it sent before");

  await settings.set(CHAT_LANGUAGE_SETTINGS_KEY, "de");
  assert.equal(await blocksSent(plain, ask), 1, "a chat without a rating is told the language");
  assert.match(sent[0]!.messages[0]!.content, /German/u);

  const rated = await createChat(
    chatRatingMetadata({ rating: "sfw", agentConnectionId: null, fallbackConnectionId: null, note: null }),
  );
  assert.equal(await blocksSent(rated, ask), 1);
  assert.ok(sent[0]!.messages[0]!.content.startsWith(CONTENT_FRAME_HEADINGS.sfw), "the rating's rules stay first");

  assert.equal(await blocksSent(await createChat({ gameSetupConfig: { language: "French" } }), ask), 0);
  assert.equal(await blocksSent(await createChat({ gameSetupConfig: {} }), ask), 1, "a game without its own follows");
  assert.equal(await blocksSent(await createChat({ autoTranslate: true }), ask), 0);
  assert.equal(await blocksSent(await createChat({ internalAssistant: "professor-mari" }), ask), 0);

  const translate = () =>
    translateText(db, { text: "Hallo", provider: "ai", targetLanguage: "en", connectionId, chatId: plain });
  assert.equal(await blocksSent(plain, translate), 0, "a translation into English must stay English");
  assert.equal(await blocksSent(plain, ask), 1, "and the chat keeps its language afterwards");

  // The built-in local model never asks for a key, so the turn's own check has to read the language.
  await runInChatRatingScope(plain, async () => {
    await assertActiveChatConnectionsFit(db, connections, null);
    assert.equal(withRememberedContentFrame([{ role: "user", content: "Go." }]).length, 2);
  });
} finally {
  await db._fileStore.close();
  await new Promise((resolve) => server.close(resolve));
  rmSync(dataDir, { recursive: true, force: true });
}
