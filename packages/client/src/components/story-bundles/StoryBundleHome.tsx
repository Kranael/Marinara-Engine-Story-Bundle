// Home as the user's shelf of worlds: carry on where they stopped, or open a bundle. HomeBrowserHub shows it in place
// of the Engine's widget page; everything it needs lives here, so upstream can change that page freely.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Plug, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useChats } from "../../hooks/use-chats";
import { useRecentChats } from "../../hooks/use-recent-chats";
import { useStoryBundles } from "../../hooks/use-story-bundles";
import { useStoryBundleStarts } from "../../hooks/use-story-bundle-starts";
import {
  browseStoryBundles,
  storyBundleLastPlayed,
  STORY_BUNDLE_RATING_FILTERS,
  type StoryBundleRatingFilter,
  type StoryBundleSort,
} from "../../lib/story-bundle-browse";
import { cn } from "../../lib/utils";
import { useHomeViewStore } from "../../stores/home-view.store";
import { useShipStyle } from "../../stores/ship-daytime.store";
import { useUIStore } from "../../stores/ui.store";
import { ContentRatingIcon } from "./ContentRatingBadge";
import { ContinueChats } from "./ContinueChats";
import { HomeViewSwitch } from "./HomeViewSwitch";
import { StoryBundleCard } from "./StoryBundleCard";
import { StoryBundleCreateModal } from "./StoryBundleCreateModal";
import { StoryBundleWorldPage } from "./StoryBundleWorldPage";
import { DaytimeSwitch } from "./ship/DaytimeSwitch";
import { DeckStage } from "./ship/DeckStage";
import { STORY_BUNDLE_CARD_GRID } from "./story-bundle-card-grid";

const SORTS: ReadonlyArray<[StoryBundleSort, string]> = [
  ["played", "storyBundles.home.lastPlayed"],
  ["newest", "ui.characters.characterlibraryview.newest"],
  ["oldest", "ui.characters.characterlibraryview.oldest"],
  ["name-asc", "ui.characters.characterlibraryview.nameAZ"],
  ["name-desc", "ui.characters.characterlibraryview.nameZA"],
];

export function StoryBundleHome({
  onConnectModel,
}: {
  /** Set while there is no chat model yet: nothing can be played before one is connected. */
  onConnectModel: (() => void) | null;
}) {
  const { t } = useTranslation();
  const openModal = useUIStore((state) => state.openModal);
  const openStoryBundleDetail = useUIStore((state) => state.openStoryBundleDetail);
  const sort = useHomeViewStore((state) => state.sort);
  const setSort = useHomeViewStore((state) => state.setSort);
  const { data: bundles, isLoading } = useStoryBundles();
  const { data: chats } = useChats();
  const recent = useRecentChats(bundles ?? []);
  const ship = useShipStyle();
  const starts = useStoryBundleStarts();
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState<StoryBundleRatingFilter>("all");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  /** The world whose page was just closed, so the shelf comes back at its card. */
  const returnTo = useRef<string | null>(null);
  const lastPlayed = useMemo(() => storyBundleLastPlayed(chats), [chats]);
  const visible = useMemo(
    () => browseStoryBundles(bundles ?? [], { search, rating, sort, lastPlayed }),
    [bundles, search, rating, sort, lastPlayed],
  );
  const opened = bundles?.find((bundle) => bundle.id === openId) ?? null;
  const backToShelf = useCallback(() => {
    returnTo.current = openId;
    setOpenId(null);
  }, [openId]);
  useEffect(() => {
    if (openId || !returnTo.current) return;
    const card = document.querySelector(`[data-story-bundle-card="${CSS.escape(returnTo.current)}"]`);
    returnTo.current = null;
    card?.scrollIntoView({ block: "center" });
    card?.querySelector("button")?.focus({ preventScroll: true });
  }, [openId]);

  if (opened) {
    return (
      <div data-component="StoryBundleHome" className="min-h-full bg-[var(--background)]">
        <StoryBundleWorldPage
          bundle={opened}
          starts={starts}
          onBack={backToShelf}
          onEdit={() => openStoryBundleDetail(opened.id)}
        />
        {starts.dialogs}
      </div>
    );
  }

  return (
    <div
      data-component="StoryBundleHome"
      className="min-h-full bg-[radial-gradient(circle_at_12%_0%,color-mix(in_srgb,var(--primary)_12%,transparent),transparent_32%),var(--background)]"
    >
      {ship && (
        <DeckStage
          worlds={bundles?.length ?? 0}
          last={recent.items[0]}
          loading={isLoading || recent.isLoading}
          onConnectModel={onConnectModel}
          onCreate={() => setCreating(true)}
        />
      )}
      <div className="mx-auto flex w-full max-w-[110rem] flex-col gap-5 p-3 sm:p-5">
        <header data-tour="home-hub" className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-black tracking-tight text-[var(--foreground)] sm:text-2xl">
            {t("storyBundles.home.title")}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {ship && <DaytimeSwitch />}
            <HomeViewSwitch />
          </div>
        </header>

        {/* On an empty deck the poster already asks for it. */}
        {onConnectModel && !(ship && recent.items.length === 0) && (
          <button
            type="button"
            onClick={onConnectModel}
            className="mari-chrome-control flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-4 py-2 text-xs font-semibold"
          >
            <Plug size="0.875rem" aria-hidden />
            {t("home.connectModel.cta")}
          </button>
        )}

        <ContinueChats chats={ship ? recent.items.slice(1) : recent.items} />

        <section aria-label={t("storyBundles.home.title")} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[12rem] flex-1">
              <span className="sr-only">{t("storyBundles.home.searchPlaceholder")}</span>
              <Search
                size="0.875rem"
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <input
                data-testid="home-worlds-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("storyBundles.home.searchPlaceholder")}
                className="mari-chrome-field h-10 w-full pl-9 pr-3 text-xs"
              />
            </label>
            <div className="flex gap-1 max-sm:flex-1" role="group" aria-label={t("contentRating.label")}>
              {STORY_BUNDLE_RATING_FILTERS.filter(
                (value) => value !== "unrated" || bundles?.some((bundle) => !bundle.rating),
              ).map((value) => (
                <button
                  key={value}
                  type="button"
                  data-testid={`home-worlds-rating-${value}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                  className={cn(
                    "mari-chrome-control h-10 gap-1.5 px-3 text-xs",
                    rating === value && "mari-chrome-control--selected",
                  )}
                >
                  {(value === "sfw" || value === "nsfw") && <ContentRatingIcon rating={value} />}
                  {t(value === "all" ? "contentRating.filter.all" : `contentRating.badge.${value}`)}
                </button>
              ))}
            </div>
            <select
              data-testid="home-worlds-sort"
              aria-label={t("storyBundles.home.sortLabel")}
              value={sort}
              onChange={(event) => setSort(event.target.value as StoryBundleSort)}
              className="mari-chrome-field h-10 px-3 text-xs"
            >
              {SORTS.map(([value, labelKey]) => (
                <option key={value} value={value}>
                  {t(labelKey)}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="home-worlds-import"
              onClick={() => openModal("import-story-bundle")}
              title={t("storyBundles.import")}
              className="mari-chrome-control h-10 gap-1.5 px-3 text-xs"
            >
              <Download size="0.875rem" aria-hidden />
              <span className="max-sm:sr-only">{t("storyBundles.import")}</span>
            </button>
          </div>

          {isLoading ? (
            <div className={STORY_BUNDLE_CARD_GRID}>
              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="shimmer aspect-[2/3] rounded-2xl" />
              ))}
            </div>
          ) : (
            <>
              {visible.length === 0 && (bundles?.length ?? 0) > 0 && (
                <p role="status" className="py-4 text-center text-sm text-[var(--muted-foreground)]">
                  {t("storyBundles.home.noMatch")}
                </p>
              )}
              <div className={STORY_BUNDLE_CARD_GRID}>
                {visible.map((bundle) => (
                  <StoryBundleCard
                    key={bundle.id}
                    bundle={bundle}
                    lastPlayedAt={lastPlayed.get(bundle.id)}
                    starts={starts}
                    onOpen={setOpenId}
                  />
                ))}
                <button
                  type="button"
                  data-testid="home-worlds-create"
                  onClick={() => setCreating(true)}
                  className="flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)]/60 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <Plus size="1.75rem" aria-hidden />
                  {t("storyBundles.home.newWorld")}
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {starts.dialogs}
      <StoryBundleCreateModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
