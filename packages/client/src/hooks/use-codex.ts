import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CodexEntry } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { lorebookKeys } from "./use-lorebooks";

/** Under the chat's active lorebooks, so every change that refreshes those refreshes the codex too. */
export function useChatCodex(chatId: string | null) {
  return useQuery({
    queryKey: [...lorebookKeys.active(chatId), "codex"],
    queryFn: () => api.get<CodexEntry[]>(`/codex/chats/${chatId}`),
    enabled: !!chatId,
  }).data;
}

export function useSetCodexEntries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lorebookId, ...body }: { lorebookId: string; entryIds: string[]; visible: boolean }) =>
      api.put<{ updated: number }>(`/codex/lorebooks/${lorebookId}`, body),
    onSuccess: (_data, { lorebookId }) => {
      void qc.invalidateQueries({ queryKey: lorebookKeys.entries(lorebookId) });
      void qc.invalidateQueries({ queryKey: lorebookKeys.active() });
    },
  });
}
