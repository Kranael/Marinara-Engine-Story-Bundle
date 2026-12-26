// App error codes: failures the client knows how to explain
// The server's error handler sends `{ error, code, params }` for these. `error` stays plain English for
// logs and older clients; the client turns `code` + `params` into a localized sentence (#10587).
import type { RequestTimeoutKey } from "../constants/request-timeouts.js";
import { REQUEST_TIMEOUTS } from "../constants/request-timeouts.js";
import { isJsonRecord } from "../utils/json-record.js";
import {
  CONTENT_RATING_CONFLICTS,
  CONTENT_RATING_REJECTIONS,
  isContentRating,
  type ContentRating,
  type ContentRatingConflict,
  type ContentRatingRejection,
} from "../utils/content-rating.js";

/** What was being generated when the time limit ran out; picks the sentence the user reads. */
export const GENERATION_TIMEOUT_TASKS = ["text", "imagePrompt", "image", "sprite", "video"] as const;
export type GenerationTimeoutTask = (typeof GENERATION_TIMEOUT_TASKS)[number];

export interface AppErrorParamsByCode {
  generation_timeout: {
    /** The limit that ran out, in whole seconds. */
    seconds: number;
    task: GenerationTimeoutTask;
    /** The Settings → Request timeouts row that raises this limit, when there is one. */
    setting?: RequestTimeoutKey;
  };
  /** A rated chat would have used a connection its rating rules out; nothing was sent. */
  content_rating_connection_blocked: {
    connection: string;
    conflict: ContentRatingConflict;
  };
  /** A change or a send would have mixed SFW and NSFW; nothing was saved or sent. */
  content_rating_rejected: {
    reason: ContentRatingRejection;
    /** The characters that do not fit, or the bundle; empty for a chat. */
    names: string;
    /** The rating of the chat or bundle; null for a bundle that has none yet. */
    rating: ContentRating | null;
  };
}

export type AppErrorCode = keyof AppErrorParamsByCode;

export type AppErrorInfo = {
  [C in AppErrorCode]: { code: C; params: AppErrorParamsByCode[C] };
}[AppErrorCode];

/**
 * Read `{ code, params }` from an error response body. Returns null for anything this build doesn't know,
 * so a newer server's code falls back to the caller's own text instead of a half-filled sentence.
 */
export function readAppError(body: unknown): AppErrorInfo | null {
  if (!isJsonRecord(body) || !isJsonRecord(body.params)) return null;
  const params = body.params;
  if (body.code === "generation_timeout") {
    const { seconds, task, setting } = params;
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
    if (typeof task !== "string" || !(GENERATION_TIMEOUT_TASKS as readonly string[]).includes(task)) return null;
    const validSetting = typeof setting === "string" && Object.hasOwn(REQUEST_TIMEOUTS, setting);
    return {
      code: "generation_timeout",
      params: {
        seconds: Math.round(seconds),
        task: task as GenerationTimeoutTask,
        ...(validSetting ? { setting: setting as RequestTimeoutKey } : {}),
      },
    };
  }
  if (body.code === "content_rating_connection_blocked") {
    const { connection, conflict } = params;
    if (typeof connection !== "string") return null;
    const known = CONTENT_RATING_CONFLICTS.find((entry) => entry === conflict);
    return known ? { code: "content_rating_connection_blocked", params: { connection, conflict: known } } : null;
  }
  if (body.code === "content_rating_rejected") {
    const { reason, names, rating } = params;
    const known = CONTENT_RATING_REJECTIONS.find((entry) => entry === reason);
    return known && typeof names === "string" && (rating === null || isContentRating(rating))
      ? { code: "content_rating_rejected", params: { reason: known, names, rating } }
      : null;
  }
  return null;
}
