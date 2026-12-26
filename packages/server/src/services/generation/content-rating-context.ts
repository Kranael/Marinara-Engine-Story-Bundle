// Which rated chat the current work belongs to. The connection store asks here before it hands out a key, so the
// rule holds for every caller: replies, agents, retries, summaries, memory and background work started by them.
import type { preHandlerHookHandler } from "fastify";
import {
  buildContentFrame,
  CONTENT_FRAMES_SETTINGS_KEY,
  contentRatingConflict,
  readContentFrameTexts,
  readChatRatingPolicy,
  withContentFrame,
  type ChatRatingPolicy,
  type ContentRating,
  type ContentRatingConflict,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { AppError } from "../../lib/app-error.js";
import { desc, eq } from "../../db/file-query.js";
import { appSettings, characters, chats } from "../../db/schema/index.js";
import { createAsyncContext } from "../../platform/async-context.js";
import { assertCharactersFitRating, chatCharacterIds } from "./content-rating-characters.js";

/**
 * `frame` is filled when a key is handed out, so the provider built from it can add the frame without a read.
 * `characterId` is the card a character tool works on outside any chat.
 */
type RatingScope =
  | (({ chatId: string } | { gameId: string } | { characterId: string }) & {
      frame?: string | null;
      rating?: ContentRating | null;
    })
  | null;

const ratingScope = createAsyncContext<RatingScope>();

const CONFLICT_TEXT: Record<ContentRatingConflict, string> = {
  nsfw_subscription: "is a Claude, ChatGPT or Grok subscription, which NSFW chats may not use",
  nsfw_anthropic: "goes to Anthropic, which NSFW chats may not use",
  sfw_pay_per_use: "is billed per use, and SFW chats only use subscriptions and local models",
};

/** A rated chat asked for a connection its rating rules out. Nothing was sent. */
export class ContentRatingConnectionError extends AppError<"content_rating_connection_blocked"> {
  constructor(connectionName: string, conflict: ContentRatingConflict) {
    super(
      409,
      "content_rating_connection_blocked",
      `"${connectionName}" ${CONFLICT_TEXT[conflict]}. Nothing was sent. Choose another connection in the chat's settings.`,
      { connection: connectionName, conflict },
    );
    this.name = "ContentRatingConnectionError";
  }
}

function textId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Runs the request inside its chat. Session start names only the game, whose sessions share one rating. */
export const contentRatingHook: preHandlerHookHandler = (request, _reply, done) => {
  const body = request.body as { chatId?: unknown; sceneChatId?: unknown; gameId?: unknown } | null | undefined;
  const params = request.params as { chatId?: unknown; id?: unknown } | undefined;
  const chatId =
    textId(params?.chatId) ??
    (request.routeOptions.url?.startsWith("/api/chats/") ? textId(params?.id) : null) ??
    textId(body?.chatId) ??
    textId(body?.sceneChatId);
  const gameId = textId(body?.gameId);
  const characterId = request.routeOptions.url?.startsWith("/api/characters/:id") ? textId(params?.id) : null;
  ratingScope.run(chatId ? { chatId } : gameId ? { gameId } : characterId ? { characterId } : null, done);
};

/** For work that does not come from a request of its own chat: queues, timers and the multiplayer runner. */
export function runInChatRatingScope<R>(chatId: string, fn: () => R): R {
  return ratingScope.run({ chatId }, fn);
}

/** For a tool that works on one character outside a chat and does not name it in its address. */
export function runInCharacterRatingScope<R>(characterId: string, fn: () => R): R {
  return ratingScope.run({ characterId }, fn);
}

export function parseChatRatingMetadata(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object") return value as Record<string, unknown>;
  if (typeof value !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const chatRatingColumns = {
  metadata: chats.metadata,
  characterIds: chats.characterIds,
  personaCharacterId: chats.personaCharacterId,
};

async function activeChatRow(db: DB) {
  const scope = ratingScope.getStore();
  if (!scope || "characterId" in scope) return undefined;
  // Read every time: the user may change the chat's connections while a long request is still running.
  const [row] =
    "chatId" in scope
      ? await db.select(chatRatingColumns).from(chats).where(eq(chats.id, scope.chatId)).limit(1)
      : await db
          .select(chatRatingColumns)
          .from(chats)
          .where(eq(chats.groupId, scope.gameId))
          .orderBy(desc(chats.updatedAt))
          .limit(1);
  return row;
}

/**
 * The rating and chosen connections of the chat being worked on; null outside a chat and for unrated chats. A tool
 * that works on an NSFW character outside a chat gets the NSFW rule, so the card never reaches a subscription.
 */
export async function activeChatRatingPolicy(db: DB): Promise<ChatRatingPolicy | null> {
  const scope = ratingScope.getStore();
  if (scope && "characterId" in scope) {
    const [card] = await db
      .select({ contentRating: characters.contentRating, library: characters.library })
      .from(characters)
      .where(eq(characters.id, scope.characterId))
      .limit(1);
    return card?.library === "character" && card.contentRating === "nsfw"
      ? { rating: "nsfw", agentConnectionId: null, fallbackConnectionId: null }
      : null;
  }
  return readChatRatingPolicy(parseChatRatingMetadata((await activeChatRow(db))?.metadata));
}

/** Throws when a character of the active rated chat has the other tag or none. Checked again before every send. */
async function assertActiveChatCharactersFit(db: DB, rating: ContentRating): Promise<void> {
  const row = await activeChatRow(db);
  if (row) await assertCharactersFitRating(db, chatCharacterIds(row, parseChatRatingMetadata(row.metadata)), rating);
}

async function rememberFrame(db: DB, policy: ChatRatingPolicy | null): Promise<void> {
  const scope = ratingScope.getStore();
  if (!scope) return;
  scope.rating = policy?.rating ?? null;
  // The frame describes how to tell a story, which a character tool does not.
  if (!policy || "characterId" in scope) {
    scope.frame = null;
    return;
  }
  // Professor Mari's own chats carry a rating as her mode, but she answers questions and tells no story.
  if (parseChatRatingMetadata((await activeChatRow(db))?.metadata)?.internalAssistant) {
    scope.frame = null;
    return;
  }
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, CONTENT_FRAMES_SETTINGS_KEY))
    .limit(1);
  scope.frame = buildContentFrame(policy.rating, readContentFrameTexts(row?.value), policy.note);
}

/** Puts the active chat's content frame first, for a prompt that is measured or shown before a provider sees it. */
export async function withActiveContentFrame<T extends { role: string; content: string }>(
  db: DB,
  messages: T[],
): Promise<T[]> {
  await rememberFrame(db, await activeChatRatingPolicy(db));
  return withContentFrame(messages, ratingScope.getStore()?.frame);
}

/** The active chat's rating without a read; null before the first key was handed out in this scope. */
export function rememberedContentRating(): ContentRating | null {
  return ratingScope.getStore()?.rating ?? null;
}

const NSFW_IMAGE_NEGATIVES = "child, loli, shota, young girl, young boy, aged down, childlike";

/** Every picture of an NSFW chat excludes childlike depictions, whatever its prompt writer returned. */
export function ratedNegativePrompt(negativePrompt: string | undefined): string | undefined {
  if (rememberedContentRating() !== "nsfw" || negativePrompt?.includes(NSFW_IMAGE_NEGATIVES)) return negativePrompt;
  return negativePrompt?.trim() ? `${NSFW_IMAGE_NEGATIVES}, ${negativePrompt.trim()}` : NSFW_IMAGE_NEGATIVES;
}

/** The same without a read, for code that runs after a key was handed out in this scope. */
export function withRememberedContentFrame<T extends { role: string; content: string }>(messages: T[]): T[] {
  return withContentFrame(messages, ratingScope.getStore()?.frame);
}

type CheckedConnection = {
  id?: string | null;
  name?: string | null;
  model?: string | null;
  provider?: string;
  baseUrl?: string | null;
};

/** Throws when the chat being worked on may not use this connection. */
export async function assertConnectionFitsActiveChat(db: DB, connection: CheckedConnection): Promise<void> {
  if (!connection.provider) return;
  const policy = await activeChatRatingPolicy(db);
  await rememberFrame(db, policy);
  if (!policy) return;
  await assertActiveChatCharactersFit(db, policy.rating);
  const conflict = contentRatingConflict({ ...connection, provider: connection.provider }, policy.rating);
  if (!conflict) return;
  const name = connection.name?.trim() || connection.model?.trim() || connection.provider;
  throw new ContentRatingConnectionError(name, conflict);
}

/**
 * Checks everything a turn of the active chat could answer with, before the turn changes anything: the Model, the
 * agents connection and the fallback. Throws for the first one the rating rules out.
 */
export async function assertActiveChatConnectionsFit(
  db: DB,
  connections: {
    getById(id: string): Promise<CheckedConnection | null>;
    getDefault(): Promise<CheckedConnection | null>;
  },
  mainConnectionId: string | null | undefined,
): Promise<void> {
  const policy = await activeChatRatingPolicy(db);
  if (!policy) return;
  await assertActiveChatCharactersFit(db, policy.rating);
  // The random pool is filtered where it is drawn.
  if (mainConnectionId !== "random") {
    const main = mainConnectionId ? await connections.getById(mainConnectionId) : await connections.getDefault();
    if (main) await assertConnectionFitsActiveChat(db, main);
  }
  for (const id of [policy.agentConnectionId, policy.fallbackConnectionId]) {
    const connection = id ? await connections.getById(id) : null;
    if (connection) await assertConnectionFitsActiveChat(db, connection);
  }
}
