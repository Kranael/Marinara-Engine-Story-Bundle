import { formatTextQuotes, stripSurroundingDialogueQuotes } from "@marinara-engine/shared";
import { cleanTTSInputText, normalizeTTSCharacterName, type CachedTTSVoiceRequest } from "./tts-dialogue";

/** A quote can reuse a clip only when it covers the entire request, not just part of narrated prose. */
export function matchRoleplayDialogueAudio(
  quote: string,
  speaker: string | null,
  requests: readonly CachedTTSVoiceRequest[],
  options?: Parameters<typeof cleanTTSInputText>[1],
): CachedTTSVoiceRequest[] | undefined {
  const normalize = (text: string) => formatTextQuotes(cleanTTSInputText(text, options), "straight");
  const target = normalize(quote);
  if (!target) return;

  const speakerKey = normalizeTTSCharacterName(speaker);
  const matches = new Map<string, CachedTTSVoiceRequest[]>();
  const normalized = requests.map((request) => stripSurroundingDialogueQuotes(normalize(request.text)));
  for (let start = 0; start < requests.length; start++) {
    const request = requests[start]!;
    if (request.narrator || (speakerKey && normalizeTTSCharacterName(request.speaker) !== speakerKey)) continue;
    let candidate = normalized[start]!;
    let end = start;
    while (candidate !== target && target.startsWith(`${candidate} `)) {
      const next = requests[end + 1];
      if (!next || next.speaker !== request.speaker || next.characterId !== request.characterId || next.narrator) break;
      candidate += ` ${normalized[++end]}`;
    }
    if (candidate === target) {
      const identity = request.characterId ?? normalizeTTSCharacterName(request.speaker);
      if (!matches.has(identity)) matches.set(identity, requests.slice(start, end + 1));
    }
  }
  // Two known speakers can say the very same words. Without a tag, don't guess between them.
  return matches.size === 1 ? matches.values().next().value : undefined;
}
