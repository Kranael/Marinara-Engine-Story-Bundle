// While Professor Mari works, she sees one rating only. Her chat's mode is set here for the whole run; the table store
// leaves out rows of the other rating (db/rating-visibility-filter.ts) and the file tools and shell stay out of the
// data folder, which holds the same rows as plain files.
import type { ContentRating } from "@marinara-engine/shared";
import { createAsyncContext } from "./async-context.js";

const visibility = createAsyncContext<{ rating: ContentRating; created: Set<string> }>();

export function runWithRatingVisibility<R>(rating: ContentRating, fn: () => R): R {
  return visibility.run({ rating, created: new Set() }, fn);
}

/** The only rating the current work may see, or null when nothing is hidden. */
export function visibleContentRating(): ContentRating | null {
  return visibility.getStore()?.rating ?? null;
}

/** What a run created itself stays visible to it, even while the user has not tagged it yet. */
export function noteCreatedInRun(table: string, id: unknown): void {
  visibility.getStore()?.created.add(`${table}:${String(id)}`);
}

export function wasCreatedInRun(table: string, id: unknown): boolean {
  return visibility.getStore()?.created.has(`${table}:${String(id)}`) ?? false;
}

export const DATA_FOLDER_HIDDEN_REFUSAL =
  "The data folder cannot be read directly here. Use app_data or the mari commands for characters, chats and other saved data.";
