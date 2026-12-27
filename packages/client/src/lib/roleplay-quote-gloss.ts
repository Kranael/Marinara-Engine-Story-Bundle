import { DIALOGUE_QUOTE_PATTERN_SOURCE } from "./dialogue-quotes";

// A persona's reading aid is a same-line Latin-script gloss, not a markdown link or a separate stage direction.
const INLINE_GLOSS = String.raw`[\t ]*(\[[^\[\]\r\n]+\])(?![\t ]*\()`;
const DIALOGUE_QUOTES = `${DIALOGUE_QUOTE_PATTERN_SOURCE}|„[^“]+“`;
const CYRILLIC = /\p{Script=Cyrillic}/u;
const LATIN = /\p{Script=Latin}/u;

export function roleplayQuoteGloss(quote: string, suffix: string): { text: string; length: number } | undefined {
  if (!CYRILLIC.test(quote)) return;
  const match = new RegExp(`^${INLINE_GLOSS}`, "u").exec(suffix);
  if (!match || !LATIN.test(match[1]!) || CYRILLIC.test(match[1]!)) return;
  return { text: match[1]!, length: match[0].length };
}

/** Attach the gloss to its quote for rendering even if the model emits it after the speaker tag. */
export function moveRoleplayQuoteGlossInsideSpeakerTag(source: string): string {
  return source.replace(
    new RegExp(`(${DIALOGUE_QUOTES})([\\t ]*</speaker>)(${INLINE_GLOSS})`, "giu"),
    (match: string, quote: string, closing: string, suffix: string) =>
      roleplayQuoteGloss(quote, suffix) ? `${quote}${suffix}${closing}` : match,
  );
}

/** Keep readability annotations out of the voice request, regardless of which side of the tag they sit on. */
export function stripRoleplayQuoteGlosses(source: string): string {
  return source.replace(
    new RegExp(`(${DIALOGUE_QUOTES})([\\t ]*</speaker>)?(${INLINE_GLOSS})`, "giu"),
    (match: string, quote: string, closing: string | undefined, suffix: string) =>
      roleplayQuoteGloss(quote, suffix) ? `${quote}${closing ?? ""}` : match,
  );
}
