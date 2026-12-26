import type { APIRequestContext, APIResponse } from "@playwright/test";

/**
 * Opens Professor Mari's chat in SFW mode, as a user does before the first message. Without a mode nothing is sent.
 * An empty chat takes the mode; otherwise a new one starts.
 */
export function openSfwMariChat(request: APIRequestContext, connectionId?: string | null): Promise<APIResponse> {
  const query = new URLSearchParams({ contentRating: "sfw", ...(connectionId ? { connectionId } : {}) });
  return request.post(`/api/chats/internal/professor-mari/restart?${query}`);
}
