// One color per figure in the story text. The setting is on until the user switches it off.
export const SPEAKER_COLORS_SETTINGS_KEY = "speaker-colors";

export function speakerColorsEnabled(value: unknown): boolean {
  return value !== "off";
}
