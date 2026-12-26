import { useTranslation } from "react-i18next";
import { Flame, Leaf } from "lucide-react";
import type { ContentRating } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";

/** Flame for NSFW, leaf for SFW. Always next to the word, which carries the meaning. */
export function ContentRatingIcon({ rating, className }: { rating: ContentRating; className?: string }) {
  const Icon = rating === "nsfw" ? Flame : Leaf;
  return (
    <Icon aria-hidden data-rating-icon={rating} strokeWidth={2.5} className={cn("size-[1.2em] shrink-0", className)} />
  );
}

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
        "inline-flex shrink-0 items-center gap-[0.3em] whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase leading-none tracking-wide ring-1",
        rating === "nsfw" && "bg-red-700 text-white ring-red-400/60",
        rating === "sfw" && "bg-emerald-800 text-white ring-emerald-400/50",
        !rating && "bg-[var(--card)]/90 text-[var(--muted-foreground)] ring-[var(--border)]",
        className,
      )}
    >
      {rating && <ContentRatingIcon rating={rating} />}
      {rating ? t(`contentRating.badge.${rating}`) : t("contentRating.badge.unrated")}
    </span>
  );
}
