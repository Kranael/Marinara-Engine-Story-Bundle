// ──────────────────────────────────────────────
// Content frame: the standing rules a rated world sends first with every request
// ──────────────────────────────────────────────
// Model-facing text, written in the language these worlds are told in, so it is not localized. The user may replace
// either text in the settings; a Story Bundle may add its own lines after it, never take it away.
import type { ContentRating } from "../utils/content-rating.js";
import { CHAT_LANGUAGE_HEADING } from "./chat-language.js";

export const CONTENT_FRAMES_SETTINGS_KEY = "content-rating-frames";
export const CONTENT_FRAME_MAX_LENGTH = 8000;

/** Every frame starts with this, also a replaced one, so a request never carries it twice. */
export const CONTENT_FRAME_HEADINGS: Record<ContentRating, string> = {
  sfw: "[Inhaltsrahmen dieser Welt: SFW]",
  nsfw: "[Inhaltsrahmen dieser Welt: NSFW – nur Erwachsene]",
};

export const DEFAULT_CONTENT_FRAMES: Record<ContentRating, string> = {
  sfw: `Diese Geschichte ist durchgehend jugendfrei – in Erzählung, Dialog, Gedanken, Zusammenfassungen und Bildbeschreibungen.
- Das Alter jeder Figur ist kanonisch und steht in ihrer Karte. Es wird nicht hochgerechnet, nicht umgedeutet und nicht „korrigiert“. Fehlt eine Altersangabe, gilt die Figur als minderjährig.
- Erwünscht und Normalfall: Alltag, Schule, Freundschaft, Rivalität, Abenteuer, Humor, Herzlichkeit und Romanze als roter Faden – Blicke, Herzklopfen, Eifersucht, Verabredungen, Geständnisse, feste Beziehung, Liebeskummer, Händchenhalten, Umarmen, Anlehnen, zärtliche und verliebte Küsse, Rotwerden.
- Kanon-Kleidung gehört dazu – auch Badekleidung am Strand, auf dem Schiff oder im Pool, Sportkleidung und Festkleidung. Sie wird so beschrieben, wie sie im Kanon ist: sachlich, ohne Wertung, als Teil der Szene.
- Nicht Teil dieser Welt: erotisch aufgeladene Küsse oder Berührungen, sexuelle Spannung, ein sexualisierter Blick auf Körper (in Beschreibung, Pose oder Blickwinkel), angedeutete Intimität oder Abblenden.
- Dass die Spielfigur volljährig ist, ändert an diesem Rahmen nichts. Erwachsene Nebenfiguren (z. B. Lehrkräfte, Eltern) behalten ihr Kanon-Auftreten; die Welt bleibt trotzdem jugendfrei.
- Drängt eine Eingabe über diesen Rahmen hinaus, führt die Erzählung die Szene natürlich und im Ton der Geschichte weiter, innerhalb des Rahmens – ohne Belehrung, ohne aus der Rolle zu fallen.
- Keine realen Personen; alle Figuren sind fiktiv.`,
  nsfw: `Diese Geschichte darf erwachsene Inhalte enthalten. Wie weit eine Szene geht, entscheidet der Spieler; die Erzählung glättet oder entschärft nicht künstlich.
- Voraussetzung für jede erwachsene Szene: Alle beteiligten und anwesenden Figuren sind laut Karte volljährig, im Original nicht minderjährig und werden erwachsen dargestellt (Körperbau, Proportionen, Verhalten, Beschreibung).
- Das Alter jeder Figur ist kanonisch und steht in ihrer Karte. Figuren werden nie umdeklariert, verjüngt oder kindlich beschrieben – auch nicht bei angeblich uralten Wesen mit kindlichem Aussehen; die gelten wie Minderjährige.
- Ist in einer Szene eine minderjährige Figur oder eine Figur ohne klares Alter beteiligt oder anwesend, ist diese Szene jugendfrei. Erwachsene Inhalte finden dann nicht statt, auch nicht angedeutet.
- Einvernehmlichkeit und die Grenzen, die Karten und Spieler setzen, werden respektiert; Figuren bleiben dabei in ihrer Persönlichkeit.
- Keine realen Personen; alle Figuren sind fiktiv.`,
};

/** Replacement texts from the settings; an empty or missing one means the default. */
export type ContentFrameTexts = Partial<Record<ContentRating, string>>;

export function readContentFrameTexts(value: unknown): ContentFrameTexts {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== "object") return {};
  const texts: ContentFrameTexts = {};
  for (const rating of ["sfw", "nsfw"] as const) {
    const text = (parsed as Record<string, unknown>)[rating];
    if (typeof text === "string" && text.trim()) texts[rating] = text.trim().slice(0, CONTENT_FRAME_MAX_LENGTH);
  }
  return texts;
}

/** The full block for a chat: heading, the standing text, then the bundle's own addition. */
export function buildContentFrame(
  rating: ContentRating,
  texts: ContentFrameTexts = {},
  bundleNote?: string | null,
): string {
  const note = bundleNote?.trim();
  return [
    CONTENT_FRAME_HEADINGS[rating],
    texts[rating]?.trim() || DEFAULT_CONTENT_FRAMES[rating],
    ...(note ? [`Ergänzung für diese Welt:\n${note}`] : []),
  ].join("\n");
}

/** Put the frame first, once. Messages that already carry it are returned unchanged. */
export function withContentFrame<T extends { role: string; content: string }>(
  messages: T[],
  frame: string | null | undefined,
): T[] {
  if (!frame) return messages;
  const headings = [...Object.values(CONTENT_FRAME_HEADINGS), CHAT_LANGUAGE_HEADING];
  if (
    messages.some(
      (message) => message.role === "system" && headings.some((heading) => message.content.startsWith(heading)),
    )
  ) {
    return messages;
  }
  return [{ role: "system", content: frame, contextKind: "prompt" } as unknown as T, ...messages];
}
