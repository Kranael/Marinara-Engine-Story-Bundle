// Searching, filtering and ordering bundles, the same way in the gallery and on Home.
import type { Chat, ContentRating, StoryBundle } from "@marinara-engine/shared";
import type { ResourcePanelSort } from "../stores/ui.store";
import { formatCardLibraryMeta, matchesCardLibrarySearch, parseCardLibrarySearchQuery } from "./card-library-search";
import { sortBasicPanelItems } from "./panel-sort";

export const STORY_BUNDLE_RATING_FILTERS = ["all", "sfw", "nsfw", "unrated"] as const;
export type StoryBundleRatingFilter = (typeof STORY_BUNDLE_RATING_FILTERS)[number];
export type StoryBundleSort = ResourcePanelSort | "played";

/** The description without its HTML, for searching and for the line under a title. */
export function storyBundlePlainDescription(description: string | null | undefined): string {
  return (description ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** The chats started from a bundle, the one played last first. */
export function storyBundleChats(chats: readonly Chat[] | undefined, bundleId: string): Chat[] {
  const playedAt = (chat: Chat) => Date.parse(chat.lastMessageAt ?? chat.updatedAt) || 0;
  return (chats ?? [])
    .filter((chat) => (chat.metadata as { storyBundleId?: unknown } | null)?.storyBundleId === bundleId)
    .sort((a, b) => playedAt(b) - playedAt(a));
}

/** When each bundle was last played, from the chats started with it. */
export function storyBundleLastPlayed(chats: readonly Chat[] | undefined): Map<string, string> {
  const lastPlayed = new Map<string, string>();
  for (const chat of chats ?? []) {
    const bundleId = (chat.metadata as { storyBundleId?: unknown } | null)?.storyBundleId;
    if (typeof bundleId !== "string") continue;
    const played = chat.lastMessageAt ?? chat.updatedAt;
    const known = lastPlayed.get(bundleId);
    if (!known || Date.parse(played) > Date.parse(known)) lastPlayed.set(bundleId, played);
  }
  return lastPlayed;
}

export function browseStoryBundles(
  bundles: readonly StoryBundle[],
  options: {
    search: string;
    rating: StoryBundleRatingFilter;
    sort: StoryBundleSort;
    lastPlayed?: ReadonlyMap<string, string>;
  },
): StoryBundle[] {
  const { search, rating, sort, lastPlayed } = options;
  const query = parseCardLibrarySearchQuery(search);
  const sorted = sortBasicPanelItems(
    [...bundles],
    sort === "played" ? "newest" : sort,
    (bundle) => bundle.name,
    (bundle) => bundle.createdAt,
  );
  if (sort === "played") {
    const playedAt = (bundle: StoryBundle) => Date.parse(lastPlayed?.get(bundle.id) ?? "") || 0;
    // Stable, so bundles nobody played yet follow in the order above, newest first.
    sorted.sort((a, b) => playedAt(b) - playedAt(a));
  }
  return sorted.filter(
    (bundle) =>
      (rating === "all" || ((bundle.rating as ContentRating | null) ?? "unrated") === rating) &&
      matchesCardLibrarySearch(
        {
          name: bundle.name,
          title: bundle.comment,
          meta: formatCardLibraryMeta(bundle.creator, bundle.version),
          summary: storyBundlePlainDescription(bundle.description),
          tags: bundle.tags,
        },
        query,
      ),
  );
}
