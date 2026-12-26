// Codex: lorebook entries the reader may open from the story text. Nothing shows unless the user released the entry,
// because lorebooks also hold secrets that only the AI should know.
export interface CodexEntry {
  id: string;
  name: string;
  /** Words that lead to this entry: its name and its plain keys. */
  terms: string[];
  caseSensitive: boolean;
  text: string;
  image: string | null;
}

/** The flag lives in the entry's free-form state, so storage and Marinara's own export carry it unchanged. */
export function isCodexEntry(entry: { dynamicState?: Record<string, unknown> | null }): boolean {
  return entry.dynamicState?.codex === true;
}

export function withCodexFlag(state: Record<string, unknown> | null | undefined, visible: boolean) {
  const { codex: _codex, ...rest } = state ?? {};
  return visible ? { ...rest, codex: true } : rest;
}
