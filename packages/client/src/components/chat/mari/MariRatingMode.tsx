import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { contentRatingConflict, type ContentRating, type RatedConnection } from "@marinara-engine/shared";
import { api } from "../../../lib/api-client";
import { ContentRatingBadge } from "../../story-bundles/ContentRatingBadge";
import { ContentRatingToggle } from "../../story-bundles/ContentRatingToggle";

type HiddenCounts = { characters: number; chats: number; storyBundles: number };

/**
 * Professor Mari's mode above the composer. It is chosen once per chat, because the whole history is sent with every
 * message. Afterwards it says what she cannot see; she herself is never told.
 */
export function MariRatingMode({
  rating,
  hasMessages,
  connection,
  disabled,
  onChoose,
}: {
  rating: ContentRating | null;
  hasMessages: boolean;
  connection: (Omit<RatedConnection, "provider"> & { name?: string; provider?: string }) | null;
  disabled: boolean;
  onChoose: (rating: ContentRating) => void;
}) {
  const { t } = useTranslation();
  const hidden = useQuery({
    queryKey: ["professor-mari", "hidden-by-rating", rating],
    queryFn: ({ signal }) =>
      api.get<HiddenCounts>(`/professor-mari/workspace/hidden-by-rating?rating=${rating}`, { signal }),
    enabled: rating !== null,
    staleTime: 30_000,
  });
  if (!rating) {
    return (
      <div
        data-testid="mari-rating-choice"
        className="mb-2 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-xs"
      >
        <p className="font-medium text-[var(--foreground)]">
          {t(hasMessages ? "contentRating.mari.chooseNew" : "contentRating.mari.choose")}
        </p>
        <ContentRatingToggle rating={null} onChange={onChoose} disabled={disabled} testIdPrefix="mari-rating" />
        <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("contentRating.mari.hint")}</p>
      </div>
    );
  }
  const conflict = connection?.provider
    ? contentRatingConflict({ ...connection, provider: connection.provider }, rating)
    : null;
  const total = hidden.data ? hidden.data.characters + hidden.data.chats + hidden.data.storyBundles : 0;
  return (
    <div
      data-testid="mari-rating-mode"
      data-rating={rating}
      className="mb-1.5 flex px-1 flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-[var(--muted-foreground)]"
    >
      <ContentRatingBadge rating={rating} testId="mari-rating-badge" />
      {total > 0 && <span data-testid="mari-rating-hidden">{t("contentRating.mari.hidden", { count: total })}</span>}
      {conflict && (
        <span role="alert" data-testid="mari-rating-conflict" className="text-[var(--destructive)]">
          {t(`contentRating.mari.blocked.${conflict}`, { name: connection?.name ?? "" })}
        </span>
      )}
    </div>
  );
}
