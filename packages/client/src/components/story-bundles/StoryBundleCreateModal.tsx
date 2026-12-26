import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { ContentRating } from "@marinara-engine/shared";
import { useCreateStoryBundle } from "../../hooks/use-story-bundles";
import { toastError } from "../../lib/error-text";
import { useUIStore } from "../../stores/ui.store";
import { Modal } from "../ui/Modal";
import { ContentRatingToggle } from "./ContentRatingToggle";

/** A new bundle needs a title and a rating: which characters fit and which connections it runs on follow from it. */
export function StoryBundleCreateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const openStoryBundleDetail = useUIStore((state) => state.openStoryBundleDetail);
  const createBundle = useCreateStoryBundle();
  const [name, setName] = useState("");
  const [rating, setRating] = useState<ContentRating | null>(null);
  const nameId = useId();

  useEffect(() => {
    if (!open) return;
    setName("");
    setRating(null);
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !rating || createBundle.isPending) return;
    try {
      const bundle = await createBundle.mutateAsync({ name: name.trim(), rating });
      onClose();
      openStoryBundleDetail(bundle.id);
    } catch (error) {
      toastError(error, t("storyBundles.createFailed", "Failed to create the story bundle."));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("storyBundles.createDialogTitle", "Create Story Bundle")}
      width="max-w-md"
      testId="story-bundle-create-dialog"
      closeDisabled={createBundle.isPending}
    >
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <div className="space-y-1.5">
          <label htmlFor={nameId} className="text-xs font-medium text-[var(--foreground)]">
            {t("storyBundles.createPromptMessage", "Enter a title for the new story bundle.")}
          </label>
          <input
            id={nameId}
            data-testid="story-bundle-create-name"
            data-autofocus
            value={name}
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("storyBundles.namePlaceholder", "Title of this story bundle…")}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--foreground)]">{t("contentRating.label")}</span>
          <ContentRatingToggle
            rating={rating}
            onChange={setRating}
            disabled={createBundle.isPending}
            testIdPrefix="story-bundle-create-rating"
          />
          <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
            {t(rating ? `contentRating.editor.hint.${rating}` : "contentRating.create.hint")}
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            data-testid="story-bundle-create-cancel"
            onClick={onClose}
            disabled={createBundle.isPending}
            className="mari-chrome-control px-3 py-1.5 text-xs"
          >
            {t("storyBundles.cancel", "Cancel")}
          </button>
          <button
            type="submit"
            data-testid="story-bundle-create-confirm"
            disabled={!name.trim() || !rating || createBundle.isPending}
            className="mari-chrome-control mari-chrome-control--primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("storyBundles.create", "Create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
