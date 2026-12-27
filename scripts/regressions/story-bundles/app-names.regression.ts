// The fork's names reach every text the user or a model reads, and leave technical names alone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../fixtures/vite-module-shim.js";

const { UPSTREAM_NAMES_VARIABLE, withAppNames, withAppNamesInGuide } =
  await import("../../../packages/shared/src/index.js");
// This file is about the fork's names, whatever the run around it uses.
delete process.env[UPSTREAM_NAMES_VARIABLE];
const NAMES = /\bmarinara\b|\bmari\b|dottore/iu;

// ── The rule ──
assert.equal(withAppNames("Professor Mari's chat in Marinara Engine"), "Luna's chat in Realmbinder");
assert.equal(withAppNames("Ask Prof. Mari. Marinara's guides."), "Ask Luna. Realmbinder's guides.");
for (const technical of [
  "https://github.com/Pasta-Devs/Marinara-Engine/releases",
  "MARINARA_LITE",
  "`mari images look`",
  "/opt/Marinara/data",
  "MarinaraLauncher.exe",
  "marinara_story_bundle",
  "Marina and Marius",
  "@Mari",
])
  assert.equal(withAppNames(technical), technical);
assert.equal(
  withAppNamesInGuide(
    "[Phone](../FAQ.md#open-marinara-engine-on-a-phone) [Sheet](a.md#marinaras-combat) [Sum](#summaries)",
  ),
  "[Phone](../FAQ.md#open-realmbinder-on-a-phone) [Sheet](a.md#realmbinders-combat) [Sum](#summaries)",
);

// ── The interface: what is left after renaming is a link, a file name or a variable ──
const { namedLabel, namedMessages } = await import("../../../packages/client/src/lib/app-names.js");
const catalog = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const texts = Object.fromEntries(Object.entries(catalog).filter(([, text]) => typeof text === "string"));
const left = Object.entries(namedMessages(texts)).filter(([, text]) => /\b(?:Marinara|Mari)\b(?![-_/])/u.test(text));
assert.deepEqual(left, [], "an interface text still has upstream's name");

// A label without a catalog entry can be the user's own words.
assert.equal(namedLabel("Search and Professor Mari"), "Search and Luna");
assert.equal(namedLabel("Mari Tanaka"), "Mari Tanaka");

const { MARI_APPEARANCE_PACKS } = await import("../../../packages/client/src/lib/mari-work-animations.js");
assert.equal(MARI_APPEARANCE_PACKS.length, 1);
const pack = JSON.stringify(MARI_APPEARANCE_PACKS[0]);
assert.ok(!pack.includes("/sprites/mari/"), "the assistant has pictures of her own");
for (const [, file] of pack.matchAll(/"(\/sprites\/luna\/[^"?]+)/gu))
  readFileSync(new URL(`../../../packages/client/public${file}`, import.meta.url));

// ── The prompts ──
const { singleSpeakerPrompt } =
  await import("../../../packages/server/src/services/professor-mari/mari-single-speaker.js");
const { buildMariSystemPrompt } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
const { buildMariAssistantPrompt } = await import("../../../packages/server/src/db/seed-mari.js");
for (const preset of ["basic", "dottore", "raccoon", undefined]) {
  const identity = singleSpeakerPrompt(preset);
  assert.match(identity, /^You are Luna, the user's personal assistant within Realmbinder\./u);
  assert.doesNotMatch(identity, /Dottore|Polish|raccoon/iu, "nothing of upstream's character is left");
}
for (const prompt of [buildMariSystemPrompt("catalog"), buildMariAssistantPrompt("catalog")]) {
  assert.match(prompt, /You are Luna/u);
  assert.match(prompt, /They mean Realmbinder and you/u, "she knows what the guides mean by the other names");
}
assert.ok(buildMariSystemPrompt("catalog").includes("`mari images look <ref>`"), "commands keep their names");

const { assistantCard } = await import("../../../packages/server/src/services/professor-mari/luna.js");
const card = assistantCard({ name: "x", extensions: { fav: true } } as never);
assert.equal(card.name, "Luna");
assert.equal(card.extensions.fav, true);
assert.doesNotMatch(JSON.stringify(card), NAMES);

console.log("App names regression passed.");
process.exit(0);
