import { UPSTREAM_NAMES_VARIABLE, withAppNames } from "@marinara-engine/shared";

/** Upstream's own tests look for upstream's names. */
export const UPSTREAM_NAMES = process.env[UPSTREAM_NAMES_VARIABLE] === "true";

/** The text with the fork's names for the app and the assistant. */
export const named = (text: string): string => (UPSTREAM_NAMES ? text : withAppNames(text));
