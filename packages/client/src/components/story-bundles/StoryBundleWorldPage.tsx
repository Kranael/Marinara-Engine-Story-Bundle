// One world on a page of its own, inside Home: large art, the ways to play, its scenes, its cast and the chats so far.
import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, BookMarked, BookOpen, Loader2, Pencil, Play, Trash2, Upload, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { normalizeAvatarCrop, type ChatMode, type StoryBundle } from "@marinara-engine/shared";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { useCharacterSummaries } from "../../hooks/use-characters";
import { useChats, usePrefetchChatMessages } from "../../hooks/use-chats";
import { useStoryBundleActions } from "../../hooks/use-story-bundle-actions";
import type { StoryBundleStarts } from "../../hooks/use-story-bundle-starts";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { formatCardLibraryMeta } from "../../lib/card-library-search";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import { formatRelativeContact } from "../../lib/relative-time";
import { storyBundleChats } from "../../lib/story-bundle-browse";
import { sanitizeStoryBundleDescription } from "../../lib/story-bundle-html";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { useChatStore } from "../../stores/chat.store";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { ContentRatingBadge } from "./ContentRatingBadge";

const CHATS_SHOWN = 6;
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";
const ON_ART =
  "flex size-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60";
const MAIN_ACTION = "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90";
const SIDE_ACTION = "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--accent)]";

const START_MODES: ReadonlyArray<{ mode: ChatMode; testId: string; titleKey: string }> = [
  { mode: "roleplay", testId: "story-bundle-gallery-play", titleKey: "storyBundles.playTitle" },
  { mode: "conversation", testId: "story-bundle-gallery-mode-conversation", titleKey: "storyBundles.convoTitle" },
  { mode: "game", testId: "story-bundle-gallery-mode-game", titleKey: "storyBundles.gmTitle" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-base font-semibold text-[var(--foreground)]">{title}</h2>
      {children}
    </section>
  );
}

export function StoryBundleWorldPage({
  bundle,
  starts,
  onBack,
  onEdit,
}: {
  bundle: StoryBundle;
  starts: StoryBundleStarts;
  onBack: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { exportBundle, remove, exportingId } = useStoryBundleActions();
  const { data: characters } = useCharacterSummaries(bundle.characterIds);
  const { data: allChats } = useChats();
  const setActiveChatId = useChatStore((state) => state.setActiveChatId);
  const prefetchChatMessages = usePrefetchChatMessages();
  const chats = useMemo(() => storyBundleChats(allChats, bundle.id), [allChats, bundle.id]);
  const cast = bundle.characterIds.flatMap((id) => characters?.find((character) => character.id === id) ?? []);
  const description = useMemo(
    () => (bundle.description ? sanitizeStoryBundleDescription(bundle.description) : ""),
    [bundle.description],
  );
  const meta = formatCardLibraryMeta(bundle.creator, bundle.version);
  const latest = chats[0];
  const pageRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // In braces: newer browsers return a promise here, which React would take for a cleanup.
    void pageRef.current?.scrollIntoView({ block: "start" });
  }, []);
  useBackDismiss(true, onBack);

  return (
    <div ref={pageRef} data-testid="home-world-page" className="pb-10">
      <header className="relative isolate flex min-h-[17rem] flex-col justify-between overflow-hidden sm:min-h-[24rem]">
        <div
          aria-hidden
          data-story-bundle-cover
          className={cn(
            "absolute inset-0 -z-10",
            !bundle.imagePath && "mari-panel-gradient-surface mari-panel-gradient--story-bundles",
          )}
        >
          {bundle.imagePath ? (
            <img src={bundle.imagePath} alt="" className="h-full w-full object-cover" />
          ) : (
            <BookMarked size="4rem" className="absolute left-1/2 top-1/3 -translate-x-1/2 text-white/60" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25" />
        </div>
        <div className="flex items-center justify-between gap-2 p-3 sm:p-5">
          <button
            type="button"
            data-testid="home-world-back"
            onClick={onBack}
            aria-label={t("storyBundles.world.back")}
            title={t("storyBundles.world.back")}
            className={ON_ART}
          >
            <ArrowLeft size="1.125rem" aria-hidden />
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              data-testid={`story-bundle-gallery-edit-${bundle.id}`}
              onClick={onEdit}
              aria-label={t("storyBundles.editBundle")}
              title={t("storyBundles.editBundle")}
              className={ON_ART}
            >
              <Pencil size="1rem" aria-hidden />
            </button>
            <button
              type="button"
              data-testid={`story-bundle-gallery-export-${bundle.id}`}
              onClick={() => void exportBundle(bundle.id, bundle.name)}
              disabled={exportingId === bundle.id}
              aria-label={t("storyBundles.export")}
              title={t("storyBundles.export")}
              className={ON_ART}
            >
              {exportingId === bundle.id ? (
                <Loader2 size="1rem" className="animate-spin" aria-hidden />
              ) : (
                <Upload size="1rem" aria-hidden />
              )}
            </button>
            <button
              type="button"
              data-testid={`story-bundle-gallery-delete-${bundle.id}`}
              onClick={() => void remove(bundle.id, bundle.name)}
              aria-label={t("storyBundles.delete")}
              title={t("storyBundles.delete")}
              className={ON_ART}
            >
              <Trash2 size="1rem" aria-hidden />
            </button>
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-5 text-white sm:px-6">
          <ContentRatingBadge
            rating={bundle.rating}
            testId="home-world-rating"
            className="mb-2 w-fit px-2 py-1 text-[0.6875rem]"
          />
          <h1 className="break-words text-3xl font-bold leading-tight sm:text-4xl">{bundle.name}</h1>
          {bundle.comment && <p className="mt-1.5 max-w-2xl text-sm text-white/80">{bundle.comment}</p>}
          {meta && <p className="mt-1.5 text-xs text-white/60">{meta}</p>}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-5 sm:px-6">
        <div className="flex flex-wrap gap-2">
          {latest && (
            <button
              type="button"
              data-testid="home-world-continue"
              onClick={() => setActiveChatId(latest.id)}
              onPointerDown={() => prefetchChatMessages(latest.id)}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-xl border px-5 text-sm font-semibold transition-colors max-sm:w-full",
                MAIN_ACTION,
                FOCUS,
              )}
            >
              <Play size="1rem" aria-hidden />
              {t("storyBundles.home.continue")}
            </button>
          )}
          {START_MODES.map(({ mode, testId, titleKey }) => {
            const main = !latest && mode === "roleplay";
            return (
              <button
                key={mode}
                type="button"
                data-testid={`${testId}-${bundle.id}`}
                onClick={() => starts.start(mode, bundle)}
                disabled={starts.isStarting(mode, bundle.id)}
                title={t(titleKey)}
                style={{ "--mode-accent": HOME_CHAT_MODE_ACCENTS[mode] } as CSSProperties}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors disabled:opacity-60 max-sm:flex-1 max-sm:px-2",
                  main ? MAIN_ACTION : SIDE_ACTION,
                  FOCUS,
                )}
              >
                {starts.isStarting(mode, bundle.id) ? (
                  <Loader2 size="1rem" className="animate-spin" aria-hidden />
                ) : (
                  <ChatModeIcon mode={mode} size="1rem" className={main ? undefined : "text-[var(--mode-accent)]"} />
                )}
                {t(`home.recentChats.mode.${mode}`)}
              </button>
            );
          })}
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-8">
            <div className="flex flex-col gap-3">
              {description ? (
                <div
                  className="mari-prose prose-sm max-w-none text-[0.9375rem] leading-7 text-[var(--foreground)]"
                  dangerouslySetInnerHTML={{ __html: description }}
                />
              ) : (
                <p className="text-sm text-[var(--muted-foreground)]">{t("storyBundles.descriptionEmpty")}</p>
              )}
              {bundle.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {bundle.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[var(--secondary)] px-2.5 py-1 text-[0.6875rem] text-[var(--muted-foreground)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {bundle.scenarios.length > 0 && (
              <Section title={t("storyBundles.world.scenes")}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {bundle.scenarios.map((scenario) => (
                    <button
                      key={scenario.id}
                      type="button"
                      data-testid={`home-world-scene-${scenario.id}`}
                      onClick={() => starts.start("roleplay", bundle, scenario.id)}
                      disabled={starts.isStarting("roleplay", bundle.id)}
                      title={t("storyBundles.world.startScene", { name: scenario.title })}
                      className={cn(
                        "group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] text-left transition-colors hover:border-[var(--muted-foreground)] disabled:opacity-60",
                        FOCUS,
                      )}
                    >
                      {scenario.imagePath && (
                        <img
                          src={scenario.imagePath}
                          alt=""
                          loading="lazy"
                          className="aspect-[16/10] w-full object-cover"
                        />
                      )}
                      <span className="flex min-h-12 items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-[var(--foreground)]">
                        {!scenario.imagePath && (
                          <BookOpen size="1rem" aria-hidden className="shrink-0 text-[var(--muted-foreground)]" />
                        )}
                        <span className="line-clamp-2">{scenario.title}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </Section>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-8">
            {cast.length > 0 && (
              <Section title={t("storyBundles.world.cast")}>
                <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-3" data-testid="home-world-cast">
                  {cast.map((character) => (
                    <li key={character.id} className="min-w-0 text-center">
                      <span className="mx-auto flex aspect-square w-full max-w-20 items-center justify-center overflow-hidden rounded-full bg-[var(--secondary)] text-[var(--muted-foreground)]">
                        {character.avatarUrl ? (
                          <img
                            src={avatarPreviewSrc(character.avatarUrl)}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                            style={getAvatarCropStyle(normalizeAvatarCrop(character.avatarCrop))}
                          />
                        ) : (
                          <UserRound size="1.5rem" aria-hidden />
                        )}
                      </span>
                      <span className="mt-1.5 line-clamp-2 break-words text-xs text-[var(--foreground)]">
                        {character.name}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {chats.length > 0 && (
              <Section title={t("storyBundles.world.chats")}>
                <ul className="flex flex-col gap-1">
                  {chats.slice(0, CHATS_SHOWN).map((chat) => (
                    <li key={chat.id}>
                      <button
                        type="button"
                        data-testid={`home-world-chat-${chat.id}`}
                        onClick={() => setActiveChatId(chat.id)}
                        onPointerDown={() => prefetchChatMessages(chat.id)}
                        className={cn(
                          "-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-[var(--accent)]",
                          FOCUS,
                        )}
                      >
                        <ChatModeIcon
                          mode={chat.mode}
                          size="1rem"
                          className="shrink-0"
                          style={{ color: HOME_CHAT_MODE_ACCENTS[chat.mode] }}
                        />
                        <span className="min-w-0 flex-1 truncate text-sm text-[var(--foreground)]">{chat.name}</span>
                        <span className="shrink-0 text-xs text-[var(--muted-foreground)]">
                          {formatRelativeContact(chat.lastMessageAt ?? chat.updatedAt)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
