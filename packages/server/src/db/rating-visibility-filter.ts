// Which rows a run limited to one rating may read or change. It fails closed: an untagged character, an unrated chat, a
// row of a chat that cannot be found and a table whose rows name no chat or character are all left out. Personas and
// lorebooks have no tag; a lorebook is left out only when it belongs to a hidden chat or character.
import { isContentRating, PROFESSOR_MARI_ID, type ContentRating } from "@marinara-engine/shared";
import { wasCreatedInRun } from "../platform/rating-visibility.js";

type Row = Record<string, unknown>;

const CHAT_COLUMNS = ["chatId", "sourceChatId", "targetChatId", "lastChatId"] as const;
/** Generated text about characters and chats, without a column that says whose it is. */
const UNATTRIBUTED_TABLES = /^(?:noodle|noodler|slurp|game_turn_storyboard_keyframes)(?:_|$)/u;

const chatRatings = new WeakMap<Row, { metadata: unknown; rating: ContentRating | null }>();

function chatRating(row: Row): ContentRating | null {
  const cached = chatRatings.get(row);
  if (cached && cached.metadata === row.metadata) return cached.rating;
  let rating: ContentRating | null = null;
  try {
    const metadata =
      typeof row.metadata === "string" ? (JSON.parse(row.metadata) as Row | null) : (row.metadata as Row);
    const value = metadata?.contentRating;
    rating = isContentRating(value) ? value : null;
  } catch {
    // Unreadable metadata counts as unrated.
  }
  chatRatings.set(row, { metadata: row.metadata, rating });
  return rating;
}

/** Without a tag, only what this run created itself. A row with the other tag never counts. */
function ownUntagged(table: string, row: Row, tag: unknown): boolean {
  return !isContentRating(tag) && wasCreatedInRun(table, row.id);
}

function characterVisible(row: Row, rating: ContentRating): boolean {
  return (
    row.id === PROFESSOR_MARI_ID ||
    row.library === "persona" ||
    row.contentRating === rating ||
    ownUntagged("characters", row, row.contentRating)
  );
}

function chatVisibleFor(row: Row, rating: ContentRating): boolean {
  const tag = chatRating(row);
  return tag === rating || ownUntagged("chats", row, tag);
}

/** `rows` reads a table as it is in memory, without this filter. */
export function ratingRowFilter(
  table: string,
  rating: ContentRating,
  rows: (table: string) => readonly Row[],
): (row: Row) => boolean {
  if (table === "characters") return (row) => characterVisible(row, rating);
  if (table === "chats") return (row) => chatVisibleFor(row, rating);
  if (table === "story_bundles") return (row) => row.rating === rating || ownUntagged("story_bundles", row, row.rating);
  if (UNATTRIBUTED_TABLES.test(table)) return () => false;

  const lazySet = (source: string, visible: (row: Row) => boolean) => {
    let ids: Set<unknown> | null = null;
    return (id: unknown) => {
      ids ??= new Set(
        rows(source)
          .filter(visible)
          .map((row) => row.id),
      );
      return ids.has(id);
    };
  };
  const chatVisible = lazySet("chats", (row) => chatVisibleFor(row, rating));
  const cardVisible = lazySet("characters", (row) => characterVisible(row, rating));
  const ownerVisible = (row: Row) =>
    CHAT_COLUMNS.every((column) => row[column] == null || row[column] === "" || chatVisible(row[column])) &&
    (row.characterId == null || row.characterId === "" || cardVisible(row.characterId));
  if (table === "message_swipes") {
    const messageVisible = lazySet("messages", ownerVisible);
    return (row) => messageVisible(row.messageId);
  }
  if (table === "lorebook_entries") {
    const lorebookVisible = lazySet("lorebooks", ownerVisible);
    return (row) => lorebookVisible(row.lorebookId);
  }
  return ownerVisible;
}
