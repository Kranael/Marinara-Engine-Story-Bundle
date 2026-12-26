// The one gate in front of every Story Bundle start (Roleplay, Conversation, Game; gallery and editor): which
// connections this world runs on. A caller asks and waits; StoryBundleStartConnectionsModal answers.
import { create } from "zustand";
import type { ChatRatingPolicy, ContentRating } from "@marinara-engine/shared";

export type StoryBundleStartMode = "roleplay" | "conversation" | "game";

export interface StoryBundleStartRequest {
  bundleId: string;
  bundleName: string;
  mode: StoryBundleStartMode;
  /** Null for a bundle nobody rated yet: the dialog asks for it first. */
  rating: ContentRating | null;
  ratingNote: string;
}

export interface StoryBundleStartConnections {
  connectionId: string;
  ratingPolicy: ChatRatingPolicy;
}

interface StoryBundleStartState {
  request: StoryBundleStartRequest | null;
  resolve: ((result: StoryBundleStartConnections | null) => void) | null;
  /** Opens the dialog; resolves with the choice, or null when the user cancels. */
  chooseConnections: (request: StoryBundleStartRequest) => Promise<StoryBundleStartConnections | null>;
  finish: (result: StoryBundleStartConnections | null) => void;
}

export const useStoryBundleStartStore = create<StoryBundleStartState>((set, get) => ({
  request: null,
  resolve: null,
  chooseConnections: (request) => {
    // A second start replaces the first one, which then counts as cancelled.
    get().resolve?.(null);
    return new Promise((resolve) => set({ request, resolve }));
  },
  finish: (result) => {
    const { resolve } = get();
    set({ request: null, resolve: null });
    resolve?.(result);
  },
}));
