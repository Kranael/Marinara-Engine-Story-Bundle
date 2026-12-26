// One color per figure: readable, apart from each other, stable, and never over a color the user chose. And the
// instruction that makes a Roleplay reply name its speakers, which is what the colors go by.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-speaker-colors-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";

const { SPEAKER_COLORS_SETTINGS_KEY } = await import("../../../packages/shared/src/index.js");
const { fillSpeakerColors, SPEAKER_COLORS, SpeakerColorMap, withPersonaColor } =
  await import("../../../packages/client/src/lib/speaker-colors.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { speakerColorInstruction } =
  await import("../../../packages/server/src/services/generation/speaker-color-instruction.js");

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};
for (const color of SPEAKER_COLORS.dark) assert.ok(contrast(color, "#1e1e24") >= 7, `${color} on a dark bubble`);
for (const color of SPEAKER_COLORS.light) assert.ok(contrast(color, "#f4f4f5") >= 4.5, `${color} on a light bubble`);

type Card = { name: string; dialogueColor?: string; nameColor?: string };
const cast = (...cards: Card[]) => new Map(cards.map((card) => [card.name, card]));
const colorOf = (map: Map<string, Card>, name: string) => map.get(name)!.dialogueColor!;
const names = ["Nora", "Vera", "Jonas", "Mila", "Tom", "Ada", "Ren"];
for (let size = 2; size <= names.length; size++) {
  const chat = cast(...names.slice(0, size).map((name) => ({ name })));
  fillSpeakerColors(chat, "dark");
  assert.equal(new Set([...chat.values()].map((card) => card.dialogueColor)).size, size, `${size} figures`);
}
const small = cast({ name: "Nora" }, { name: "Vera" });
const larger = cast({ name: "Nora" }, { name: "Vera" }, { name: "Jonas" });
fillSpeakerColors(small, "dark");
fillSpeakerColors(larger, "dark");
assert.equal(colorOf(small, "Vera"), colorOf(larger, "Vera"), "who joins later changes nobody else");

const own = cast({ name: "Nora", dialogueColor: "#123456" }, { name: "Vera" });
fillSpeakerColors(own, "dark");
assert.equal(colorOf(own, "Nora"), "#123456", "a card's own color wins");
const persona = withPersonaColor({ name: "Player" }, larger.values(), "dark");
assert.ok(![...larger.values()].some((card) => card.dialogueColor === persona.dialogueColor));

const speakers = new SpeakerColorMap([["nora", colorOf(small, "Nora")]], "dark");
assert.equal(speakers.get("nora"), colorOf(small, "Nora"));
assert.ok(speakers.get("The Innkeeper"), "a side character without a card has a color");
assert.equal(speakers.get("The Innkeeper"), speakers.get("the innkeeper "));
for (const name of names.slice(1)) assert.notEqual(speakers.get(name), colorOf(small, "Nora"));
assert.equal(speakers.get(" "), undefined);

const db = await createFileNativeDB();
try {
  const chat = { mode: "roleplay", chatSetting: undefined, names: ["Nora"], isGroup: false, groupMode: "merged" };
  const ask = (changes: Partial<Record<keyof typeof chat, unknown>> = {}) =>
    speakerColorInstruction(db, { ...chat, ...changes } as Parameters<typeof speakerColorInstruction>[1]);
  assert.match((await ask()) ?? "", /<speaker="Nora">/u);
  assert.match((await ask({ isGroup: true, names: ["Nora", "Vera"] })) ?? "", /Available characters: Nora, Vera/u);
  assert.equal(await ask({ isGroup: true, groupMode: "individual" }), null);
  assert.equal(await ask({ mode: "conversation" }), null);
  assert.equal(await ask({ mode: "game" }), null);
  assert.equal(await ask({ chatSetting: false }), null, "the chat's own switch wins");
  await createAppSettingsStorage(db).set(SPEAKER_COLORS_SETTINGS_KEY, "off");
  assert.equal(await ask(), null);
  assert.ok(await ask({ isGroup: true, chatSetting: true }), "the chat's own switch wins");
} finally {
  await db._fileStore.close();
  rmSync(dataDir, { recursive: true, force: true });
}
