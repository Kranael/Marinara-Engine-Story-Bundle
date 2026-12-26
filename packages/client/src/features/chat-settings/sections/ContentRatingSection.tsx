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
import { ContentRatingToggle } from "../../../components/story-bundles/ContentRatingToggle";
import {
  RatingConnectionFields,
  type RatingConnectionOption,
} from "../../../components/story-bundles/RatingConnectionFields";
import { useUpdateChatMetadata } from "../../../hooks/use-chats";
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

  const changeRating = (rating: ContentRating) => {
    // A choice the new rating rules out is dropped here; keeping it would only block the next message.
    const keep = (id: string | null | undefined) => {
      const connection = id ? options.find((entry) => entry.id === id) : undefined;
      return connection && !contentRatingConflict(connection, rating) ? connection.id : null;
    };
    updateMeta.mutate({
      id: chatId,
      ...chatRatingMetadata({
        rating,
        agentConnectionId: keep(policy?.agentConnectionId),
        fallbackConnectionId: keep(policy?.fallbackConnectionId),
        note: policy?.note ?? null,
      }),
    });
  };

  return (
    <ChatSettingsSection
      id="content-rating"
      label={t("contentRating.label")}
      icon={<ShieldCheck size="0.875rem" />}
      help={t("contentRating.chat.help")}
    >
      <div data-testid="chat-content-rating" className="space-y-3">
        <ContentRatingToggle
          rating={policy?.rating ?? null}
          onChange={changeRating}
          disabled={updateMeta.isPending}
          testIdPrefix="chat-content-rating"
        />
        {!policy && <p className="text-[0.6875rem] text-foreground/50">{t("contentRating.chat.unrated")}</p>}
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
