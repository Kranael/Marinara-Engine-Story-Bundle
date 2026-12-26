import { useTranslation } from "react-i18next";
import { isContentRating, type ContentRating } from "@marinara-engine/shared";
import { useCharacter, useRateCharacters } from "../../hooks/use-characters";
import { toastError } from "../../lib/error-text";
import { ContentRatingToggle } from "../story-bundles/ContentRatingToggle";

/** The character's SFW/NSFW tag. Saved at once and apart from the card, so no card file or version carries it. */
export function CharacterRatingField({ characterId }: { characterId: string }) {
  const { t } = useTranslation();
  const { data } = useCharacter(characterId);
  const rate = useRateCharacters();
  const stored = (data as { contentRating?: unknown } | undefined)?.contentRating;
  const rating = isContentRating(stored) ? stored : null;
  const change = (next: ContentRating) => {
    if (next === rating) return;
    rate.mutate(
      { ids: [characterId], rating: next },
      { onError: (error) => toastError(error, t("contentRating.character.failed")) },
    );
  };
  return (
    <div className="space-y-1.5" data-testid="character-rating" data-rating={rating ?? "unrated"}>
      <span className="mari-editor-label">{t("contentRating.label")}</span>
      <ContentRatingToggle
        rating={rating}
        onChange={change}
        disabled={rate.isPending}
        testIdPrefix="character-rating"
      />
      <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
        {t(`contentRating.character.hint.${rating ?? "unrated"}`)}
      </p>
    </div>
  );
}
