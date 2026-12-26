import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import { characterRatingRejection, type ContentRating } from "@marinara-engine/shared";
import { useCharacterListRows } from "../../hooks/use-characters";
import { useStoryBundle } from "../../hooks/use-story-bundles";
import { ContentRatingBadge } from "./ContentRatingBadge";

/** What a rating means for the bundle's characters: who gets the tag with it, and who does not belong. */
export function useStoryBundleRatingMembers(bundleId: string | null, rating: ContentRating | null) {
  const bundle = useStoryBundle(bundleId);
  const rows = useCharacterListRows({ enabled: bundleId !== null });
  const members = useMemo(() => {
    const ids = new Set([...(bundle.data?.characterIds ?? []), ...(bundle.data?.partyCharacterIds ?? [])]);
    return (rows.data ?? []).filter((row) => ids.has(row.id));
  }, [bundle.data, rows.data]);
  const withReason = (reason: "character_untagged" | "character_mismatch") =>
    rating ? members.filter((member) => characterRatingRejection(member.contentRating, rating) === reason) : [];
  return {
    loading: bundleId !== null && (bundle.isPending || rows.isPending),
    untagged: withReason("character_untagged"),
    mismatched: withReason("character_mismatch"),
  };
}

export type StoryBundleRatingMembersState = ReturnType<typeof useStoryBundleRatingMembers>;

/** Names the characters a rating tags, so confirming it is a decision about each of them. */
export function StoryBundleRatingMembers({
  rating,
  members,
}: {
  rating: ContentRating;
  members: StoryBundleRatingMembersState;
}) {
  const { t } = useTranslation();
  return (
    <>
      {members.mismatched.length > 0 && (
        <p
          role="alert"
          data-testid="story-bundle-rating-mismatch"
          className="flex items-start gap-2 rounded-lg bg-[var(--destructive)]/10 px-3 py-2 text-xs text-[var(--destructive)]"
        >
          <AlertTriangle size="0.875rem" className="mt-px shrink-0" />
          <span className="min-w-0 break-words">
            {t(`contentRating.rejected.character_mismatch.${rating}`, {
              names: members.mismatched.map((member) => member.data.name).join(", "),
            })}
          </span>
        </p>
      )}
      {members.untagged.length > 0 && (
        <div data-testid="story-bundle-rating-untagged" className="space-y-1.5">
          <p className="text-xs text-[var(--foreground)]">{t(`contentRating.members.willTag.${rating}`)}</p>
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-[var(--border)] p-2 text-xs">
            {members.untagged.map((member) => (
              <li key={member.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{member.data.name}</span>
                <ContentRatingBadge rating={rating} />
              </li>
            ))}
          </ul>
          {rating === "nsfw" && (
            <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("contentRating.members.adultsOnly")}</p>
          )}
        </div>
      )}
    </>
  );
}
