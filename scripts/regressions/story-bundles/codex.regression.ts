// Codex: only released entries of the chat's own lorebooks reach the reader, and the right words lead to them.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-codex-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const { createCodexMatcher } = await import("../../../packages/client/src/lib/codex-matches.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { listChatCodex, setCodexEntries } = await import("../../../packages/server/src/services/lorebook/codex.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createChatSchema, createLorebookEntrySchema, createLorebookSchema } =
  await import("../../../packages/shared/src/index.js");

const entry = (id: string, terms: string[], caseSensitive = false) => ({
  id,
  name: terms[0]!,
  terms,
  caseSensitive,
  text: "",
  image: null,
});
const find = createCodexMatcher([
  entry("harbor", ["Harbor"]),
  entry("old", ["Old Harbor", "Alter Hafen"]),
  entry("rose", ["Rose"], true),
  entry("short", ["Al"]),
  entry("odd", ["C++ (Guild)"]),
  entry("umlaut", ["Öl" + "mühle"]),
]);
const hits = (text: string) => find(text).map((m) => `${m.entry.id}:${text.slice(m.start, m.end)}`);
assert.deepEqual(hits("The old  harbor, then the Harbor, the harbor again."), ["old:old  harbor", "harbor:Harbor"]);
assert.deepEqual(hits("Harbormaster and roses, a rose."), [], "whole words, and case where the entry asks for it");
assert.deepEqual(hits("A Rose. Al waits."), ["rose:Rose"], "two letters are too few");
assert.deepEqual(hits("The C++ (Guild) and die Ölmühle."), ["odd:C++ (Guild)", "umlaut:Ölmühle"]);

const db = await createFileNativeDB();
try {
  const books = createLorebooksStorage(db);
  const makeBook = async (name: string) =>
    (await books.create(createLorebookSchema.parse({ name }))) as unknown as { id: string };
  const makeEntry = async (lorebookId: string, name: string, extra: Record<string, unknown> = {}) =>
    (await books.createEntry(
      createLorebookEntrySchema.parse({ lorebookId, name, content: `About ${name}, {{user}}.`, ...extra }),
    )) as unknown as { id: string };
  const book = await makeBook("World");
  const other = await makeBook("Elsewhere");
  const harbor = await makeEntry(book.id, "Harbor", { keys: ["docks"], dynamicState: { kept: 1 } });
  const secret = await makeEntry(book.id, "Murderer");
  const foreign = await makeEntry(other.id, "Moon", { dynamicState: { codex: true } });
  const chats = createChatsStorage(db);
  const chat = (await chats.create(createChatSchema.parse({ name: "Chat", mode: "roleplay", characterIds: [] })))!;
  await chats.patchMetadata(chat.id, { activeLorebookIds: [book.id] });

  assert.deepEqual(await listChatCodex(db, chat.id), [], "nothing shows until the user releases it");
  assert.deepEqual(await setCodexEntries(db, book.id, [harbor.id, foreign.id], true), { updated: 1 });
  const shown = (await listChatCodex(db, chat.id))!;
  assert.deepEqual(
    shown.map(({ name, terms, text }) => ({ name, terms, text })),
    [{ name: "Harbor", terms: ["Harbor", "docks"], text: "About Harbor, User." }],
  );
  assert.ok(!JSON.stringify(shown).includes(secret.id));
  const stored = (await books.getEntry(harbor.id)) as unknown as { dynamicState: unknown };
  assert.deepEqual(stored.dynamicState, { kept: 1, codex: true });
  await setCodexEntries(db, book.id, [harbor.id], false);
  assert.deepEqual(await listChatCodex(db, chat.id), []);
  assert.equal(await listChatCodex(db, "missing"), null);
} finally {
  await db._fileStore.close();
  rmSync(dataDir, { recursive: true, force: true });
}
