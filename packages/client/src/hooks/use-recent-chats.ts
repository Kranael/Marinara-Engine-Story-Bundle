import { useMemo } from "react";
import { normalizeAvatarCrop, readChatRatingPolicy, type StoryBundle } from "@marinara-engine/shared";
import { avatarPreviewSrc } from "../lib/avatar-preview";
import { formatRelativeContact } from "../lib/relative-time";
import { useCharacterSummaries } from "./use-characters";
import { useChats } from "./use-chats";
import { useHomeFeed } from "./use-home-feed";

/** The latest chats with what Home shows of them: the picture of their world or character, their rating, their age. */
export function useRecentChats(bundles: readonly StoryBundle[]) {
  const feed = useHomeFeed();
  const { data: chats } = useChats();
  const recent = useMemo(() => feed.data?.recentChats ?? [], [feed.data?.recentChats]);
  const characterIds = useMemo(
    () => [...new Set(recent.flatMap(({ chat }) => chat.characterIds.slice(0, 1)))],
    [recent],
  );
  const { data: characters } = useCharacterSummaries(characterIds);
  const items = recent.map(({ chat, latestMessage }) => {
    const metadata = chats?.find((entry) => entry.id === chat.id)?.metadata as Record<string, unknown> | undefined;
    const bundle = bundles.find((entry) => entry.id === metadata?.storyBundleId);
    const character = characters?.find((entry) => entry.id === chat.characterIds[0]);
    return {
      chat,
      latestMessage,
      bundle,
      rating: readChatRatingPolicy(metadata)?.rating,
      picture: bundle?.imagePath
        ? { src: bundle.imagePath, crop: bundle.avatarCrop }
        : character?.avatarUrl
          ? { src: avatarPreviewSrc(character.avatarUrl), crop: normalizeAvatarCrop(character.avatarCrop) }
          : null,
      when: latestMessage ? formatRelativeContact(latestMessage.createdAt) : null,
    };
  });
  return { items, isLoading: feed.isLoading };
}
export type RecentChat = ReturnType<typeof useRecentChats>["items"][number];
