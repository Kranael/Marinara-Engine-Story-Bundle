import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CONTENT_FRAME_MAX_LENGTH, DEFAULT_CONTENT_FRAMES, type ContentRating } from "@marinara-engine/shared";
import { useContentFrameTexts, useSaveContentFrameTexts } from "../../hooks/use-content-rating";
import { Modal } from "../ui/Modal";

/** The standing text every request of a world with this rating starts with. One text per rating, for all worlds. */
export function ContentFrameModal({ rating, onClose }: { rating: ContentRating; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: texts } = useContentFrameTexts();
  const save = useSaveContentFrameTexts();
  const [draft, setDraft] = useState("");
  useEffect(() => {
    if (texts) setDraft(texts[rating] ?? DEFAULT_CONTENT_FRAMES[rating]);
  }, [texts, rating]);

  const handleSave = async () => {
    const text = draft.trim();
    const next = { ...texts };
    // The default is not stored, so a later improvement of it still arrives. Empty means the default, never "off".
    if (!text || text === DEFAULT_CONTENT_FRAMES[rating]) delete next[rating];
    else next[rating] = text;
    try {
      await save.mutateAsync(next);
      onClose();
    } catch (error) {
      console.error("[contentFrame] Save failed:", error);
      toast.error(t("contentRating.frame.saveFailed"));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t(`contentRating.frame.title.${rating}`)}
      width="max-w-2xl"
      testId="content-frame-modal"
      closeDisabled={save.isPending}
    >
      <div className="flex flex-col gap-3 p-4">
        <p className="text-xs text-[var(--muted-foreground)]">{t("contentRating.frame.hint")}</p>
        <textarea
          data-testid="content-frame-text"
          aria-label={t(`contentRating.frame.title.${rating}`)}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={CONTENT_FRAME_MAX_LENGTH}
          rows={14}
          disabled={!texts || save.isPending}
          className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary)]"
        />
        <div className="flex justify-between gap-2">
          <button
            type="button"
            data-testid="content-frame-reset"
            onClick={() => setDraft(DEFAULT_CONTENT_FRAMES[rating])}
            disabled={save.isPending}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--accent)] disabled:opacity-50"
          >
            {t("contentRating.frame.reset")}
          </button>
          <button
            type="button"
            data-testid="content-frame-save"
            onClick={() => void handleSave()}
            disabled={!texts || save.isPending}
            className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
          >
            {t("contentRating.frame.save")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
