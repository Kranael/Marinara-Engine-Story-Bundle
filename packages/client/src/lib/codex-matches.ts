// Finds the words in a message that lead to a codex entry.
import type { CodexEntry } from "@marinara-engine/shared";

export interface CodexMatch {
  entry: CodexEntry;
  start: number;
  end: number;
}

export type CodexMatcher = (text: string) => CodexMatch[];

/** One or two letters would light up half the text. Scripts without spaces say a lot with two. */
const longEnough = (term: string) =>
  term.length >= 3 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term);
const escape = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replace(/\s+/gu, "\\s+");
const normalize = (term: string) => term.toLowerCase().replace(/\s+/gu, " ");

/** The first mention of each entry; longer terms win, so "Old Harbor" is not cut down to "Harbor". */
export function createCodexMatcher(entries: readonly CodexEntry[]): CodexMatcher {
  const byTerm = new Map<string, { entry: CodexEntry; term: string }[]>();
  for (const entry of entries) {
    for (const term of entry.terms.filter(longEnough)) {
      const key = normalize(term);
      byTerm.set(key, [...(byTerm.get(key) ?? []), { entry, term }]);
    }
  }
  if (byTerm.size === 0) return () => [];
  const words = [...byTerm.keys()]
    .sort((a, b) => b.length - a.length)
    .map((term) => {
      const spaced = !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term);
      return spaced ? `(?<![\\p{L}\\p{N}_])${escape(term)}(?![\\p{L}\\p{N}_])` : escape(term);
    });
  const pattern = new RegExp(words.join("|"), "giu");
  return (text) => {
    const seen = new Set<string>();
    const matches: CodexMatch[] = [];
    for (const match of text.matchAll(pattern)) {
      const written = match[0].replace(/\s+/gu, " ");
      const hit = byTerm
        .get(normalize(written))
        ?.find(({ entry, term }) => !entry.caseSensitive || term.replace(/\s+/gu, " ") === written);
      if (!hit || seen.has(hit.entry.id)) continue;
      seen.add(hit.entry.id);
      matches.push({ entry: hit.entry, start: match.index, end: match.index + match[0].length });
    }
    return matches;
  };
}
