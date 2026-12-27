import { ASSISTANT_NAME, withAppNames, withAppNamesInGuide } from "@marinara-engine/shared";
import { UPSTREAM_NAMES } from "./upstream-names";

/** The text with the fork's names for the app and the assistant. */
export const named = (text: string): string => (UPSTREAM_NAMES ? text : withAppNames(text));

/** For a label that can also hold the user's words, such as a character's name. "Mari" alone may be theirs. */
export const namedLabel = (text: string): string =>
  /Marinara|(?:Professor|Prof\.) Mari\b/u.test(text) ? named(text) : text;

/** The same for a guide, whose links point to its headings. */
export const namedGuide = (markdown: string): string => (UPSTREAM_NAMES ? markdown : withAppNamesInGuide(markdown));

/** Texts that need more than another name. */
const OWN_TEXTS: Record<string, string> = {
  "home.browser.professorTab": ASSISTANT_NAME,
  "mari.appearancePacks.basic.label": ASSISTANT_NAME,
  "mari.appearancePacks.basic.description": "A deckhand with a good heart, friendly and to the point.",
  "mari.workCard.phrases.veryLong.p6": "This one is a big one",
};

export function namedMessages(messages: Record<string, string>): Record<string, string> {
  if (UPSTREAM_NAMES) return messages;
  return Object.fromEntries(
    Object.entries(messages).map(([key, message]) => [key, OWN_TEXTS[key] ?? withAppNames(message)]),
  );
}
