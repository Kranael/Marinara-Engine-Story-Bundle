import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CONTENT_FRAMES_SETTINGS_KEY,
  CONTENT_RATING_CONNECTIONS_SETTINGS_KEY,
  readContentFrameTexts,
  readRatingConnectionChoices,
  type AppSettingsResponse,
  type ContentFrameTexts,
  type ContentRating,
  type RatingConnectionChoice,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";

const CHOICES_PATH = `/app-settings/${CONTENT_RATING_CONNECTIONS_SETTINGS_KEY}`;
const FRAMES_PATH = `/app-settings/${CONTENT_FRAMES_SETTINGS_KEY}`;

const contentRatingKeys = {
  choices: ["app-settings", CONTENT_RATING_CONNECTIONS_SETTINGS_KEY] as const,
  frames: ["app-settings", CONTENT_FRAMES_SETTINGS_KEY] as const,
};

/** The connections last started with, per rating. */
export function useRatingConnectionChoices(enabled: boolean) {
  return useQuery({
    queryKey: contentRatingKeys.choices,
    queryFn: async () => readRatingConnectionChoices((await api.get<AppSettingsResponse>(CHOICES_PATH)).value),
    enabled,
    // Another device may have started a world since, so read again per dialog, but never while the user is choosing.
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useSaveRatingConnectionChoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ rating, choice }: { rating: ContentRating; choice: RatingConnectionChoice }) => {
      const stored = readRatingConnectionChoices((await api.get<AppSettingsResponse>(CHOICES_PATH)).value);
      const next = { ...stored, [rating]: choice };
      await api.put(CHOICES_PATH, { value: JSON.stringify(next) });
      return next;
    },
    onSuccess: (next) => qc.setQueryData(contentRatingKeys.choices, next),
  });
}

/** The user's replacements for the standing content frames; a missing one means the default text. */
export function useContentFrameTexts() {
  return useQuery({
    queryKey: contentRatingKeys.frames,
    queryFn: async () => readContentFrameTexts((await api.get<AppSettingsResponse>(FRAMES_PATH)).value),
  });
}

export function useSaveContentFrameTexts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (texts: ContentFrameTexts) => {
      await api.put(FRAMES_PATH, { value: JSON.stringify(texts) });
      return readContentFrameTexts(texts);
    },
    onSuccess: (texts) => qc.setQueryData(contentRatingKeys.frames, texts),
  });
}
