// Which figure says a line is only certain when the model names it, so a Roleplay reply is asked to tag its speakers.
// The reader sees the colors, never the tags. Live generation and Peek Prompt both ask here.
import { SPEAKER_COLORS_SETTINGS_KEY, speakerColorsEnabled } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { groupSpeakerInstruction } from "./prompt-message-assembly.js";

const SIDE_CHARACTERS = "Side characters without a card get tags too, always with the same name for the same person.";

export async function speakerColorInstruction(
  db: DB,
  chat: {
    mode: string;
    /** The chat's own Color Dialogues switch; unset follows the app setting. */
    chatSetting: unknown;
    names: readonly string[];
    isGroup: boolean;
    groupMode: string | null | undefined;
  },
): Promise<string | null> {
  const { mode, chatSetting, names, isGroup, groupMode } = chat;
  // Conversation groups ask for tags in their system prompt. In an individual reply only one character speaks.
  if (mode === "conversation" || chatSetting === false || (isGroup && groupMode !== "merged")) return null;
  if (chatSetting !== true) {
    // A Game names its speakers in its own format.
    if (mode !== "roleplay") return null;
    if (!speakerColorsEnabled(await createAppSettingsStorage(db).get(SPEAKER_COLORS_SETTINGS_KEY))) return null;
  }
  if (isGroup) return `${groupSpeakerInstruction(names)} ${SIDE_CHARACTERS}`;
  const name = names[0] ?? "Name";
  return `- Wrap every spoken line in <speaker="name"> tags, inline with the narration. The reader does not see them. Example: <speaker="${name}">"Hello there,"</speaker> [action beat/dialogue tag]. ${SIDE_CHARACTERS}`;
}
