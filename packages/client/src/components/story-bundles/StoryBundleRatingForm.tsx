import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ContentRating } from "@marinara-engine/shared";
import { ContentFrameModal } from "./ContentFrameModal";
import { ContentRatingToggle } from "./ContentRatingToggle";

/** The world's rating, for every mode it is started in, and its own lines for the content frame. */
export function StoryBundleRatingForm({
  rating,
  onRatingChange,
  locked,
  note,
  onNoteChange,
}: {
  rating: ContentRating | null;
  onRatingChange: (rating: ContentRating) => void;
  /** The bundle holds something, so its rating can no longer change. */
  locked: boolean;
  note: string;
  onNoteChange: (note: string) => void;
}) {
  const { t } = useTranslation();
  const [showFrame, setShowFrame] = useState(false);
  return (
    <div
      data-testid="story-bundle-editor-rating"
      className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/40 p-3"
    >
      <div className="space-y-1.5">
        <h4 className="text-xs font-semibold text-[var(--foreground)]">{t("contentRating.label")}</h4>
        <ContentRatingToggle
          rating={rating}
          onChange={onRatingChange}
          disabled={locked}
          testIdPrefix="story-bundle-editor-rating"
        />
        <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
          {t(rating ? `contentRating.editor.hint.${rating}` : "contentRating.editor.hint.unrated")}
        </p>
        {locked && (
          <p
            data-testid="story-bundle-editor-rating-locked"
            className="text-[0.6875rem] text-[var(--muted-foreground)]"
          >
            {t("contentRating.editor.locked")}
          </p>
        )}
        {rating && (
          <button
            type="button"
            data-testid="story-bundle-editor-rating-frame"
            onClick={() => setShowFrame(true)}
            className="mari-chrome-control inline-flex items-center px-3 py-1.5 text-xs"
          >
            {t(`contentRating.frame.open.${rating}`)}
          </button>
        )}
        {showFrame && rating && <ContentFrameModal rating={rating} onClose={() => setShowFrame(false)} />}
      </div>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-[var(--muted-foreground)]">{t("contentRating.editor.note")}</span>
        <textarea
          data-testid="story-bundle-editor-rating-note"
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          placeholder={t("contentRating.editor.notePlaceholder")}
          maxLength={4000}
          rows={3}
          className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
        />
      </label>
    </div>
  );
}
