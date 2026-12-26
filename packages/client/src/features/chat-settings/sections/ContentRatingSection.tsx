import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import {
  chatRatingMetadata,
  contentRatingConflict,
  isTrueFlag,
  readChatRatingPolicy,
  type ContentRating,
} from "@marinara-engine/shared";
import { ContentRatingBadge } from "../../../components/story-bundles/ContentRatingBadge";
import { ContentRatingToggle } from "../../../components/story-bundles/ContentRatingToggle";
import {
  RatingConnectionFields,
  type RatingConnectionOption,
} from "../../../components/story-bundles/RatingConnectionFields";
import { useUpdateChatMetadata } from "../../../hooks/use-chats";
import { showConfirmDialog } from "../../../lib/app-dialogs";
import { toastError } from "../../../lib/error-text";
import { ChatSettingsSection } from "../ChatSettingsSection";

/** The chat's rating and the agents and fallback connections it brought from its start. The Model is set above. */
export function ContentRatingSection({
  chatId,
  connectionId,
  metadata,
  connections,
}: {
  chatId: string;
  connectionId: string | null;
  metadata: Record<string, unknown>;
  connections: ReadonlyArray<Record<string, unknown> & { id: string }>;
}) {
  const { t } = useTranslation();
  const updateMeta = useUpdateChatMetadata();
  const policy = useMemo(() => readChatRatingPolicy(metadata), [metadata]);
  const options = connections as unknown as RatingConnectionOption[];
  const main = connectionId
    ? options.find((connection) => connection.id === connectionId)
    : options.find((connection) => isTrueFlag((connection as { isDefault?: unknown }).isDefault));
  const conflict = policy && main ? contentRatingConflict(main, policy.rating) : null;

  // Final once set, so it asks first. The server refuses any later change.
  const setRating = async (rating: ContentRating) => {
    const confirmed = await showConfirmDialog({
      title: t(`contentRating.chat.confirmTitle.${rating}`),
      message: t("contentRating.chat.confirmMessage"),
      confirmLabel: t("contentRating.chat.confirm"),
      testId: "chat-content-rating-confirm",
    });
    if (!confirmed) return;
    updateMeta.mutate(
      { id: chatId, ...chatRatingMetadata({ rating, agentConnectionId: null, fallbackConnectionId: null }) },
      { onError: (error) => toastError(error, t("contentRating.chat.failed")) },
    );
  };

  return (
    <ChatSettingsSection
      id="content-rating"
      label={t("contentRating.label")}
      icon={<ShieldCheck size="0.875rem" />}
      help={t("contentRating.chat.help")}
    >
      <div data-testid="chat-content-rating" className="space-y-3">
        {policy ? (
          <div className="flex items-center gap-2">
            <ContentRatingBadge rating={policy.rating} testId="chat-content-rating-final" />
            <p className="text-[0.6875rem] text-foreground/50">{t("contentRating.chat.final")}</p>
          </div>
        ) : (
          <>
            <ContentRatingToggle
              rating={null}
              onChange={(rating) => void setRating(rating)}
              disabled={updateMeta.isPending}
              testIdPrefix="chat-content-rating"
            />
            <p className="text-[0.6875rem] text-foreground/50">{t("contentRating.chat.unrated")}</p>
          </>
        )}
        {conflict && (
          <p
            data-testid="chat-content-rating-conflict"
            className="flex items-start gap-2 rounded-lg bg-[var(--destructive)]/10 px-2.5 py-2 text-xs text-[var(--destructive)]"
          >
            <AlertTriangle size="0.875rem" className="mt-px shrink-0" />
            {t(`contentRating.blocked.${conflict}`, { name: main?.name ?? "" })}
          </p>
        )}
        {policy && (
          <RatingConnectionFields
            rating={policy.rating}
            connections={options}
            showMain={false}
            value={{
              mainConnectionId: connectionId,
              agentConnectionId: policy.agentConnectionId,
              fallbackConnectionId: policy.fallbackConnectionId,
            }}
            onChange={(value) =>
              updateMeta.mutate({
                id: chatId,
                ...chatRatingMetadata({
                  ...policy,
                  agentConnectionId: value.agentConnectionId,
                  fallbackConnectionId: value.fallbackConnectionId,
                }),
              })
            }
            disabled={updateMeta.isPending}
          />
        )}
      </div>
    </ChatSettingsSection>
  );
}
