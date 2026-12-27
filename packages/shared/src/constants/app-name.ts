/**
 * The fork's own names. This is the only place to change them: every text the user or a model reads goes through
 * `withAppNames`, while upstream's files keep their wording, so an update brings no conflicts.
 *
 * Technical names stay as they are (MARINARA_… variables, package names, file formats, ids, URLs), because packages,
 * exports and saved data depend on them.
 */
export const APP_NAME = "Realmbinder";
export const ASSISTANT_NAME = "Luna";

/** Set to "true" for upstream's own tests, which look for upstream's names. */
export const UPSTREAM_NAMES_VARIABLE = "VITE_MARINARA_UPSTREAM_NAMES";

// Not inside a path, a URL, a file name or a longer identifier ("Marinara-Engine", "/Marinara", "MarinaraLauncher").
const START = "(?<![\\p{L}\\p{N}_/@.#-])";
const END = "(?![\\p{L}\\p{N}_/]|-\\p{Lu}|\\.\\p{L})";
const ASSISTANT = new RegExp(`${START}(?:Professor Mari|Prof\\.? Mari|Mari)${END}`, "gu");
const APP = new RegExp(`${START}Marinara(?: Engine)?${END}`, "gu");
// The part of a Markdown link after "#", which is made from a heading.
const LINK_ANCHOR = /(\]\([^)\s#]*#)([^)\s]+)(?=\))/gu;

export function withAppNames(text: string): string {
  if (!text.includes("Mari")) return text;
  return text.replace(ASSISTANT, ASSISTANT_NAME).replace(APP, APP_NAME);
}

/** For a whole guide: its links must still find the headings they point to. */
export function withAppNamesInGuide(markdown: string): string {
  return withAppNames(markdown).replace(
    LINK_ANCHOR,
    (_, link: string, anchor: string) =>
      link +
      anchor
        .replace(/(?<![a-z0-9])marinara(?:-engine)?(?=s?(?![a-z0-9]))/gu, APP_NAME.toLowerCase())
        .replace(/(?<![a-z0-9])(?:professor-|prof-)?mari(?=s?(?![a-z0-9]))/gu, ASSISTANT_NAME.toLowerCase()),
  );
}
