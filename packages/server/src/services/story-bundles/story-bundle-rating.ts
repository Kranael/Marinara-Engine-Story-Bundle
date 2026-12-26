// A Story Bundle is SFW or NSFW from the start, and its characters must carry the same tag. The rating stays once the
// bundle holds anything: an NSFW world turned SFW would send its scenarios and lorebooks to a subscription.
import {
  isContentRating,
  type ContentRating,
  type StoryBundle,
  type UpdateStoryBundleInput,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { inArray } from "../../db/file-query.js";
import { characters } from "../../db/schema/index.js";
import { assertCharactersFitRating, ContentRatingRejectedError } from "../generation/content-rating-characters.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createStoryBundlesStorage } from "../storage/story-bundles.storage.js";

type RatedBundle = Pick<
  StoryBundle,
  "name" | "rating" | "characterIds" | "partyCharacterIds" | "lorebookIds" | "scenarios"
>;

function isEmptyBundle(bundle: RatedBundle): boolean {
  return (
    bundle.characterIds.length === 0 &&
    bundle.partyCharacterIds.length === 0 &&
    bundle.lorebookIds.length === 0 &&
    bundle.scenarios.length === 0
  );
}

/** Throws when a saved change would alter a fixed rating or bring in a character that does not belong. */
export async function assertBundleChangeFits(
  db: DB,
  stored: RatedBundle,
  change: UpdateStoryBundleInput,
): Promise<void> {
  const rating = change.rating === undefined ? stored.rating : change.rating;
  const ratingChanges = rating !== stored.rating;
  if (ratingChanges && stored.rating && !isEmptyBundle(stored)) {
    throw new ContentRatingRejectedError("bundle_final", stored.rating, stored.name);
  }
  const before = new Set([...stored.characterIds, ...stored.partyCharacterIds]);
  const after = [
    ...(change.characterIds ?? stored.characterIds),
    ...(change.partyCharacterIds ?? stored.partyCharacterIds),
  ];
  const added = after.filter((id) => !before.has(id));
  if (!rating) {
    if (added.length > 0) throw new ContentRatingRejectedError("bundle_unrated", null, stored.name);
    return;
  }
  await assertCharactersFitRating(db, ratingChanges ? after : added, rating);
}

/**
 * Rates a bundle that has no rating yet (imported, or older than the rating) and tags the characters the user
 * confirmed with it. Characters that already carry a tag keep it. All or nothing.
 */
export async function rateStoryBundle(
  db: DB,
  bundle: Pick<StoryBundle, "id" | "name" | "rating" | "characterIds" | "partyCharacterIds">,
  rating: ContentRating,
  tagCharacterIds: readonly string[],
) {
  if (bundle.rating && bundle.rating !== rating) {
    throw new ContentRatingRejectedError("bundle_final", bundle.rating, bundle.name);
  }
  const members = [...new Set([...bundle.characterIds, ...bundle.partyCharacterIds])];
  return db.transaction(async (tx) => {
    const confirmed = members.filter((id) => tagCharacterIds.includes(id));
    if (confirmed.length > 0) {
      const rows = await tx.select().from(characters).where(inArray(characters.id, confirmed));
      const untagged = rows.filter((row) => !isContentRating(row.contentRating)).map((row) => row.id);
      await createCharactersStorage(tx as DB).setContentRating(untagged, rating);
    }
    await assertCharactersFitRating(tx, members, rating);
    return createStoryBundlesStorage(tx as DB).update(bundle.id, { rating });
  });
}
