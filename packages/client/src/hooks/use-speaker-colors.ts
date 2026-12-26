import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SPEAKER_COLORS_SETTINGS_KEY, speakerColorsEnabled, type AppSettingsResponse } from "@marinara-engine/shared";
import { api } from "../lib/api-client";

const PATH = `/app-settings/${SPEAKER_COLORS_SETTINGS_KEY}`;
const QUERY_KEY = ["app-settings", SPEAKER_COLORS_SETTINGS_KEY] as const;

/** Whether every figure gets a color of its own. Undefined until known, so no text changes color while loading. */
export function useSpeakerColors(): boolean | undefined {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => speakerColorsEnabled((await api.get<AppSettingsResponse>(PATH)).value),
    staleTime: 5 * 60_000,
  }).data;
}

export function useSaveSpeakerColors() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      await api.put(PATH, { value: enabled ? "on" : "off" });
      return enabled;
    },
    onSuccess: (enabled) => qc.setQueryData(QUERY_KEY, enabled),
  });
}
