import { useTranslation } from "react-i18next";
import type { ContentRating } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { ContentRatingIcon } from "./ContentRatingBadge";

/** Two buttons, neither pressed while the world is unrated: the rating is always a deliberate choice. */
export function ContentRatingToggle({
  rating,
  onChange,
  disabled,
  testIdPrefix,
}: {
  rating: ContentRating | null;
  onChange: (rating: ContentRating) => void;
  disabled?: boolean;
  testIdPrefix: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex gap-1.5" role="group" aria-label={t("contentRating.label")}>
      {(["sfw", "nsfw"] as const).map((value) => (
        <button
          key={value}
          type="button"
          data-testid={`${testIdPrefix}-${value}`}
          onClick={() => onChange(value)}
          aria-pressed={rating === value}
          disabled={disabled}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
            rating === value
              ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
              : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
          )}
        >
          <ContentRatingIcon rating={value} />
          {t(`contentRating.badge.${value}`)}
        </button>
      ))}
    </div>
  );
}
