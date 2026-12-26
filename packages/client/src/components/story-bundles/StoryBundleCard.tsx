import type { CSSProperties } from "react";
import { BookMarked, Loader2, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ChatMode, StoryBundle } from "@marinara-engine/shared";
import type { StoryBundleStarts } from "../../hooks/use-story-bundle-starts";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import { formatRelativeContact } from "../../lib/relative-time";
import { storyBundlePlainDescription } from "../../lib/story-bundle-browse";
import { cn, fitAvatarCropToAspect, getAvatarCropStyle } from "../../lib/utils";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { ContentRatingBadge } from "./ContentRatingBadge";

const CARD_ASPECT = 2 / 3;

const START_MODES: ReadonlyArray<{ mode: ChatMode; testId: string; titleKey: string }> = [
  { mode: "conversation", testId: "story-bundle-gallery-card-mode-conversation", titleKey: "storyBundles.convoTitle" },
  { mode: "roleplay", testId: "story-bundle-gallery-card-play", titleKey: "storyBundles.playTitle" },
  { mode: "game", testId: "story-bundle-gallery-card-mode-game", titleKey: "storyBundles.gmTitle" },
];

/** A bundle as a book cover: the artwork fills a 2:3 card, title and starts sit on its dark lower edge. */
export function StoryBundleCard({
  bundle,
  selected = false,
  lastPlayedAt,
  starts,
  onOpen,
}: {
  bundle: StoryBundle;
  selected?: boolean;
  lastPlayedAt?: string;
  starts: StoryBundleStarts;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const summary = bundle.comment?.trim() || storyBundlePlainDescription(bundle.description);
  const played = lastPlayedAt ? formatRelativeContact(lastPlayedAt) : null;
  return (
    <article
      data-story-bundle-gallery-card={bundle.id}
      className={cn(
        "group relative isolate aspect-[2/3] min-w-0 overflow-hidden rounded-2xl border bg-neutral-900 text-left text-white shadow-[0_20px_50px_-32px_rgba(15,23,42,0.75)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-white/45 hover:shadow-[0_26px_60px_-28px_rgba(0,0,0,0.85)] motion-reduce:transform-none",
        selected ? "border-white/60 ring-2 ring-[var(--marinara-chat-chrome-focus-ring)]" : "border-white/10",
      )}
    >
      <div
        data-story-bundle-gallery-card-artwork
        className={cn(
          "absolute inset-0 overflow-hidden",
          !bundle.imagePath && "mari-panel-gradient-surface mari-panel-gradient--story-bundles",
        )}
      >
        {bundle.imagePath ? (
          <img
            src={bundle.imagePath}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
            style={getAvatarCropStyle(fitAvatarCropToAspect(bundle.avatarCrop, CARD_ASPECT))}
          />
        ) : (
          <BookMarked size="3rem" aria-hidden className="absolute left-1/2 top-1/3 -translate-x-1/2 opacity-70" />
        )}
      </div>
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/95 via-black/70 to-transparent"
      />
      <button
        type="button"
        onClick={() => onOpen(bundle.id)}
        aria-label={t("storyBundles.home.openWorld", { name: bundle.name })}
        className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
      />
      <ContentRatingBadge
        rating={bundle.rating}
        testId={`story-bundle-gallery-rating-${bundle.id}`}
        className="pointer-events-none absolute right-2.5 top-2.5 px-2 py-1 text-[0.625rem]"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1 p-3">
        <div
          data-story-bundle-gallery-card-title
          className="line-clamp-2 break-words text-sm font-bold leading-tight sm:text-base"
        >
          {bundle.name}
        </div>
        {summary && <p className="line-clamp-2 break-words text-xs leading-snug text-white/75">{summary}</p>}
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 text-[0.6875rem] text-white/70">
            {played && (
              <>
                <Play size="0.6875rem" aria-hidden className="shrink-0" />
                <span className="sr-only">{t("storyBundles.home.lastPlayed")}</span>
                <span className="truncate" data-testid={`story-bundle-card-played-${bundle.id}`}>
                  {played}
                </span>
              </>
            )}
          </span>
          <span className="pointer-events-auto flex shrink-0 gap-1">
            {START_MODES.map(({ mode, testId, titleKey }) => (
              <button
                key={mode}
                type="button"
                data-testid={`${testId}-${bundle.id}`}
                onClick={() => starts.start(mode, bundle)}
                disabled={starts.isStarting(mode, bundle.id)}
                title={t(titleKey)}
                aria-label={t(titleKey)}
                style={{ "--home-chat-mode-accent": HOME_CHAT_MODE_ACCENTS[mode] } as CSSProperties}
                className="flex size-8 items-center justify-center rounded-lg border border-white/15 bg-black/55 text-[var(--home-chat-mode-accent)] transition-colors hover:border-[var(--home-chat-mode-accent)] hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
              >
                {starts.isStarting(mode, bundle.id) ? (
                  <Loader2 size="0.875rem" className="animate-spin" />
                ) : (
                  <ChatModeIcon mode={mode} size="0.875rem" />
                )}
              </button>
            ))}
          </span>
        </div>
      </div>
    </article>
  );
}
