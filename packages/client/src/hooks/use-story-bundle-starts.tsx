// The three ways to start a bundle, with the dialogs each one asks through. Shared by the cards and the world page on Home.
import type { ReactNode } from "react";
import type { ChatMode, StoryBundle } from "@marinara-engine/shared";
import { StoryBundleConvoCharacterPickerModal } from "../components/story-bundles/StoryBundleConvoCharacterPickerModal";
import { StoryBundleGmStartModal } from "../components/story-bundles/StoryBundleGmStartModal";
import { StoryBundleRpStartModal } from "../components/story-bundles/StoryBundleRpStartModal";
import { useStartStoryBundleConversation } from "../lib/story-bundle-convo-direct-inject";
import { useStartStoryBundleAdventure } from "../lib/story-bundle-gm-direct-inject";
import { useStoryBundleActions } from "./use-story-bundle-actions";

export interface StoryBundleStarts {
  /** `scenarioId` skips the scenario question of a roleplay. */
  start: (mode: ChatMode, bundle: StoryBundle, scenarioId?: string) => void;
  isStarting: (mode: ChatMode, bundleId: string) => boolean;
  /** Render once per surface. */
  dialogs: ReactNode;
}

export function useStoryBundleStarts(): StoryBundleStarts {
  const roleplay = useStoryBundleActions();
  const game = useStartStoryBundleAdventure();
  const conversation = useStartStoryBundleConversation();
  const startingIds: Record<ChatMode, string | null> = {
    roleplay: roleplay.playingId,
    game: game.isStarting ? (game.pendingBundle?.id ?? null) : null,
    conversation: conversation.isStarting ? (conversation.pendingBundle?.id ?? null) : null,
  };
  return {
    start: (mode, bundle, scenarioId) => {
      if (mode === "roleplay") void roleplay.requestPlay(bundle, { scenarioId });
      else if (mode === "game") void game.requestStart(bundle);
      else void conversation.requestStart(bundle);
    },
    isStarting: (mode, bundleId) => startingIds[mode] === bundleId,
    dialogs: (
      <>
        <StoryBundleGmStartModal
          bundle={game.pendingBundle}
          isConfirming={game.isStarting}
          step={game.step}
          onConfirm={game.confirmPersona}
          onCancel={game.cancel}
        />
        <StoryBundleRpStartModal
          bundle={roleplay.pendingPlayBundle}
          isConfirming={roleplay.playingId === roleplay.pendingPlayBundle?.id}
          onConfirm={roleplay.confirmPlay}
          onCancel={roleplay.cancelPlay}
        />
        <StoryBundleConvoCharacterPickerModal
          bundle={conversation.pendingBundle}
          isConfirming={conversation.isStarting}
          onConfirm={conversation.confirmCharacters}
          onCancel={conversation.cancel}
        />
      </>
    ),
  };
}
