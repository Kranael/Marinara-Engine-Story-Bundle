// Story Bundle archive round trip through the real storage: export writes a .storybundle ZIP, import reads it back.
// Personas are stored as cards since storage format 11, while the archive and `importPersona` use the flat persona
// shape. An export that writes the stored card instead imports as a blank "Imported Persona" without any error, so
// this checks the persona's authored fields and not only that a persona came back.
import assert from "node:assert/strict";
import { createWriteStream, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AdmZip from "adm-zip";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-story-bundle-archive-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createCharactersStorage, flatPersonaRow } =
  await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createStoryBundlesStorage } =
  await import("../../../packages/server/src/services/storage/story-bundles.storage.js");
const { importCharacter, importPersona } =
  await import("../../../packages/server/src/services/import/marinara.importer.js");
const { buildBundleArchive } = await import("../../../packages/server/src/services/export/story-bundle-archive.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const schema = await import("../../../packages/server/src/db/schema/index.js");
const { unpackAndBootstrapBundle } =
  await import("../../../packages/server/src/services/import/story-bundle-archive-import.js");

const db = await createFileNativeDB();
try {
  const persona = await importPersona(
    {
      name: "Aiden Vale",
      comment: "Wandering mage",
      description: "A traveller with a silver staff.",
      personality: "Curious and calm.",
      appearance: "Grey cloak.",
      tags: ["mage"],
    },
    db,
  );
  const party = await importCharacter({ data: { name: "Lyra", description: "A party member." } }, db);
  const npc = await importCharacter({ data: { name: "Headmaster", description: "An NPC." } }, db);
  assert.ok(persona.id && party.id && npc.id);

  const source = await createStoryBundlesStorage(db).create({
    name: "Round trip",
    rating: "nsfw",
    ratingNote: "Alle Figuren sind über 30.",
    characterIds: [party.id, npc.id],
    partyCharacterIds: [party.id],
    personaIds: [persona.id],
    scenarios: [{ id: "scenario-1", title: "The gate", openingMessage: "The gate opens." }],
  });
  assert.ok(source);

  const archivePath = join(dataDir, "bundle.storybundle");
  assert.equal(await buildBundleArchive(source.id, db, createWriteStream(archivePath)), true);
  const { bundle, suggestedRating } = await unpackAndBootstrapBundle(archivePath, db);

  assert.equal(suggestedRating, "nsfw");
  assert.equal(bundle.rating, null, "the file only suggests its rating; the user decides");
  assert.equal(bundle.ratingNote, "Alle Figuren sind über 30.");
  // Connections are local to one install: a shared bundle must neither point into the void nor reveal the setup.
  assert.equal(/connectionId/iu.test(JSON.stringify(bundle)), false);

  assert.equal(bundle.personaIds.length, 1);
  assert.notEqual(bundle.personaIds[0], persona.id, "import creates its own persona");
  const characters = createCharactersStorage(db);
  const importedCard = await characters.getPersona(bundle.personaIds[0]!);
  assert.ok(importedCard);
  const imported = flatPersonaRow(importedCard);
  assert.equal(imported.name, "Aiden Vale");
  assert.equal(imported.comment, "Wandering mage");
  assert.equal(imported.description, "A traveller with a silver staff.");
  assert.equal(imported.personality, "Curious and calm.");
  assert.equal(imported.appearance, "Grey cloak.");
  assert.deepEqual(JSON.parse(imported.tags), ["mage"]);

  assert.equal(bundle.characterIds.length, 2);
  assert.equal(bundle.partyCharacterIds.length, 1);
  const importedParty = await characters.getById(bundle.partyCharacterIds[0]!);
  assert.equal(JSON.parse(importedParty!.data).name, "Lyra", "the party flag stays on the right character");
  assert.deepEqual(
    bundle.scenarios.map(({ title, openingMessage }) => ({ title, openingMessage })),
    [{ title: "The gate", openingMessage: "The gate opens." }],
  );

  // A complete import tells which copy stands for which entry, and one with a hole leaves nothing behind.
  const complete = await unpackAndBootstrapBundle(archivePath, db, { complete: true });
  assert.deepEqual(
    [party.id, npc.id].map((id) => complete.ids[id]),
    complete.bundle.characterIds,
  );
  assert.deepEqual([complete.ids[persona.id]], complete.bundle.personaIds);
  const count = async () => [
    (await db.select().from(schema.characters)).length,
    (await db.select().from(schema.storyBundles)).length,
  ];
  const before = await count();
  const zip = new AdmZip(archivePath);
  zip.deleteFile(`characters/${npc.id}/card.json`);
  const holes = join(dataDir, "holes.storybundle");
  zip.writeZip(holes);
  await assert.rejects(unpackAndBootstrapBundle(holes, db, { complete: true }), /misses the entry/u);
  assert.deepEqual(await count(), before, "a failed complete import removes what it had created");
  const lenient = await unpackAndBootstrapBundle(holes, db);
  assert.equal(lenient.bundle.characterIds.length, 1, "a shared file still loads with what it has");
  assert.equal((await db.select().from(schema.characters).where(eq(schema.characters.id, npc.id))).length, 1);
} finally {
  await db._fileStore.close();
  rmSync(dataDir, { recursive: true, force: true });
}
