// ──────────────────────────────────────────────
// Content rating of a world, and which connections it may use
// ──────────────────────────────────────────────
// A Story Bundle is rated SFW or NSFW and every chat started from it keeps that rating. The rating decides which
// language connections the chat may use: an NSFW chat never reaches a consumer subscription or Anthropic's own API,
// and an SFW chat never spends money per request. Client and server share this file so the start dialog offers
// exactly what the server accepts.
import { PROVIDERS, isChatProvider } from "../constants/providers.js";
import type { APIProvider } from "../types/connection.js";
import { LOCAL_SIDECAR_CONNECTION_ID } from "../constants/defaults.js";
import { isLocalServerAddress } from "./local-server-address.js";
import { trimmedStringOrNull } from "./trimmed-string.js";

export type ContentRating = "sfw" | "nsfw";

/** Chat metadata keys. The two connection keys end in `ConnectionId` so deleting a connection clears them. */
export const CHAT_CONTENT_RATING_KEY = "contentRating";
export const CHAT_RATING_AGENT_CONNECTION_KEY = "ratingAgentConnectionId";
export const CHAT_RATING_FALLBACK_CONNECTION_KEY = "ratingFallbackConnectionId";
/** The bundle's own addition to the content frame, copied so the chat keeps it without the bundle. */
export const CHAT_RATING_NOTE_KEY = "contentRatingNote";

export const CONTENT_RATING_CONFLICTS = ["nsfw_subscription", "nsfw_anthropic", "sfw_pay_per_use"] as const;
export type ContentRatingConflict = (typeof CONTENT_RATING_CONFLICTS)[number];

/** Why a change that would mix SFW and NSFW was turned down. */
export const CONTENT_RATING_REJECTIONS = [
  "chat_final",
  "bundle_final",
  "bundle_unrated",
  "character_untagged",
  "character_mismatch",
] as const;
export type ContentRatingRejection = (typeof CONTENT_RATING_REJECTIONS)[number];

/** Whether a character may be used in a world with this rating. One without a tag fits nowhere until it is tagged. */
export function characterRatingRejection(
  characterRating: unknown,
  rating: ContentRating,
): "character_untagged" | "character_mismatch" | null {
  if (!isContentRating(characterRating)) return "character_untagged";
  return characterRating === rating ? null : "character_mismatch";
}

/** The fields of a connection the rule reads. */
export interface RatedConnection {
  id?: string | null;
  provider: string;
  baseUrl?: string | null;
  treatAsLocalEndpoint?: unknown;
}

/** The connections a rated chat was started with. `null` leaves that role without a connection of its own. */
export interface ChatRatingPolicy {
  rating: ContentRating;
  agentConnectionId: string | null;
  fallbackConnectionId: string | null;
  note?: string | null;
}

const NSFW_BLOCKED_SUBSCRIPTIONS: ReadonlySet<string> = new Set([
  "claude_subscription",
  "openai_chatgpt",
  "grok_subscription",
]);

export function isContentRating(value: unknown): value is ContentRating {
  return value === "sfw" || value === "nsfw";
}

/** The chat's rating and chosen connections, or null for a chat without a rating, which is never checked. */
export function readChatRatingPolicy(metadata: Record<string, unknown> | null | undefined): ChatRatingPolicy | null {
  const rating = metadata?.[CHAT_CONTENT_RATING_KEY];
  if (!isContentRating(rating)) return null;
  return {
    rating,
    agentConnectionId: trimmedStringOrNull(metadata?.[CHAT_RATING_AGENT_CONNECTION_KEY]),
    fallbackConnectionId: trimmedStringOrNull(metadata?.[CHAT_RATING_FALLBACK_CONNECTION_KEY]),
    note: trimmedStringOrNull(metadata?.[CHAT_RATING_NOTE_KEY]),
  };
}

function isAnthropicAddress(address: string | null | undefined): boolean {
  if (!address?.trim()) return false;
  try {
    const host = new URL(address.trim()).hostname.toLowerCase().replace(/\.$/u, "");
    return host === "anthropic.com" || host.endsWith(".anthropic.com");
  } catch {
    return false;
  }
}

function runsLocally(connection: RatedConnection): boolean {
  return connection.id === LOCAL_SIDECAR_CONNECTION_ID || isLocalServerAddress(connection.baseUrl);
}

/**
 * Why a world with this rating may not use the connection, or null when it may. Only language connections are
 * rated: pictures, video, speech and decisions are not covered by the subscriptions, so an SFW world keeps them.
 */
export function contentRatingConflict(
  connection: RatedConnection,
  rating: ContentRating,
): ContentRatingConflict | null {
  if (!isChatProvider(connection.provider)) return null;
  if (rating === "nsfw") {
    if (NSFW_BLOCKED_SUBSCRIPTIONS.has(connection.provider)) return "nsfw_subscription";
    if (connection.provider === "anthropic" || isAnthropicAddress(connection.baseUrl)) return "nsfw_anthropic";
    return null;
  }
  if (runsLocally(connection)) return null;
  return PROVIDERS[connection.provider as APIProvider]?.billing === "plan" ? null : "sfw_pay_per_use";
}

/** The connections of a list that a world with this rating may answer with. */
export function connectionsForContentRating<T extends RatedConnection>(
  connections: readonly T[],
  rating: ContentRating,
): T[] {
  return connections.filter(
    (connection) => isChatProvider(connection.provider) && contentRatingConflict(connection, rating) === null,
  );
}

/**
 * The metadata to store for a chat. A chat's rating is final once set: its history was written under it, and turning
 * an NSFW chat into an SFW one would send that history to a subscription. Every metadata write goes through here.
 */
export function keepChatRating<T extends Record<string, unknown>>(
  stored: Record<string, unknown> | null | undefined,
  next: T,
): T {
  const rating = stored?.[CHAT_CONTENT_RATING_KEY];
  return isContentRating(rating) && next[CHAT_CONTENT_RATING_KEY] !== rating
    ? { ...next, [CHAT_CONTENT_RATING_KEY]: rating }
    : next;
}

/** Whether a metadata patch asks for another rating than the chat already has. */
export function changesChatRating(
  stored: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>,
): boolean {
  const rating = stored?.[CHAT_CONTENT_RATING_KEY];
  return (
    isContentRating(rating) &&
    Object.hasOwn(patch, CHAT_CONTENT_RATING_KEY) &&
    patch[CHAT_CONTENT_RATING_KEY] !== rating
  );
}

/** What a chat made from another chat (scene, DM, next session) takes over, so no detour drops the rating. */
export function inheritedChatRating(source: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const policy = readChatRatingPolicy(source);
  return policy ? chatRatingMetadata(policy) : {};
}

/** The metadata that stores a rating and its connections on a chat. */
export function chatRatingMetadata(policy: ChatRatingPolicy): Record<string, unknown> {
  return {
    [CHAT_CONTENT_RATING_KEY]: policy.rating,
    [CHAT_RATING_AGENT_CONNECTION_KEY]: policy.agentConnectionId,
    [CHAT_RATING_FALLBACK_CONNECTION_KEY]: policy.fallbackConnectionId,
    [CHAT_RATING_NOTE_KEY]: policy.note?.trim() || null,
  };
}

/** App setting: the connections last chosen for each rating, offered again at the next start. Local, never exported. */
export const CONTENT_RATING_CONNECTIONS_SETTINGS_KEY = "content-rating-connections";

export interface RatingConnectionChoice {
  mainConnectionId: string | null;
  agentConnectionId: string | null;
  fallbackConnectionId: string | null;
}

export function readRatingConnectionChoices(value: unknown): Partial<Record<ContentRating, RatingConnectionChoice>> {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== "object") return {};
  const choices: Partial<Record<ContentRating, RatingConnectionChoice>> = {};
  for (const rating of ["sfw", "nsfw"] as const) {
    const entry = (parsed as Record<string, unknown>)[rating];
    if (!entry || typeof entry !== "object") continue;
    const fields = entry as Record<string, unknown>;
    choices[rating] = {
      mainConnectionId: trimmedStringOrNull(fields.mainConnectionId),
      agentConnectionId: trimmedStringOrNull(fields.agentConnectionId),
      fallbackConnectionId: trimmedStringOrNull(fields.fallbackConnectionId),
    };
  }
  return choices;
}
