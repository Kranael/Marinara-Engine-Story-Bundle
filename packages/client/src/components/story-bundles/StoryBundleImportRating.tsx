import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ContentRating } from "@marinara-engine/shared";
import { useRateStoryBundle } from "../../hooks/use-story-bundles";
import { toastError } from "../../lib/error-text";
import { ContentRatingBadge } from "./ContentRatingBadge";
import { ContentRatingToggle } from "./ContentRatingToggle";
import { StoryBundleRatingMembers, useStoryBundleRatingMembers } from "./StoryBundleRatingMembers";

/**
 * The rating of a bundle that was just imported. The file's own rating is only mentioned, never preselected, and the
 * characters get their tag with this choice. Skipping it leaves the bundle unrated, and it asks again before a start.
 */
export function StoryBundleImportRating({
  bundleId,
  suggestedRating,
}: {
  bundleId: string;
  suggestedRating: ContentRating | null;
}) {
  const { t } = useTranslation();
  const [rating, setRating] = useState<ContentRating | null>(null);
  const members = useStoryBundleRatingMembers(bundleId, rating);
  const rateBundle = useRateStoryBundle();

  if (rateBundle.data?.rating) {
    return <ContentRatingBadge rating={rateBundle.data.rating} testId={`story-bundle-import-rated-${bundleId}`} />;
  }
  const save = () => {
    if (!rating) return;
    rateBundle.mutate(
      { id: bundleId, rating, tagCharacterIds: members.untagged.map((member) => member.id) },
      { onError: (error) => toastError(error, t("contentRating.import.failed")) },
    );
  };
  return (
    <div data-testid={`story-bundle-import-rating-${bundleId}`} className="mt-2 space-y-2">
      <p>{t("contentRating.import.choose")}</p>
      {suggestedRating && (
        <p className="text-[var(--muted-foreground)]">{t(`contentRating.import.suggested.${suggestedRating}`)}</p>
      )}
      <ContentRatingToggle
        rating={rating}
        onChange={setRating}
        disabled={rateBundle.isPending}
        testIdPrefix="story-bundle-import-rating"
      />
      {rating && <StoryBundleRatingMembers rating={rating} members={members} />}
      <button
        type="button"
        data-testid="story-bundle-import-rating-save"
        onClick={save}
        disabled={!rating || members.loading || members.mismatched.length > 0 || rateBundle.isPending}
        className="mari-chrome-control mari-chrome-control--primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
      >
        {t("contentRating.import.save")}
      </button>
    </div>
  );
}
