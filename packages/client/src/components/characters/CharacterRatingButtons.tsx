import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { ContentRating } from "@marinara-engine/shared";
import { useRateCharacters } from "../../hooks/use-characters";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { toastError } from "../../lib/error-text";
import { ContentRatingIcon } from "../story-bundles/ContentRatingBadge";
import { Button } from "../ui/Button";

/** Tags every selected character as SFW or NSFW. NSFW asks first, because it states that all of them are adults. */
export function CharacterRatingButtons({
  selectedIds,
  onApplied,
}: {
  selectedIds: ReadonlySet<string>;
  onApplied: () => void;
}) {
  const { t } = useTranslation();
  const rate = useRateCharacters();
  const apply = async (rating: ContentRating) => {
    const count = selectedIds.size;
    if (
      rating === "nsfw" &&
      !(await showConfirmDialog({
        title: t("contentRating.character.confirmNsfwTitle", { count }),
        message: t("contentRating.members.adultsOnly"),
        confirmLabel: t("contentRating.character.confirmNsfw"),
        testId: "character-rating-confirm",
      }))
    ) {
      return;
    }
    try {
      const { updatedIds } = await rate.mutateAsync({ ids: [...selectedIds], rating });
      toast.success(t(`contentRating.character.tagged.${rating}`, { count: updatedIds.length }));
      onApplied();
    } catch (error) {
      toastError(error, t("contentRating.character.failed"));
    }
  };
  return (
    <>
      {(["sfw", "nsfw"] as const).map((rating) => (
        <Button
          key={rating}
          data-testid={`characters-bulk-rating-${rating}`}
          onClick={() => void apply(rating)}
          disabled={selectedIds.size === 0 || rate.isPending}
          aria-label={t(`contentRating.character.tagAs.${rating}`)}
          title={t(`contentRating.character.tagAs.${rating}`)}
          className="flex-1 px-3 py-2 text-xs"
        >
          <ContentRatingIcon rating={rating} />
          {t(`contentRating.badge.${rating}`)}
        </Button>
      ))}
    </>
  );
}
