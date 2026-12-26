// ──────────────────────────────────────────────
// Story Bundle → Conversation DirectInject bootstrapper
// ──────────────────────────────────────────────
// Mirrors story-bundle-gm-direct-inject.ts's Game Mode pattern for Conversation
// mode: creates the chat, tags it, and navigates in directly — no
// ChatSetupWizard ever mounts. Conversation mode supports a group chat (1:n),
// so the player picks one or more bundle characters in a picker before the
// chat is created (never auto-started with every character).
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { useCreateChat, useUpdateChatMetadata } from "../hooks/use-chats";
import { usePersonaChoice } from "./last-persona";
import { useChatStore } from "../stores/chat.store";
import { useUIStore } from "../stores/ui.store";
import { useStoryBundleStartStore, type StoryBundleStartConnections } from "../stores/story-bundle-start.store";
import type { ContentRating } from "@marinara-engine/shared";

export interface ConvoDirectInjectBundle {
  id: string;
  name: string;
  characterIds: string[];
  lorebookIds: string[];
  presetIds: string[];
  agentIds: string[];
  rating: ContentRating | null;
  ratingNote: string;
}

export interface ConvoDirectInjectResult {
  chatId: string;
}

/**
 * The DirectInject bootstrapper for Conversation mode. Given an already-
 * loaded bundle and the character ids the player picked, this creates a group
 * chat with those characters, tags it with the bundle, and activates its
 * lorebooks and agents — all before navigating in. No wizard.
 */
export function useDirectInjectStoryBundleConversation() {
  const createChat = useCreateChat();
  const { lastPlayedId } = usePersonaChoice();
  const updateChatMetadata = useUpdateChatMetadata();
  const [isStarting, setIsStarting] = useState(false);

  const start = useCallback(
    async (
      bundle: ConvoDirectInjectBundle,
      characterIds: string[],
      connections: StoryBundleStartConnections,
    ): Promise<ConvoDirectInjectResult> => {
      setIsStarting(true);
      try {
        const chat = await createChat.mutateAsync({
          name: bundle.name,
          mode: "conversation",
          characterIds,
          personaId: lastPlayedId,
          connectionId: connections.connectionId,
          ratingPolicy: connections.ratingPolicy,
          promptPresetId: bundle.presetIds?.[0] ?? null,
        });

        await updateChatMetadata.mutateAsync({
          id: chat.id,
          storyBundleId: bundle.id,
          storyBundleCharacterIds: characterIds,
          activeLorebookIds: bundle.lorebookIds ?? [],
          ...(bundle.agentIds?.length ? { enableAgents: true, activeAgentIds: bundle.agentIds } : {}),
        });

        useUIStore.getState().closeAllDetails();
        useChatStore.getState().setActiveChatId(chat.id);
        useChatStore.getState().setShouldOpenSettings(true);

        return { chatId: chat.id };
      } finally {
        setIsStarting(false);
      }
    },
    [createChat, updateChatMetadata, lastPlayedId],
  );

  return { start, isStarting };
}

/**
 * Orchestrates the full flow for a Bundle Card's CONVO button: Click 1 opens
 * the character picker (pre-selected to the bundle's first character); Click
 * 2 (the picker's "Start Conversation") commits DirectInject with the chosen
 * character ids. A bundle with no characters shows an error instead.
 */
export function useStartStoryBundleConversation() {
  const { t } = useTranslation();
  const { start, isStarting } = useDirectInjectStoryBundleConversation();
  const [pendingBundle, setPendingBundle] = useState<ConvoDirectInjectBundle | null>(null);
  const [startConnections, setStartConnections] = useState<StoryBundleStartConnections | null>(null);

  /** Click 1 — "CONVO" on the Bundle Card / editor header. */
  const requestStart = useCallback(
    async (bundle: ConvoDirectInjectBundle) => {
      if (!bundle.characterIds?.length) {
        toast.error(t("storyBundles.convoNoCharacters", "This story bundle has no characters to message."));
        return;
      }
      const connections = await useStoryBundleStartStore.getState().chooseConnections({
        bundleId: bundle.id,
        bundleName: bundle.name,
        mode: "conversation",
        rating: bundle.rating,
        ratingNote: bundle.ratingNote,
      });
      if (!connections) return;
      setStartConnections(connections);
      setPendingBundle(bundle);
    },
    [t],
  );

  const cancel = useCallback(() => setPendingBundle(null), []);

  /** Click 2 — the picker's "Start Conversation" confirmed the chosen character ids. */
  const confirmCharacters = useCallback(
    async (characterIds: string[]) => {
      if (!pendingBundle || !startConnections) return null;
      try {
        return await start(pendingBundle, characterIds, startConnections);
      } catch (err) {
        console.error("[directInjectStoryBundleConversation]", err);
        toast.error(t("storyBundles.convoFailed", "Failed to start the conversation."));
        return null;
      } finally {
        setPendingBundle(null);
      }
    },
    [pendingBundle, startConnections, start, t],
  );

  return {
    /** Non-null while the character picker modal should be open. */
    pendingBundle,
    isStarting,
    requestStart,
    cancel,
    confirmCharacters,
  };
}
