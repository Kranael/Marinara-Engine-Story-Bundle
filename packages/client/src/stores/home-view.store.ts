import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { StoryBundleSort } from "../lib/story-bundle-browse";
import { readStoredText, removeStoredValue, writeStoredText } from "../lib/stored-settings";

/** What Home shows: the user's bundles, or the Engine's own page of widgets. */
export type HomeView = "worlds" | "widgets";

interface HomeViewState {
  view: HomeView;
  sort: StoryBundleSort;
  setView: (view: HomeView) => void;
  setSort: (sort: StoryBundleSort) => void;
}

/** Kept apart from ui.store, which upstream changes with every release. This device only. */
export const useHomeViewStore = create<HomeViewState>()(
  persist(
    (set) => ({
      view: "worlds",
      sort: "played",
      setView: (view) => set({ view }),
      setSort: (sort) => set({ sort }),
    }),
    {
      name: "marinara:home:view",
      version: 1,
      storage: createJSONStorage(() => ({
        getItem: readStoredText,
        setItem: writeStoredText,
        removeItem: removeStoredValue,
      })),
    },
  ),
);
