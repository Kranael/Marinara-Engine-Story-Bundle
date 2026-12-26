import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CHAT_LANGUAGE_SETTINGS_KEY,
  readChatLanguage,
  type AppSettingsResponse,
  type ChatLanguageCode,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";

const PATH = `/app-settings/${CHAT_LANGUAGE_SETTINGS_KEY}`;
const QUERY_KEY = ["app-settings", CHAT_LANGUAGE_SETTINGS_KEY] as const;

/** The language all chats are told in; null while the user has not chosen one. */
export function useChatLanguage() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => readChatLanguage((await api.get<AppSettingsResponse>(PATH)).value),
  });
}

export function useSaveChatLanguage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (language: ChatLanguageCode | null) => {
      await api.put(PATH, { value: language ?? "" });
      return language;
    },
    onSuccess: (language) => qc.setQueryData(QUERY_KEY, language),
  });
}
