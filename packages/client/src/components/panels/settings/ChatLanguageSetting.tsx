import {
  CHAT_LANGUAGE_CODES,
  chatLanguageEnglishName,
  chatLanguageNativeName,
  readChatLanguage,
} from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useChatLanguage, useSaveChatLanguage } from "../../../hooks/use-chat-language";
import { HelpTooltip } from "../../ui/HelpTooltip";
import { LanguagePicker } from "../../ui/LanguagePicker";

const LANGUAGES = CHAT_LANGUAGE_CODES.map((code) => ({
  code,
  label: chatLanguageNativeName(code),
  englishLabel: chatLanguageEnglishName(code),
}));

/** The language the AI writes in, for all chats at once. */
export function ChatLanguageSetting({ anchorId }: { anchorId: string }) {
  const { t } = useTranslation();
  const { data: language, isSuccess } = useChatLanguage();
  const save = useSaveChatLanguage();
  const unset = t("settings.application.chatLanguage.unset");

  const choose = async (code: string) => {
    try {
      await save.mutateAsync(readChatLanguage(code));
    } catch (error) {
      console.error("[chatLanguage] Save failed:", error);
      toast.error(t("settings.application.chatLanguage.saveFailed"));
    }
  };

  return (
    <div id={anchorId} className="flex scroll-mt-3 flex-col gap-1">
      <label htmlFor={`${anchorId}-select`} className="inline-flex items-center gap-1 text-xs font-medium">
        {t("settings.application.chatLanguage.label")}
        <HelpTooltip text={t("settings.application.chatLanguage.help")} />
      </label>
      <LanguagePicker
        id={`${anchorId}-select`}
        label={t("settings.application.chatLanguage.label")}
        value={language ?? "unset"}
        onChange={(code) => void choose(code)}
        disabled={!isSuccess || save.isPending}
        options={[{ code: "unset", label: unset, englishLabel: unset }, ...LANGUAGES]}
      />
    </div>
  );
}
