// One bundle in full: artwork, tags, the three start buttons, edit / export / delete and the sanitized description.
// The gallery shows it beside the grid; Home has a page of its own (StoryBundleWorldPage).
import { useMemo, type CSSProperties } from "react";
import { BookMarked, Loader2, Pencil, Trash2, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { StoryBundle } from "@marinara-engine/shared";
import { useStoryBundleActions } from "../../hooks/use-story-bundle-actions";
import type { StoryBundleStarts } from "../../hooks/use-story-bundle-starts";
import { formatCardLibraryMeta } from "../../lib/card-library-search";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import { sanitizeStoryBundleDescription } from "../../lib/story-bundle-html";
import { cn, fitAvatarCropToAspect, getAvatarCropStyle } from "../../lib/utils";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { ContentRatingBadge } from "./ContentRatingBadge";

export function StoryBundleDetailCard({
  bundle,
  starts,
  onEdit,
}: {
  bundle: StoryBundle;
  starts: StoryBundleStarts;
  onEdit: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { exportBundle, remove, exportingId } = useStoryBundleActions();
  const meta = formatCardLibraryMeta(bundle.creator, bundle.version);
  const sanitizedDescription = useMemo(
    () => (bundle.description ? sanitizeStoryBundleDescription(bundle.description) : ""),
    [bundle.description],
  );

  return (
    <div data-testid="story-bundle-gallery-detail" className="space-y-4">
      <div className="overflow-hidden rounded-[1.5rem] border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--background)]/70 shadow-[0_24px_70px_-40px_rgba(15,23,42,0.95)] sm:rounded-[2rem]">
        <div
          data-story-bundle-gallery-detail-artwork
          className={cn(
            "relative aspect-square overflow-hidden",
            !bundle.imagePath && "mari-panel-gradient-surface mari-panel-gradient--story-bundles",
          )}
        >
          {bundle.imagePath ? (
            <img
              src={bundle.imagePath}
              alt={bundle.name}
              className="h-full w-full object-cover"
              style={getAvatarCropStyle(fitAvatarCropToAspect(bundle.avatarCrop, 1))}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-white">
              <BookMarked size="2.5rem" />
            </div>
          )}
          <ContentRatingBadge
            rating={bundle.rating}
            testId="story-bundle-gallery-detail-rating"
            className="absolute right-3 top-3 px-2 py-1 text-[0.6875rem]"
          />
        </div>

        <div className="space-y-4 p-5">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold text-[var(--marinara-chat-chrome-panel-title)] sm:text-2xl">
              {bundle.name}
            </h2>
            {bundle.comment && (
              <p className="mt-1 truncate text-sm italic text-[var(--marinara-chat-chrome-panel-muted)]">
                {bundle.comment}
              </p>
            )}
            {meta && (
              <p className="mt-1 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--marinara-chat-chrome-panel-muted)]">
                {meta}
              </p>
            )}
          </div>

          {bundle.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {bundle.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-[var(--marinara-chat-chrome-highlight-bg)] px-2 py-1 text-[0.625rem] font-medium text-[var(--marinara-chat-chrome-panel-text)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid={`story-bundle-gallery-mode-conversation-${bundle.id}`}
              onClick={() => starts.start("conversation", bundle)}
              disabled={starts.isStarting("conversation", bundle.id)}
              style={{ "--home-chat-mode-accent": HOME_CHAT_MODE_ACCENTS.conversation } as CSSProperties}
              className="mari-chrome-control mari-chrome-control--regular-label min-h-10 px-3 py-2 text-xs !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] hover:!border-[color-mix(in_srgb,var(--home-chat-mode-accent)_66%,var(--border))] hover:!shadow-[0_10px_24px_-16px_var(--home-chat-mode-accent)] focus-visible:!ring-[var(--home-chat-mode-accent)] active:!border-[var(--home-chat-mode-accent)] sm:text-sm"
              title={t("storyBundles.convoTitle", "Start a conversation from this story bundle")}
            >
              {starts.isStarting("conversation", bundle.id) ? (
                <Loader2 size="0.875rem" className="animate-spin" />
              ) : (
                <ChatModeIcon
                  mode="conversation"
                  size="0.875rem"
                  style={{ color: HOME_CHAT_MODE_ACCENTS.conversation }}
                />
              )}
              {t("storyBundles.modeConvo", "CONVO")}
            </button>
            <button
              data-testid={`story-bundle-gallery-play-${bundle.id}`}
              onClick={() => starts.start("roleplay", bundle)}
              disabled={starts.isStarting("roleplay", bundle.id)}
              style={{ "--home-chat-mode-accent": HOME_CHAT_MODE_ACCENTS.roleplay } as CSSProperties}
              className="mari-chrome-control mari-chrome-control--regular-label min-h-10 px-3 py-2 text-xs !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] hover:!border-[color-mix(in_srgb,var(--home-chat-mode-accent)_66%,var(--border))] hover:!shadow-[0_10px_24px_-16px_var(--home-chat-mode-accent)] focus-visible:!ring-[var(--home-chat-mode-accent)] active:!border-[var(--home-chat-mode-accent)] sm:text-sm"
              title={t("storyBundles.playTitle", "Start roleplay from this story bundle")}
            >
              {starts.isStarting("roleplay", bundle.id) ? (
                <Loader2 size="0.875rem" className="animate-spin" />
              ) : (
                <ChatModeIcon mode="roleplay" size="0.875rem" style={{ color: HOME_CHAT_MODE_ACCENTS.roleplay }} />
              )}
              {t("storyBundles.modeRp", "RP")}
            </button>
            <button
              type="button"
              onClick={() => starts.start("game", bundle)}
              disabled={starts.isStarting("game", bundle.id)}
              data-testid={`story-bundle-gallery-mode-game-${bundle.id}`}
              style={{ "--home-chat-mode-accent": HOME_CHAT_MODE_ACCENTS.game } as CSSProperties}
              className="mari-chrome-control mari-chrome-control--regular-label min-h-10 px-3 py-2 text-xs !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] hover:!border-[color-mix(in_srgb,var(--home-chat-mode-accent)_66%,var(--border))] hover:!shadow-[0_10px_24px_-16px_var(--home-chat-mode-accent)] focus-visible:!ring-[var(--home-chat-mode-accent)] active:!border-[var(--home-chat-mode-accent)] sm:text-sm"
              title={t("storyBundles.gmTitle", "Start a Game Mode session from this story bundle")}
            >
              {starts.isStarting("game", bundle.id) ? (
                <Loader2 size="0.875rem" className="animate-spin" />
              ) : (
                <ChatModeIcon mode="game" size="0.875rem" style={{ color: HOME_CHAT_MODE_ACCENTS.game }} />
              )}
              {t("storyBundles.modeGm", "GM")}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              data-testid={`story-bundle-gallery-edit-${bundle.id}`}
              onClick={() => onEdit(bundle.id)}
              className="mari-chrome-control mari-chrome-control--regular-label min-h-10 px-3 py-2 text-xs sm:text-sm"
            >
              <Pencil size="0.875rem" />
              {t("storyBundles.editBundle", "Edit Bundle")}
            </button>
            <button
              data-testid={`story-bundle-gallery-export-${bundle.id}`}
              onClick={() => void exportBundle(bundle.id, bundle.name)}
              disabled={exportingId === bundle.id}
              className="mari-chrome-control mari-chrome-control--regular-label min-h-10 px-3 py-2 text-xs sm:text-sm"
              title={t("storyBundles.export", "Export")}
            >
              {exportingId === bundle.id ? (
                <Loader2 size="0.875rem" className="animate-spin" />
              ) : (
                <Upload size="0.875rem" />
              )}
              {t("storyBundles.export", "Export")}
            </button>
            <button
              data-testid={`story-bundle-gallery-delete-${bundle.id}`}
              onClick={() => void remove(bundle.id, bundle.name)}
              className="mari-chrome-control mari-chrome-control--regular-label min-h-10 px-3 py-2 text-xs text-[var(--destructive)] sm:text-sm"
              title={t("storyBundles.delete", "Delete")}
            >
              <Trash2 size="0.875rem" />
              {t("storyBundles.delete", "Delete")}
            </button>
          </div>

          {sanitizedDescription ? (
            <div
              data-story-bundle-gallery-detail-description
              className="mari-prose prose-sm max-w-none rounded-[1.5rem] border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-4 py-3 text-sm leading-6 text-[var(--marinara-chat-chrome-panel-text)]"
              dangerouslySetInnerHTML={{ __html: sanitizedDescription }}
            />
          ) : (
            <p className="rounded-[1.5rem] border border-dashed border-[var(--marinara-chat-chrome-panel-border)] px-4 py-3 text-sm text-[var(--marinara-chat-chrome-panel-muted)]">
              {t("storyBundles.descriptionEmpty", "No description yet.")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
