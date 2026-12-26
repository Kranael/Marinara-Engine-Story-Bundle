// SFW and NSFW never mix: a chat's rating is final, a bundle's is once it holds anything, a character fits only worlds
// with its own tag, an imported file never tags anything, and Professor Mari reads one rating only. Her part runs a
// whole prompt against a local HTTP server, so it checks the request that would really leave the Engine.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = realpathSync(mkdtempSync(join(tmpdir(), "marinara-separation-")));
const dataDir = join(root, "data");
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const { characterRatingRejection, chatRatingMetadata, createConnectionSchema, PROFESSOR_MARI_ID } =
  await import("../../../packages/shared/src/index.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { characters, chats: chatRows } = await import("../../../packages/server/src/db/schema/index.js");
const { runWithRatingVisibility } = await import("../../../packages/server/src/platform/rating-visibility.js");
const { workspacePolicyPaths } = await import("../../../packages/server/src/platform/workspace-shell-sandbox.js");
const { importCharacter, importPersona } =
  await import("../../../packages/server/src/services/import/marinara.importer.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCharacterCatalog } = await import("../../../packages/server/src/services/storage/character-catalog.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createStoryBundlesStorage } =
  await import("../../../packages/server/src/services/storage/story-bundles.storage.js");
const { assertBundleChangeFits, rateStoryBundle } =
  await import("../../../packages/server/src/services/story-bundles/story-bundle-rating.js");
const { serializeBundle } = await import("../../../packages/server/src/routes/story-bundles.routes.js");
const { ContentRatingRejectedError } =
  await import("../../../packages/server/src/services/generation/content-rating-characters.js");
const { ContentRatingConnectionError, runInCharacterRatingScope, runInChatRatingScope } =
  await import("../../../packages/server/src/services/generation/content-rating-context.js");
const { countHiddenFromMari, restartProfessorMariChat } =
  await import("../../../packages/server/src/services/professor-mari/home-chats.js");
const { getMariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
const { ProfessorMariWorkspaceService } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");

const rejected = (reason: string) => (error: unknown) =>
  error instanceof ContentRatingRejectedError && error.statusCode === 409 && error.params.reason === reason;

assert.equal(characterRatingRejection(null, "sfw"), "character_untagged");
assert.equal(characterRatingRejection("nsfw", "sfw"), "character_mismatch");
assert.equal(characterRatingRejection("sfw", "nsfw"), "character_mismatch");
assert.equal(characterRatingRejection("nsfw", "nsfw"), null);

const requests: string[] = [];
const provider = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    requests.push(body);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({ choices: [{ message: { role: "assistant", content: "Done." }, finish_reason: "stop" }] }),
    );
  });
});
await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));

const db = await getDB();
try {
  const cards = createCharactersStorage(db);
  const chats = createChatsStorage(db);
  const bundles = createStoryBundlesStorage(db);
  const connections = createConnectionsStorage(db);

  // A card file cannot tag itself, wherever it puts the tag.
  const card = async (name: string, secret: string) => {
    const file = { data: { name, description: secret, extensions: { contentRating: "sfw" } }, contentRating: "sfw" };
    const { id } = await importCharacter(file, db);
    assert.ok(id);
    assert.equal((await cards.getById(id))?.contentRating ?? null, null, "an import never brings a tag");
    return id;
  };
  const student = await card("Student", "SECRET-SFW-CARD");
  const dancer = await card("Dancer", "SECRET-NSFW-CARD");
  const stranger = await card("Stranger", "SECRET-UNTAGGED-CARD");
  const persona = await importPersona({ name: "Player", description: "PERSONA-TEXT" }, db);
  assert.ok(persona.id);
  assert.deepEqual(await cards.setContentRating([student, persona.id, PROFESSOR_MARI_ID], "sfw"), [student]);
  await cards.setContentRating([dancer], "nsfw");
  const copy = await cards.duplicateCharacter(dancer);
  assert.equal(copy?.contentRating, "nsfw", "a copy keeps the tag");
  await cards.update(dancer, { description: "SECRET-NSFW-CARD edited" });
  assert.equal((await cards.getById(dancer))?.contentRating, "nsfw", "editing a card keeps the tag");

  // Bundles.
  const empty = await bundles.create({ name: "Empty", imagePath: null, rating: "sfw" });
  assert.ok(empty);
  await assertBundleChangeFits(db, serializeBundle(empty), { rating: "nsfw" });
  await assertBundleChangeFits(db, serializeBundle(empty), { characterIds: [student] });
  await assert.rejects(
    assertBundleChangeFits(db, serializeBundle(empty), { characterIds: [dancer] }),
    rejected("character_mismatch"),
  );
  await assert.rejects(
    assertBundleChangeFits(db, serializeBundle(empty), { partyCharacterIds: [stranger] }),
    rejected("character_untagged"),
  );
  const scenario = { id: "s", title: "S", openingMessage: "SECRET-BUNDLE" };
  const filled = await bundles.create({ name: "Filled", imagePath: null, rating: "nsfw", scenarios: [scenario] });
  assert.ok(filled);
  await assert.rejects(
    assertBundleChangeFits(db, serializeBundle(filled), { rating: "sfw", scenarios: [] }),
    rejected("bundle_final"),
    "emptying and turning it in one save is refused too",
  );
  await assertBundleChangeFits(db, serializeBundle(filled), { rating: "nsfw", name: "Still fine" });

  const imported = await bundles.create({ name: "Old", imagePath: null, characterIds: [student, stranger] });
  assert.ok(imported);
  await assert.rejects(
    assertBundleChangeFits(db, serializeBundle(imported), { characterIds: [student, stranger, dancer] }),
    rejected("bundle_unrated"),
  );
  await assert.rejects(rateStoryBundle(db, serializeBundle(imported), "sfw", []), rejected("character_untagged"));
  await assert.rejects(
    rateStoryBundle(db, serializeBundle(imported), "nsfw", [stranger]),
    rejected("character_mismatch"),
  );
  assert.equal((await cards.getById(stranger))?.contentRating ?? null, null, "a refused rating tags nothing");
  assert.equal((await bundles.getById(imported.id))?.rating ?? null, null);
  assert.equal((await rateStoryBundle(db, serializeBundle(imported), "sfw", [stranger]))?.rating, "sfw");
  assert.equal((await cards.getById(stranger))?.contentRating, "sfw");
  await db.update(characters).set({ contentRating: null }).where(eq(characters.id, stranger));

  // Chats.
  const newChat = async (name: string, characterIds: string[], rating?: "sfw" | "nsfw") => {
    const chat = await chats.create({
      name,
      mode: "roleplay",
      characterIds,
      groupId: null,
      personaId: null,
      promptPresetId: null,
      connectionId: null,
    });
    assert.ok(chat);
    if (rating) {
      const policy = { rating, agentConnectionId: null, fallbackConnectionId: null };
      await chats.patchMetadata(chat.id, chatRatingMetadata(policy));
    }
    await chats.createMessage({ chatId: chat.id, role: "user", characterId: null, content: `SECRET-${name}` });
    return chat.id;
  };
  const ratingOf = async (id: string) =>
    (JSON.parse(String((await chats.getById(id))?.metadata)) as { contentRating?: string }).contentRating;
  const nsfwChat = await newChat("NSFW-CHAT", [dancer], "nsfw");
  const sfwChat = await newChat("SFW-CHAT", [student], "sfw");
  const unratedChat = await newChat("UNRATED-CHAT", [stranger]);
  await chats.patchMetadata(nsfwChat, { contentRating: "sfw" });
  assert.equal(await ratingOf(nsfwChat), "nsfw", "a patch cannot turn a chat");
  await chats.patchMetadata(nsfwChat, { contentRating: null });
  await chats.updateMetadata(nsfwChat, { summary: "replaced" });
  assert.equal(await ratingOf(nsfwChat), "nsfw", "replacing the metadata cannot drop the rating");
  await assert.rejects(chats.update(sfwChat, { characterIds: [student, dancer] }), rejected("character_mismatch"));
  await assert.rejects(chats.update(sfwChat, { characterIds: [student, stranger] }), rejected("character_untagged"));
  await assert.rejects(chats.update(sfwChat, { personaCharacterId: dancer }), rejected("character_mismatch"));
  await chats.update(unratedChat, { characterIds: [stranger, dancer] });

  const address = `http://127.0.0.1:${(provider.address() as AddressInfo).port}/v1`;
  const connect = async (name: string, providerName: string, baseUrl?: string) => {
    const row = await connections.create(
      createConnectionSchema.parse({ name, provider: providerName, model: "m", apiKey: "test-key", baseUrl }),
    );
    assert.ok(row);
    return row.id as string;
  };
  const local = await connect("Local", "custom", address);
  const claude = await connect("Claude plan", "claude_subscription");

  // Before every send the members are checked again: here the tag changed after the chat began.
  await runInChatRatingScope(sfwChat, () => connections.getWithKey(local));
  await cards.setContentRating([student], "nsfw");
  await assert.rejects(
    runInChatRatingScope(sfwChat, () => connections.getWithKey(local)),
    rejected("character_mismatch"),
  );
  await cards.setContentRating([student], "sfw");

  // Tools that work on one character outside a chat.
  await assert.rejects(
    runInCharacterRatingScope(dancer, () => connections.getWithKey(claude)),
    (error: unknown) => error instanceof ContentRatingConnectionError,
  );
  assert.ok(await runInCharacterRatingScope(dancer, () => connections.getWithKey(local)));
  assert.ok(await runInCharacterRatingScope(student, () => connections.getWithKey(claude)));

  // One rating at a time, for reads and for writes.
  const names = async () =>
    (await db.select().from(characters)).map((row) => (JSON.parse(row.data) as { name: string }).name);
  await createCharacterCatalog(db).list({ limit: 50, offset: 0 });
  await runWithRatingVisibility("sfw", async () => {
    const seen = await names();
    assert.ok(seen.includes("Student") && seen.includes("Player"), "her tag and personas");
    assert.ok(!seen.includes("Dancer") && !seen.includes("Stranger"), "neither the other tag nor untagged cards");
    assert.deepEqual(
      (await chats.list()).map((chat) => chat.id),
      [sfwChat],
    );
    assert.equal(await chats.getById(nsfwChat), null);
    assert.equal((await chats.listMessages(nsfwChat)).length, 0);
    assert.equal((await chats.listMessages(unratedChat)).length, 0);
    assert.equal((await chats.listMessages(sfwChat)).length, 1);
    await db.update(characters).set({ comment: "touched" }).where(eq(characters.id, dancer));
    await db.delete(chatRows).where(eq(chatRows.id, nsfwChat));
    assert.equal((await createCharacterCatalog(db).list({ limit: 50, offset: 0 })).total, 1);
  });
  assert.notEqual((await cards.getById(dancer))?.comment, "touched", "a hidden card cannot be changed");
  assert.ok(await chats.getById(nsfwChat), "a hidden chat cannot be deleted");
  const catalog = await createCharacterCatalog(db).list({ limit: 50, offset: 0 });
  assert.equal(catalog.total, 4, "her partial view never becomes the user's catalog");

  // Her modes.
  const mari = await restartProfessorMariChat(chats, { contentRating: "sfw", connectionId: local });
  assert.ok(mari);
  assert.equal(await ratingOf(mari.id), "sfw");
  const other = await restartProfessorMariChat(chats, { contentRating: "nsfw", connectionId: local });
  assert.ok(other);
  assert.notEqual(other.id, mari.id, "another mode is another thread, even while the first is empty");
  const about = await restartProfessorMariChat(chats, { contextKey: `chat:${nsfwChat}`, connectionId: local });
  assert.ok(about);
  assert.equal(await ratingOf(about.id), "nsfw", "asked from a rated chat, she takes its mode");
  const unknown = await restartProfessorMariChat(chats, { contextKey: `chat:${unratedChat}`, connectionId: local });
  assert.ok(unknown);
  assert.equal((await ratingOf(unknown.id)) ?? null, null, "an unrated chat decides nothing");
  assert.deepEqual(await countHiddenFromMari(db, "sfw"), { characters: 3, chats: 2, storyBundles: 1 });

  const workspace = join(root, "workspace");
  mkdirSync(workspace, { recursive: true });
  const service = new ProfessorMariWorkspaceService({ db } as never);
  service.setEnabled(true, workspace);
  const ask = async (chatId: string, connectionId: string, context?: Record<string, unknown>) => {
    requests.length = 0;
    await service.prompt({
      chatId,
      connectionId,
      text: "Compare them.",
      references: [
        { kind: "character", id: student, label: "Student" },
        { kind: "character", id: dancer, label: "Dancer" },
        { kind: "character", id: stranger, label: "Stranger" },
      ] as never,
      context: context as never,
      onEvent: () => {},
    });
    return requests.join("\n");
  };
  const sfwSent = await ask(mari.id, local);
  assert.ok(sfwSent.includes("SECRET-SFW-CARD"), "an allowed card arrives");
  assert.ok(!/SECRET-NSFW|SECRET-UNTAGGED/u.test(sfwSent), "nothing of the other rating leaves the Engine");
  // The interface sends the name of the chat and the game behind her pane; the Engine must not pass a hidden one on.
  const askFrom = (context: Record<string, unknown>) =>
    ask(mari.id, local, { source: "command-center", capability: "explain", query: "Compare", ...context });
  const behind = (id: string) => ({ activeChat: { id, label: "SECRET-NSFW-NAME", mode: "roleplay" } });
  const studentCard = { resource: { kind: "character", id: student } };
  for (const context of [
    behind(nsfwChat),
    { ...behind(nsfwChat), ...studentCard },
    { ...behind(unratedChat), ...studentCard },
    { resource: { kind: "game", id: nsfwChat, label: "SECRET-NSFW-NAME" } },
  ]) {
    assert.ok(!/SECRET-NSFW/u.test(await askFrom(context)), JSON.stringify(context));
  }
  assert.ok(
    (await askFrom({ ...behind(sfwChat), ...studentCard })).includes("SECRET-NSFW-NAME"),
    "a fitting chat stays",
  );
  await assert.rejects(askFrom({ resource: { kind: "character", id: dancer }, fieldDraft: { value: "SECRET-NSFW" } }));
  const nsfwSent = await ask(other.id, local);
  assert.ok(nsfwSent.includes("SECRET-NSFW-CARD"));
  assert.ok(!/SECRET-SFW|SECRET-UNTAGGED/u.test(nsfwSent));
  requests.length = 0;
  await assert.rejects(ask(other.id, claude), (error: unknown) => error instanceof ContentRatingConnectionError);

  // Her tools: records, files and the shell. Outside a mode the same calls work, so the checks above can fail.
  const mariDb = getMariDbService(db);
  const readCard = (id: string) => mariDb.executeAction({ action: "character.get", id } as never);
  assert.ok(JSON.stringify(await readCard(dancer)).includes("SECRET-NSFW-CARD"));
  const hidden = await runWithRatingVisibility("sfw", async () => {
    try {
      return JSON.stringify(await readCard(dancer));
    } catch (error) {
      return String(error);
    }
  });
  assert.ok(!hidden.includes("SECRET-NSFW-CARD"));

  // What she creates: SFW mode tags it, NSFW mode leaves that to the user, and either way she can finish her work on it.
  type Created = { summary: { preview: Array<{ table: string; id: string }> } };
  const createCard = async (name: string, extra: Record<string, unknown> = {}) => {
    const made = await mariDb.executeAction({
      action: "character.create",
      data: { name, description: "New", ...extra },
      apply: true,
    } as never);
    const id = (made as unknown as Created).summary?.preview.find((row) => row.table === "characters")?.id;
    assert.ok(id, JSON.stringify(made));
    await mariDb.executeAction({
      action: "character.update",
      characterId: id,
      data: { description: "Finished" },
      apply: true,
    } as never);
    return id;
  };
  const tagAndText = async (id: string) => {
    const card = await cards.getById(id);
    return [card?.contentRating ?? null, card?.data.includes("Finished")];
  };
  const madeSfw = await runWithRatingVisibility("sfw", () => createCard("Made SFW"));
  assert.deepEqual(await tagAndText(madeSfw), ["sfw", true]);
  const madeNsfw = await runWithRatingVisibility("nsfw", () => createCard("Made NSFW"));
  assert.deepEqual(await tagAndText(madeNsfw), [null, true], "only the user calls a character an adult");
  await runWithRatingVisibility("nsfw", async () => assert.equal(await cards.getById(madeNsfw), null));
  await runWithRatingVisibility("sfw", async () => {
    const [row] = await db.select().from(characters).where(eq(characters.id, madeSfw));
    await db
      .insert(characters)
      .values({ ...row!, id: dancer })
      .onConflictDoUpdate({ target: characters.id, set: { comment: "touched" } });
  });
  assert.notEqual((await cards.getById(dancer))?.comment, "touched", "an upsert cannot reach a hidden card either");

  const editCard = (id: string, data: Record<string, unknown>) =>
    mariDb.executeAction({ action: "character.update", characterId: id, data, apply: true } as never);
  await runWithRatingVisibility("nsfw", () => editCard(dancer, { personality: "Finished" }));
  assert.deepEqual(await tagAndText(dancer), ["nsfw", true], "an edit keeps the user's tag");
  const retag = await mariDb
    .executeAction({
      action: "db.patch",
      table: "characters",
      id: dancer,
      patch: { contentRating: "sfw" },
      apply: true,
    } as never)
    .catch((error: unknown) => String(error));
  assert.equal(
    (await cards.getById(dancer))?.contentRating,
    "nsfw",
    `she cannot change a tag: ${JSON.stringify(retag)}`,
  );

  const inside = join(workspace, "data");
  mkdirSync(join(inside, "storage"), { recursive: true });
  writeFileSync(join(inside, "storage", "characters.json"), "SECRET-FILE\n");
  process.env.DATA_DIR = inside;
  process.env.FILE_STORAGE_DIR = join(inside, "storage");
  const run = async (name: string, args: Record<string, unknown>) =>
    JSON.stringify(
      await service.executeWorkspaceCommand(
        { id: name, name, arguments: args } as never,
        new AbortController().signal,
        [],
        () => {},
        [],
      ),
    );
  assert.ok((await run("read", { path: "data/storage/characters.json" })).includes("SECRET-FILE"));
  await runWithRatingVisibility("sfw", async () => {
    for (const [name, args] of [
      ["read", { path: "data/storage/characters.json" }],
      ["grep", { pattern: "SECRET" }],
      ["grep", { pattern: "SECRET", path: "data" }],
      ["copy", { source: "data/storage/characters.json", destination: "copy.json" }],
    ] as const) {
      assert.ok(!(await run(name, args)).includes("SECRET-FILE"), `${name} ${JSON.stringify(args)}`);
    }
    assert.ok((await workspacePolicyPaths(workspace)).forbidden.includes(inside), "the shell sees an empty folder");
  });
  assert.ok(!(await workspacePolicyPaths(workspace)).forbidden.includes(inside));
} finally {
  await closeDB();
  provider.close();
  rmSync(root, { recursive: true, force: true });
}
console.info("Content separation regressions passed.");
