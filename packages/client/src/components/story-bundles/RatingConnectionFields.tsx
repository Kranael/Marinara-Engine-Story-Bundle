// The three connection choices of a rated world: Model, agents, fallback. Only connections the rating allows are
// offered, by the same rule the server enforces. Used by the start dialog and by a chat's settings.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { connectionsForContentRating, type ContentRating, type RatingConnectionChoice } from "@marinara-engine/shared";
import { Select, type SelectOption } from "../ui/Select";

export interface RatingConnectionOption {
  id: string;
  name: string;
  provider: string;
  model?: string | null;
  baseUrl?: string | null;
}

const SAME_AS_MAIN = "same-as-main";
const NO_FALLBACK = "no-fallback";
const FIELD_CLASS =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--foreground)]";

export function RatingConnectionFields({
  rating,
  connections,
  value,
  onChange,
  disabled,
  showMain = true,
}: {
  rating: ContentRating;
  connections: readonly RatingConnectionOption[];
  value: RatingConnectionChoice;
  onChange: (value: RatingConnectionChoice) => void;
  disabled?: boolean;
  showMain?: boolean;
}) {
  const { t } = useTranslation();
  const options = useMemo<SelectOption[]>(
    () =>
      connectionsForContentRating(connections, rating).map((connection) => ({
        value: connection.id,
        label: connection.name || connection.model || connection.provider,
        ...(connection.model && connection.model !== connection.name ? { description: connection.model } : {}),
      })),
    [connections, rating],
  );

  return (
    <div className="flex flex-col gap-3">
      {showMain && (
        <div className="space-y-1">
          <span className="text-xs font-medium text-[var(--muted-foreground)]">{t("contentRating.fields.main")}</span>
          <Select
            testId="rating-connection-main"
            label={t("contentRating.fields.main")}
            placeholder={t("contentRating.fields.choose")}
            className={FIELD_CLASS}
            value={value.mainConnectionId}
            options={options}
            onChange={(mainConnectionId) => onChange({ ...value, mainConnectionId })}
            disabled={disabled || options.length === 0}
          />
        </div>
      )}
      <div className="space-y-1">
        <span className="text-xs font-medium text-[var(--muted-foreground)]">{t("contentRating.fields.agents")}</span>
        <Select
          testId="rating-connection-agents"
          label={t("contentRating.fields.agents")}
          className={FIELD_CLASS}
          value={value.agentConnectionId ?? SAME_AS_MAIN}
          options={[{ value: SAME_AS_MAIN, label: t("contentRating.fields.sameAsMain") }, ...options]}
          onChange={(id) => onChange({ ...value, agentConnectionId: id === SAME_AS_MAIN ? null : id })}
          disabled={disabled}
        />
      </div>
      <div className="space-y-1">
        <span className="text-xs font-medium text-[var(--muted-foreground)]">{t("contentRating.fields.fallback")}</span>
        <Select
          testId="rating-connection-fallback"
          label={t("contentRating.fields.fallback")}
          className={FIELD_CLASS}
          value={value.fallbackConnectionId ?? NO_FALLBACK}
          options={[{ value: NO_FALLBACK, label: t("contentRating.fields.noFallback") }, ...options]}
          onChange={(id) => onChange({ ...value, fallbackConnectionId: id === NO_FALLBACK ? null : id })}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
