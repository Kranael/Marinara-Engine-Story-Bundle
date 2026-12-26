// Who the user is belongs to the user, not to a world: a start offers every persona and begins with the last one played.
import { useMemo } from "react";
import type { Chat } from "@marinara-engine/shared";
import { usePersonas } from "../hooks/use-characters";
import { useChats } from "../hooks/use-chats";

export interface PersonaOption {
  id: string;
  name: string;
  avatarPath?: string | null;
}

/** The persona of the chat used most recently, as long as that persona still exists. */
export function lastPlayedPersonaId(
  chats: readonly Pick<Chat, "personaId" | "updatedAt">[] | undefined,
  personas: readonly { id: string }[],
): string | null {
  const known = new Set(personas.map(({ id }) => id));
  let latest: { personaId: string; updatedAt: string } | null = null;
  for (const { personaId, updatedAt } of chats ?? []) {
    if (personaId && known.has(personaId) && (!latest || updatedAt > latest.updatedAt)) {
      latest = { personaId, updatedAt };
    }
  }
  return latest?.personaId ?? null;
}

/** All personas, the last one played first, and which one that is. */
export function usePersonaChoice(): { personas: PersonaOption[]; lastPlayedId: string | null } {
  const { data: personas } = usePersonas();
  const { data: chats } = useChats();
  return useMemo(() => {
    const all = (personas ?? []) as PersonaOption[];
    const lastPlayedId = lastPlayedPersonaId(chats, all);
    return {
      lastPlayedId,
      personas: [...all].sort((a, b) => Number(b.id === lastPlayedId) - Number(a.id === lastPlayedId)),
    };
  }, [personas, chats]);
}
