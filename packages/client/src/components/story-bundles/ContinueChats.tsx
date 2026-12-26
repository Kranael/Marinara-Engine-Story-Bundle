import { useMemo, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { normalizeAvatarCrop, readChatRatingPolicy, type StoryBundle } from "@marinara-engine/shared";
import { useCharacterSummaries } from "../../hooks/use-characters";
import { useChats, usePrefetchChatMessages } from "../../hooks/use-chats";
import { useHomeFeed } from "../../hooks/use-home-feed";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import { formatRelativeContact } from "../../lib/relative-time";
import { getAvatarCropStyle } from "../../lib/utils";
import { useChatStore } from "../../stores/chat.store";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { ContentRatingIcon } from "./ContentRatingBadge";

/** The latest chats in one slim row. Nothing at all while there are none. */
export function ContinueChats({ bundles }: { bundles: readonly StoryBundle[] }) {
  const { t } = useTranslation();
  const feed = useHomeFeed();
  const { data: chats } = useChats();
  const setActiveChatId = useChatStore((state) => state.setActiveChatId);
  const prefetchChatMessages = usePrefetchChatMessages();
  const recent = useMemo(() => feed.data?.recentChats ?? [], [feed.data?.recentChats]);
  const characterIds = useMemo(
    () => [...new Set(recent.flatMap(({ chat }) => chat.characterIds.slice(0, 1)))],
    [recent],
  );
  const { data: characters } = useCharacterSummaries(characterIds);
  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="home-continue-title" data-testid="home-continue">
      <h2 id="home-continue-title" className="mb-2 text-sm font-bold text-[var(--foreground)]">
        {t("storyBundles.home.continue")}
      </h2>
      <div className="flex snap-x gap-2.5 overflow-x-auto pb-1.5">
        {recent.map(({ chat, latestMessage }) => {
          const listed = chats?.find((entry) => entry.id === chat.id);
          const metadata = listed?.metadata as Record<string, unknown> | undefined;
          const bundle = bundles.find((entry) => entry.id === metadata?.storyBundleId);
          const character = characters?.find((entry) => entry.id === chat.characterIds[0]);
          const rating = readChatRatingPolicy(metadata)?.rating;
          const picture = bundle?.imagePath
            ? { src: bundle.imagePath, crop: bundle.avatarCrop }
            : character?.avatarUrl
              ? { src: avatarPreviewSrc(character.avatarUrl), crop: normalizeAvatarCrop(character.avatarCrop) }
              : null;
          const when = latestMessage ? formatRelativeContact(latestMessage.createdAt) : null;
          return (
            <button
              key={chat.id}
              type="button"
              data-testid={`home-continue-${chat.id}`}
              onClick={() => setActiveChatId(chat.id)}
              onPointerDown={() => prefetchChatMessages(chat.id)}
              style={{ "--chat-accent": HOME_CHAT_MODE_ACCENTS[chat.mode] } as CSSProperties}
              className="flex w-64 max-w-[80vw] shrink-0 snap-start items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)]/85 p-2 text-left transition-colors hover:border-[var(--chat-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[color-mix(in_srgb,var(--chat-accent)_18%,var(--card))] text-[var(--chat-accent)]">
                {picture ? (
                  <img
                    src={picture.src}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                    style={getAvatarCropStyle(picture.crop)}
                  />
                ) : (
                  <ChatModeIcon mode={chat.mode} size="1.25rem" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                  <span className="truncate">{chat.name}</span>
                  {rating && (
                    <span className={rating === "nsfw" ? "text-red-500" : "text-emerald-500"}>
                      <ContentRatingIcon rating={rating} />
                      <span className="sr-only">{t(`contentRating.badge.${rating}`)}</span>
                    </span>
                  )}
                </span>
                <span className="mt-0.5 line-clamp-1 text-[0.6875rem] text-[var(--muted-foreground)]">
                  {latestMessage?.content || t("home.recentChats.noPreview")}
                </span>
                <span className="mt-0.5 flex items-center gap-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  <ChatModeIcon mode={chat.mode} size="0.625rem" className="text-[var(--chat-accent)]" />
                  {[t(`home.recentChats.mode.${chat.mode}`), when].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
