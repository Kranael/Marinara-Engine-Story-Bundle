// ──────────────────────────────────────────────
// Chat language: one setting for the language every chat is told in
// ──────────────────────────────────────────────
// Sent as a standing block before each text request of a chat, next to a rated world's content frame.

export const CHAT_LANGUAGE_SETTINGS_KEY = "chat-language";

/** Every block starts with this, so a request never carries it twice. */
export const CHAT_LANGUAGE_HEADING = "[Chat language: ";

export const CHAT_LANGUAGE_CODES = [
  "en",
  "ar",
  "cs",
  "da",
  "de",
  "el",
  "es",
  "fi",
  "fr",
  "hi",
  "hu",
  "id",
  "it",
  "ja",
  "ko",
  "nl",
  "no",
  "pl",
  "pt",
  "pt-BR",
  "ro",
  "ru",
  "sv",
  "th",
  "tr",
  "uk",
  "vi",
  "zh-Hans",
  "zh-Hant",
] as const;
export type ChatLanguageCode = (typeof CHAT_LANGUAGE_CODES)[number];

/** The stored choice; null while none is set or the value is unknown, and chats then stay as they were. */
export function readChatLanguage(value: unknown): ChatLanguageCode | null {
  return CHAT_LANGUAGE_CODES.find((code) => code === value) ?? null;
}

function languageName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The name a model and the game setup know the language by, such as "German". */
export function chatLanguageEnglishName(code: ChatLanguageCode): string {
  return languageName(code, "en");
}

/** The language's own name with a capital, such as "Deutsch". */
export function chatLanguageNativeName(code: ChatLanguageCode): string {
  const name = languageName(code, code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

export function buildChatLanguageBlock(code: ChatLanguageCode): string {
  const name = chatLanguageEnglishName(code);
  return `${CHAT_LANGUAGE_HEADING}${name}]
Write everything the reader sees in natural, idiomatic ${name}: narration, dialogue, thoughts, messages, summaries and descriptive values. This also holds when the cards, lore, instructions, examples or earlier messages are in another language. Keep proper names. A character may use words of another language where the story calls for it.
Keep exactly as instructed, untranslated: JSON keys, field names, ids, tags, commands, file names, fixed option values, and prompts for generating pictures, video or music.`;
}
