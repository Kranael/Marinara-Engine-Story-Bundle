import { useTranslation } from "react-i18next";
import type { ContentRating } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";

/** SFW / NSFW mark of a world, on bundles and on the chats started from them. */
export function ContentRatingBadge({
  rating,
  className,
  testId = "content-rating-badge",
}: {
  rating: ContentRating | null;
  className?: string;
  testId?: string;
}) {
  const { t } = useTranslation();
  return (
    <span
      data-testid={testId}
      data-rating={rating ?? "unrated"}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase leading-none tracking-wide ring-1",
        rating === "nsfw" && "bg-rose-950/85 text-rose-200 ring-rose-400/50",
        rating === "sfw" && "bg-emerald-950/85 text-emerald-200 ring-emerald-400/50",
        !rating && "bg-[var(--card)]/90 text-[var(--muted-foreground)] ring-[var(--border)]",
        className,
      )}
    >
      {rating ? t(`contentRating.badge.${rating}`) : t("contentRating.badge.unrated")}
    </span>
  );
}
