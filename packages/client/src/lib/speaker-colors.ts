// One easily read color per figure, so a reader sees who speaks. A card's own colors always win.
import { cardNameKeys, type SpeakerColorCard } from "./inline-name-colors";

export type SpeakerColorTheme = "dark" | "light";

/** Around the color wheel in even steps: neighbors look alike, opposite entries do not. */
export const SPEAKER_COLORS: Record<SpeakerColorTheme, readonly string[]> = {
  dark: [
    "#efb3aa",
    "#e6ba94",
    "#d4c48f",
    "#bbcc98",
    "#a2d2ad",
    "#90d4c5",
    "#93ceea",
    "#acc5f4",
    "#c6bcef",
    "#d7b6e4",
    "#e8b2cd",
  ],
  light: [
    "#80453d",
    "#7d482f",
    "#6d5418",
    "#4d602a",
    "#316540",
    "#006660",
    "#205f7f",
    "#415786",
    "#565083",
    "#6a4976",
    "#7b445c",
  ],
};
const SLOTS = SPEAKER_COLORS.dark.length;

function nameSlot(key: string): number {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return (hash >>> 0) % SLOTS;
}

const distance = (a: number, b: number) => Math.min(Math.abs(a - b), SLOTS - Math.abs(a - b));
const gap = (slot: number, taken: readonly number[]) => Math.min(SLOTS, ...taken.map((other) => distance(slot, other)));

/** The palette entry a card's own color looks most like, so nobody else gets that one. */
function ownColorSlot(color: string): number | null {
  const hex = /#([0-9a-f]{6})\b/iu.exec(color)?.[1];
  if (!hex) return null;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  if (chroma < 24) return null;
  const hue = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return Math.round((hue / 6) * SLOTS) % SLOTS;
}

/** The slot a name prefers, or the free one furthest from all others when that is taken or looks too similar. */
function pickSlot(key: string, taken: readonly number[]): number {
  const preferred = nameSlot(key);
  if (gap(preferred, taken) >= 2) return preferred;
  let best = preferred;
  for (let step = 0; step < SLOTS; step++) {
    const slot = (preferred + step) % SLOTS;
    if (gap(slot, taken) > gap(best, taken)) best = slot;
  }
  return best;
}

function takenSlots(cards: Iterable<SpeakerColorCard | null | undefined>): number[] {
  const taken: number[] = [];
  for (const card of cards) {
    const slot = card?.dialogueColor ? ownColorSlot(card.dialogueColor) : null;
    if (slot !== null) taken.push(slot);
  }
  return taken;
}

function withColor<T extends SpeakerColorCard>(card: T, taken: number[], theme: SpeakerColorTheme): T {
  const key = cardNameKeys(card)[0];
  if (!key || (card.dialogueColor && card.nameColor)) return card;
  let color = card.dialogueColor;
  if (!color) {
    const slot = pickSlot(key, taken);
    taken.push(slot);
    color = SPEAKER_COLORS[theme][slot]!;
  }
  return { ...card, dialogueColor: color, nameColor: card.nameColor || color };
}

/** Gives every card without a color one, in chat order, so a figure who joins later changes nobody else's. */
export function fillSpeakerColors<T extends SpeakerColorCard>(map: Map<string, T>, theme: SpeakerColorTheme): void {
  const taken = takenSlots(map.values());
  for (const [id, card] of map) map.set(id, withColor(card, taken, theme));
}

/** The player's own color, apart from those of the characters. */
export function withPersonaColor<T extends SpeakerColorCard>(
  persona: T,
  characters: Iterable<SpeakerColorCard | null | undefined>,
  theme: SpeakerColorTheme,
): T {
  return withColor(persona, takenSlots(characters), theme);
}

/**
 * Speaker name → color that also answers for side characters without a card. Their color comes from the name alone,
 * so it is the same in every message, and never one a card in the chat already has.
 */
export class SpeakerColorMap extends Map<string, string> {
  private readonly free: readonly string[];

  constructor(known: Iterable<readonly [string, string]>, theme: SpeakerColorTheme) {
    super(known);
    const used = new Set(this.values());
    const free = SPEAKER_COLORS[theme].filter((color) => !used.has(color));
    this.free = free.length > 0 ? free : SPEAKER_COLORS[theme];
  }

  override get(name: string): string | undefined {
    const key = name.trim().toLowerCase();
    return super.get(name) ?? (key ? this.free[nameSlot(key) % this.free.length] : undefined);
  }
}
