// The released entries of the lorebooks a chat uses, ready to read: macros filled in, nothing about the others.
import { isCodexEntry, withCodexFlag, type CodexEntry, type LorebookEntry } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { buildPromptMacroContext, resolveMacrosWithVariableSnapshot } from "../prompt/index.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { syncCharacterBookFromLorebook } from "./character-book-sync.js";
import { resolveLorebookScopeExclusions } from "./game-lorebook-scope.js";
import { asStringArray } from "./lorebook-export.js";

function readIds(value: unknown): string[] {
  if (typeof value !== "string") return asStringArray(value);
  try {
    return asStringArray(JSON.parse(value));
  } catch {
    return [];
  }
}

export async function listChatCodex(db: DB, chatId: string): Promise<CodexEntry[] | null> {
  const chat = await createChatsStorage(db).getById(chatId);
  if (!chat) return null;
  const meta = parseJsonRecord(chat.metadata);
  const identity = await resolveChatUserIdentity(createCharactersStorage(db), chat);
  const characterIds = [
    ...(identity?.source === "character" ? [identity.id] : []),
    ...readIds(chat.characterIds as unknown),
  ];
  const exclusions = resolveLorebookScopeExclusions(chat.mode, meta, { chatId });
  const active = (await createLorebooksStorage(db).listActiveEntries({
    chatId,
    characterIds,
    personaId: identity?.source === "persona" ? identity.id : null,
    activeLorebookIds: asStringArray(meta.activeLorebookIds),
    excludedLorebookIds: exclusions.excludedLorebookIds,
    excludedSourceAgentIds: exclusions.excludedSourceAgentIds,
  })) as unknown as LorebookEntry[];
  const released = active.filter(isCodexEntry);
  if (released.length === 0) return [];

  const macros = await buildPromptMacroContext({
    db,
    characterIds,
    personaName: identity?.name || "User",
    personaDescription: "",
    personaFields: {},
    variables: {},
    chatId,
  });
  return released.map((entry) => ({
    id: entry.id,
    name: entry.name,
    terms: [...new Set([entry.name, ...(entry.useRegex ? [] : entry.keys)].map((term) => term.trim()))].filter(Boolean),
    caseSensitive: entry.caseSensitive === true,
    text: resolveMacrosWithVariableSnapshot(entry.content, macros).content.trim(),
    image: entry.images?.[0]?.path ?? null,
  }));
}

/** Releases or hides several entries of one lorebook. Ids of other lorebooks are left alone. */
export async function setCodexEntries(db: DB, lorebookId: string, entryIds: readonly string[], visible: boolean) {
  const wanted = new Set(entryIds);
  return db.transaction(async (tx) => {
    const storage = createLorebooksStorage(tx);
    const entries = (await storage.listEntries(lorebookId)) as unknown as LorebookEntry[];
    let updated = 0;
    for (const entry of entries) {
      if (!wanted.has(entry.id) || isCodexEntry(entry) === visible) continue;
      await storage.updateEntry(entry.id, { dynamicState: withCodexFlag(entry.dynamicState, visible) });
      updated++;
    }
    if (updated > 0) await syncCharacterBookFromLorebook(tx, lorebookId, { throwOnError: true });
    return { updated };
  });
}
