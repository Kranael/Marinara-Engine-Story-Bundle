import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useSaveSpeakerColors, useSpeakerColors } from "../../../hooks/use-speaker-colors";
import { ToggleSetting } from "./SettingControls";

export function SpeakerColorsSetting({ anchorId }: { anchorId: string }) {
  const { t } = useTranslation();
  const enabled = useSpeakerColors();
  const save = useSaveSpeakerColors();
  return (
    <ToggleSetting
      anchorId={anchorId}
      label={t("settings.colors.perSpeaker")}
      help={t("settings.colors.perSpeakerHelp")}
      checked={enabled ?? true}
      disabled={enabled === undefined || save.isPending}
      onChange={(next) =>
        save.mutate(next, {
          onError: (error) => {
            console.error("[speakerColors] Save failed:", error);
            toast.error(t("settings.colors.perSpeakerSaveFailed"));
          },
        })
      }
    />
  );
}
