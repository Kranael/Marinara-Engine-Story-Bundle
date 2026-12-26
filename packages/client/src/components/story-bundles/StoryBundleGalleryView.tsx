// ──────────────────────────────────────────────
// Story Bundle Gallery — full-page card gallery
// ──────────────────────────────────────────────
// The bundles as cover cards with the chosen one in full beside them. Home shows the same cards.
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from "react";
import { ArrowLeft, ArrowUpDown, BookMarked, Download, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useStoryBundles } from "../../hooks/use-story-bundles";
import { useStoryBundleStarts } from "../../hooks/use-story-bundle-starts";
import {
  browseStoryBundles,
  STORY_BUNDLE_RATING_FILTERS,
  type StoryBundleRatingFilter,
} from "../../lib/story-bundle-browse";
import { cn } from "../../lib/utils";
import { useUIStore, type ResourcePanelSort } from "../../stores/ui.store";
import { StoryBundleCard } from "./StoryBundleCard";
import { StoryBundleCreateModal } from "./StoryBundleCreateModal";
import { StoryBundleDetailCard } from "./StoryBundleDetailCard";
import { STORY_BUNDLE_CARD_GRID } from "./story-bundle-card-grid";

const galleryToolbarFieldClass = "mari-chrome-field h-10 w-full text-[0.75rem] md:h-9";
const galleryToolbarButtonClass =
  "mari-chrome-control mari-chrome-control--primary h-10 min-h-10 min-w-0 px-3 text-[0.75rem]";
const galleryNewBundleButtonClass =
  "mari-panel-gradient-button mari-panel-gradient--story-bundles h-10 min-h-10 min-w-0 px-3 text-[0.75rem]";

export function StoryBundleGalleryView() {
  const { t } = useTranslation();
  const closeGallery = useUIStore((s) => s.closeStoryBundleGallery);
  const openStoryBundleDetail = useUIStore((s) => s.openStoryBundleDetail);
  const openModal = useUIStore((s) => s.openModal);
  const selectedId = useUIStore((s) => s.storyBundleGallerySelectedId);
  const setSelectedId = useUIStore((s) => s.setStoryBundleGallerySelectedId);
  const sort = useUIStore((s) => s.storyBundleGallerySort);
  const setSort = useUIStore((s) => s.setStoryBundleGallerySort);

  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState<StoryBundleRatingFilter>("all");
  const [creating, setCreating] = useState(false);
  const { data: bundles, isLoading } = useStoryBundles();
  const starts = useStoryBundleStarts();
  const galleryRootScrollRef = useRef<HTMLDivElement | null>(null);
  const galleryListScrollRef = useRef<HTMLElement | null>(null);
  const pendingGalleryScrollTopRef = useRef(0);
  const galleryScrollFrameRef = useRef<number | null>(null);

  const visibleBundles = useMemo(
    () => browseStoryBundles(bundles ?? [], { search, rating: ratingFilter, sort }),
    [bundles, search, ratingFilter, sort],
  );
  const selectedBundle = visibleBundles.find((bundle) => bundle.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedId && visibleBundles.some((bundle) => bundle.id === selectedId)) return;
    setSelectedId(visibleBundles[0]?.id ?? null);
  }, [selectedId, setSelectedId, visibleBundles]);

  const getActiveGalleryScrollNode = useCallback(() => {
    const candidates = [galleryRootScrollRef.current, galleryListScrollRef.current];
    return (
      candidates.find((node) => {
        if (!node || node.scrollHeight <= node.clientHeight) return false;
        const overflowY = window.getComputedStyle(node).overflowY;
        return overflowY === "auto" || overflowY === "scroll";
      }) ??
      galleryRootScrollRef.current ??
      galleryListScrollRef.current
    );
  }, []);

  const saveGalleryScrollTop = useUIStore((s) => s.setStoryBundleGalleryScrollTop);

  const rememberGalleryScroll = useCallback(() => {
    const node = getActiveGalleryScrollNode();
    if (!node) return;
    pendingGalleryScrollTopRef.current = node.scrollTop;
    saveGalleryScrollTop(node.scrollTop);
  }, [getActiveGalleryScrollNode, saveGalleryScrollTop]);

  const handleGalleryScroll = useCallback(
    (event: UIEvent<HTMLElement>) => {
      if (event.currentTarget !== event.target) return;
      pendingGalleryScrollTopRef.current = event.currentTarget.scrollTop;
      if (galleryScrollFrameRef.current !== null) return;
      galleryScrollFrameRef.current = window.requestAnimationFrame(() => {
        galleryScrollFrameRef.current = null;
        saveGalleryScrollTop(pendingGalleryScrollTopRef.current);
      });
    },
    [saveGalleryScrollTop],
  );

  useLayoutEffect(() => {
    if (isLoading) return;
    const restoreScroll = () => {
      const scrollTop = useUIStore.getState().storyBundleGalleryScrollTop;
      for (const node of [galleryRootScrollRef.current, galleryListScrollRef.current]) {
        if (!node) continue;
        const maxScrollTop = Math.max(0, node.scrollHeight - node.clientHeight);
        node.scrollTop = Math.min(scrollTop, maxScrollTop);
      }
    };
    restoreScroll();
    const frame = window.requestAnimationFrame(restoreScroll);
    return () => window.cancelAnimationFrame(frame);
  }, [isLoading, visibleBundles.length]);

  useLayoutEffect(
    () => () => {
      if (galleryScrollFrameRef.current !== null) window.cancelAnimationFrame(galleryScrollFrameRef.current);
    },
    [],
  );

  const openEditorFromGallery = (id: string) => {
    rememberGalleryScroll();
    setSelectedId(id);
    openStoryBundleDetail(id);
  };

  const handleSortChange = (value: string) => {
    setSort(value as ResourcePanelSort);
  };

  const handleCreate = useCallback(() => setCreating(true), []);

  return (
    <div
      ref={galleryRootScrollRef}
      data-component="StoryBundleGalleryView"
      data-testid="story-bundle-gallery"
      onScroll={handleGalleryScroll}
      className="mari-chrome-token-scope flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden bg-[radial-gradient(circle_at_top_left,_color-mix(in_srgb,var(--marinara-chat-chrome-accent)_14%,transparent),_transparent_30%),radial-gradient(circle_at_top_right,_color-mix(in_srgb,var(--marinara-chat-chrome-text)_10%,transparent),_transparent_26%),var(--background)] text-[var(--marinara-chat-chrome-panel-text)] lg:overflow-hidden"
    >
      <div className="sticky top-0 z-10 border-b border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--card)]/85 backdrop-blur-xl">
        <div className="flex flex-col gap-2 px-3 py-2 md:px-6 md:py-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <button
              data-testid="story-bundle-gallery-close-button"
              onClick={closeGallery}
              className="mari-chrome-control h-9 w-9 rounded-2xl p-0 md:h-10 md:w-10"
              title={t("storyBundles.close", "Close")}
            >
              <ArrowLeft size="0.95rem" />
            </button>
            <div className="min-w-0">
              <p className="text-[0.625rem] font-semibold uppercase tracking-[0.28em] text-[var(--marinara-chat-chrome-panel-muted)]">
                {t("storyBundles.galleryTitle", "Story Bundle Gallery")}
              </p>
              <h1 className="truncate text-base font-semibold text-[var(--marinara-chat-chrome-panel-title)] md:text-2xl">
                {t("storyBundles.galleryHeading", "Browse your story bundles")}
              </h1>
              <p className="text-xs text-[var(--marinara-chat-chrome-panel-muted)] md:text-sm">
                {visibleBundles.length} {t("ui.characters.characterlibraryview.outOf", "out of")}{" "}
                {t("storyBundles.count", { count: (bundles ?? []).length, defaultValue: "{{count}} bundles" })}
              </p>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-1.5 sm:ml-auto sm:w-72 lg:w-80">
            <button
              data-testid="story-bundle-gallery-create-button"
              onClick={handleCreate}
              disabled={creating}
              className={galleryNewBundleButtonClass}
              title={t("storyBundles.newBundle", "New Bundle")}
              aria-label={t("storyBundles.newBundle", "New Bundle")}
            >
              <Plus size="0.75rem" />
            </button>
            <button
              data-testid="story-bundle-gallery-import-button"
              onClick={() => openModal("import-story-bundle")}
              className={galleryToolbarButtonClass}
              title={t("storyBundles.import", "Import")}
              aria-label={t("storyBundles.import", "Import")}
            >
              <Download size="0.75rem" />
            </button>

            <div className="relative min-w-0">
              <Search
                size="0.75rem"
                className="mari-chrome-field-icon pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
              />
              <input
                data-testid="story-bundle-gallery-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("storyBundles.gallerySearchPlaceholder", "Search story bundles…")}
                className={cn(galleryToolbarFieldClass, "pl-7 pr-2.5")}
              />
            </div>

            <div className="relative min-w-0">
              <select
                data-testid="story-bundle-gallery-sort"
                value={sort}
                onChange={(event) => handleSortChange(event.target.value)}
                className={cn(
                  galleryToolbarFieldClass,
                  "mari-chrome-sort-field mari-accent-animated appearance-none pl-2.5 pr-7",
                )}
              >
                <option value="name-asc">{t("ui.characters.characterlibraryview.nameAZ", "Name A-Z")}</option>
                <option value="name-desc">{t("ui.characters.characterlibraryview.nameZA", "Name Z-A")}</option>
                <option value="newest">{t("ui.characters.characterlibraryview.newest", "Newest")}</option>
                <option value="oldest">{t("ui.characters.characterlibraryview.oldest", "Oldest")}</option>
              </select>
              <ArrowUpDown
                size="0.6875rem"
                className="mari-chrome-field-icon mari-chrome-sort-icon mari-accent-animated pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 px-3 pt-3 md:px-6" role="group" aria-label={t("contentRating.label")}>
        {STORY_BUNDLE_RATING_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            data-testid={`story-bundle-gallery-rating-filter-${value}`}
            aria-pressed={ratingFilter === value}
            onClick={() => setRatingFilter(value)}
            className={cn(
              "mari-chrome-control mari-chrome-control--compact px-3 py-1 text-xs",
              ratingFilter === value && "mari-chrome-control--selected",
            )}
          >
            {t(value === "all" ? "contentRating.filter.all" : `contentRating.badge.${value}`)}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_28.8rem] lg:gap-0 xl:grid-cols-[minmax(0,1.1fr)_33.6rem]">
        <section
          ref={galleryListScrollRef}
          onScroll={handleGalleryScroll}
          className="min-h-0 overflow-visible px-4 py-4 md:px-6 lg:overflow-y-auto"
        >
          {isLoading && (
            <div className={STORY_BUNDLE_CARD_GRID}>
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <div key={item} className="shimmer aspect-[2/3] rounded-2xl" />
              ))}
            </div>
          )}

          {!isLoading && visibleBundles.length === 0 && (
            <div className="flex min-h-[18rem] flex-col items-center justify-center gap-3 rounded-[2rem] border border-dashed border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--card)]/50 p-6 text-center">
              <div className="mari-panel-gradient-surface mari-panel-gradient--story-bundles flex h-14 w-14 items-center justify-center rounded-3xl text-white">
                <BookMarked size="1.5rem" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-[var(--marinara-chat-chrome-panel-title)]">
                  {(bundles ?? []).length === 0
                    ? t("storyBundles.empty", "No story bundles yet. Create your first one to get started.")
                    : t("storyBundles.galleryNoMatchHint", "Try a different search or adjust the sorting.")}
                </h2>
              </div>
            </div>
          )}

          {!isLoading && visibleBundles.length > 0 && (
            <div className={STORY_BUNDLE_CARD_GRID}>
              {visibleBundles.map((bundle) => (
                <Fragment key={bundle.id}>
                  <StoryBundleCard
                    bundle={bundle}
                    selected={selectedId === bundle.id}
                    starts={starts}
                    onOpen={setSelectedId}
                  />
                  {selectedId === bundle.id && (
                    <div data-testid="story-bundle-gallery-detail-mobile" className="col-span-full lg:hidden">
                      <StoryBundleDetailCard bundle={bundle} starts={starts} onEdit={openEditorFromGallery} />
                    </div>
                  )}
                </Fragment>
              ))}
            </div>
          )}
        </section>

        <aside className="hidden min-h-0 overflow-visible border-t border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--card)]/65 backdrop-blur-xl lg:block lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="space-y-4 p-4 md:p-6">
            {selectedBundle ? (
              <StoryBundleDetailCard bundle={selectedBundle} starts={starts} onEdit={openEditorFromGallery} />
            ) : (
              <div className="flex min-h-[18rem] flex-col items-center justify-center gap-3 rounded-[2rem] border border-dashed border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--background)]/65 p-6 text-center">
                <div className="mari-panel-gradient-surface mari-panel-gradient--story-bundles flex h-14 w-14 items-center justify-center rounded-3xl text-white">
                  <BookMarked size="1.5rem" />
                </div>
                <p className="text-sm text-[var(--marinara-chat-chrome-panel-muted)]">
                  {t(
                    "storyBundles.gallerySelectHint",
                    "Pick a bundle from the grid to see its artwork, title, and description.",
                  )}
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {starts.dialogs}
      <StoryBundleCreateModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
