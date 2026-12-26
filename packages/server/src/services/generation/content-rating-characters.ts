// Characters and the rating of the world they are used in. A character belongs to SFW or to NSFW worlds, never both;
// one without a tag cannot be used in a rated world. Personas have no tag on purpose: the player writes them.
import {
  CHAT_CONTENT_RATING_KEY,
  characterRatingRejection,
  isContentRating,
  PROFESSOR_MARI_ID,
  type ContentRating,
  type ContentRatingRejection,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { inArray } from "../../db/file-query.js";
import { characters } from "../../db/schema/index.js";
import { AppError } from "../../lib/app-error.js";

const LABEL: Record<ContentRating, string> = { sfw: "SFW", nsfw: "NSFW" };

function rejectionText(reason: ContentRatingRejection, names: string, rating: ContentRating | null): string {
  const label = rating ? LABEL[rating] : "";
  switch (reason) {
    case "chat_final":
      return `This chat is ${label} for good. Start a new chat for another rating.`;
    case "bundle_final":
      return `"${names}" is ${label} and not empty, so its rating can no longer change.`;
    case "bundle_unrated":
      return `Choose SFW or NSFW for "${names}" first.`;
    case "character_untagged":
      return `Tag these characters as SFW or NSFW first: ${names}.`;
    case "character_mismatch":
      return `These characters are not ${label} and cannot be used here: ${names}.`;
  }
}

/** A change or a send that would mix SFW and NSFW. Nothing was saved or sent. */
export class ContentRatingRejectedError extends AppError<"content_rating_rejected"> {
  constructor(reason: ContentRatingRejection, rating: ContentRating | null, names = "") {
    super(409, "content_rating_rejected", rejectionText(reason, names, rating), { reason, names, rating });
    this.name = "ContentRatingRejectedError";
  }
}

function cardName(data: string): string {
  try {
    const name = (JSON.parse(data) as { name?: unknown } | null)?.name;
    return typeof name === "string" && name.trim() ? name.trim() : "Unknown";
  } catch {
    return "Unknown";
  }
}

/** Throws when one of the characters does not belong in a world with this rating. Unknown ids are left to the caller. */
export async function assertCharactersFitRating(
  db: Pick<DB, "select">,
  characterIds: readonly unknown[],
  rating: ContentRating,
): Promise<void> {
  const ids = [
    ...new Set(
      characterIds.filter((id): id is string => typeof id === "string" && id !== "" && id !== PROFESSOR_MARI_ID),
    ),
  ];
  if (ids.length === 0) return;
  const rows = await db.select().from(characters).where(inArray(characters.id, ids));
  const rejected = { character_untagged: [] as string[], character_mismatch: [] as string[] };
  for (const row of rows) {
    if (row.library !== "character") continue;
    const reason = characterRatingRejection(row.contentRating, rating);
    if (reason) rejected[reason].push(cardName(row.data));
  }
  // A mismatch cannot be solved by tagging, so it is named first.
  for (const reason of ["character_mismatch", "character_untagged"] as const) {
    if (rejected[reason].length > 0) {
      throw new ContentRatingRejectedError(reason, rating, rejected[reason].join(", "));
    }
  }
}

function idList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Every character whose card a chat can send: members, the played character, and a Game's party and GM. */
export function chatCharacterIds(
  chat: { characterIds?: unknown; personaCharacterId?: string | null },
  metadata: Record<string, unknown> | null,
): unknown[] {
  const setup = metadata?.gameSetupConfig as
    { partyCharacterIds?: unknown; gmCharacterId?: unknown } | null | undefined;
  return [
    ...idList(chat.characterIds),
    chat.personaCharacterId,
    ...idList(metadata?.gamePartyCharacterIds),
    metadata?.gameGmCharacterId,
    ...idList(setup?.partyCharacterIds),
    setup?.gmCharacterId,
  ];
}

/** Checks the characters a write adds to a rated chat. Those already in it are checked before each send instead. */
export async function assertAddedCharactersFit(
  db: Pick<DB, "select">,
  metadata: Record<string, unknown> | null | undefined,
  before: readonly unknown[],
  after: readonly unknown[],
): Promise<void> {
  const rating = metadata?.[CHAT_CONTENT_RATING_KEY];
  if (!isContentRating(rating)) return;
  const known = new Set(before);
  await assertCharactersFitRating(
    db,
    after.filter((id) => !known.has(id)),
    rating,
  );
}
