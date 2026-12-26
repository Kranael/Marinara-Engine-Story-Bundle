// ──────────────────────────────────────────────
// Before a Story Bundle starts: which connections this world runs on
// ──────────────────────────────────────────────
// Mounted once. Every start waits here (stores/story-bundle-start.store.ts). The last choice for this rating is
// filled in, so a usual start is one click; a connection the rating rules out is never offered or kept.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import {
  contentRatingConflict,
  isChatProvider,
  isTrueFlag,
  LOCAL_SIDECAR_CONNECTION_ID,
  type ContentRating,
  type RatingConnectionChoice,
} from "@marinara-engine/shared";
import { useConnections } from "../../hooks/use-connections";
import { useRatingConnectionChoices, useSaveRatingConnectionChoice } from "../../hooks/use-content-rating";
import { useRateStoryBundle } from "../../hooks/use-story-bundles";
import { toastError } from "../../lib/error-text";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useStoryBundleStartStore } from "../../stores/story-bundle-start.store";
import { Modal } from "../ui/Modal";
import { ContentRatingBadge } from "./ContentRatingBadge";
import { ContentRatingToggle } from "./ContentRatingToggle";
import { StoryBundleRatingMembers, useStoryBundleRatingMembers } from "./StoryBundleRatingMembers";
import { RatingConnectionFields, type RatingConnectionOption } from "./RatingConnectionFields";

const EMPTY_CHOICE: RatingConnectionChoice = {
  mainConnectionId: null,
  agentConnectionId: null,
  fallbackConnectionId: null,
};

export function StoryBundleStartConnectionsModal() {
  const { t } = useTranslation();
  const request = useStoryBundleStartStore((state) => state.request);
  const finish = useStoryBundleStartStore((state) => state.finish);
  const sidecarModelDownloaded = useSidecarStore((state) => state.modelDownloaded);
  const { data: rows } = useConnections();
  const { data: choices, isFetchedAfterMount, isError } = useRatingConnectionChoices(request !== null);
  const choicesLoading = !isFetchedAfterMount && !isError;
  const saveChoice = useSaveRatingConnectionChoice();
  const rateBundle = useRateStoryBundle();
  const [rating, setRating] = useState<ContentRating | null>(null);
  const [choice, setChoice] = useState<RatingConnectionChoice>(EMPTY_CHOICE);
  const [saving, setSaving] = useState(false);
  const members = useStoryBundleRatingMembers(request?.bundleId ?? null, rating);

  const connections = useMemo<RatingConnectionOption[]>(() => {
    const list = ((rows ?? []) as unknown as RatingConnectionOption[]).filter((row) => isChatProvider(row.provider));
    // Games write their turns with remote models only, as in the composer.
    return sidecarModelDownloaded && request?.mode !== "game"
      ? [
          ...list,
          { id: LOCAL_SIDECAR_CONNECTION_ID, name: t("contentRating.fields.localModel"), provider: "local_sidecar" },
        ]
      : list;
  }, [rows, sidecarModelDownloaded, request?.mode, t]);

  const defaultConnection = useMemo(
    () =>
      (rows ?? []).find((row) => isTrueFlag((row as { isDefault?: unknown }).isDefault)) as
        (RatingConnectionOption & { isDefault?: unknown }) | undefined,
    [rows],
  );

  useEffect(() => setRating(request?.rating ?? null), [request]);

  // Fill in the last choice for this rating, dropping what was deleted or no longer fits.
  useEffect(() => {
    if (!request || !rating || choicesLoading) return;
    const allowed = (id: string | null | undefined) => {
      const connection = id ? connections.find((entry) => entry.id === id) : undefined;
      return connection && !contentRatingConflict(connection, rating) ? connection.id : null;
    };
    const last = choices?.[rating];
    setChoice({
      mainConnectionId: allowed(last?.mainConnectionId) ?? allowed(defaultConnection?.id),
      agentConnectionId: allowed(last?.agentConnectionId),
      fallbackConnectionId: allowed(last?.fallbackConnectionId),
    });
    // Only when the dialog opens, the rating changes or the saved choice arrives: a refetch keeps the user's picks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, rating, choicesLoading, rows === undefined]);

  const hasAllowed = rating
    ? connections.some((connection) => contentRatingConflict(connection, rating) === null)
    : false;
  const defaultConflict = rating && defaultConnection ? contentRatingConflict(defaultConnection, rating) : null;

  const membersReady = !members.loading && members.mismatched.length === 0;

  const handleStart = async () => {
    if (!request || !rating || !choice.mainConnectionId || !membersReady) return;
    setSaving(true);
    try {
      if (request.rating !== rating || members.untagged.length > 0) {
        const tagCharacterIds = members.untagged.map((member) => member.id);
        await rateBundle.mutateAsync({ id: request.bundleId, rating, tagCharacterIds });
      }
      // Remembering the choice is a convenience; failing at it must not stop the start.
      await saveChoice
        .mutateAsync({ rating, choice })
        .catch((error: unknown) => console.warn("[storyBundleStart] Could not remember the connections:", error));
      finish({
        connectionId: choice.mainConnectionId,
        ratingPolicy: {
          rating,
          agentConnectionId: choice.agentConnectionId,
          fallbackConnectionId: choice.fallbackConnectionId,
          note: request.ratingNote || null,
        },
      });
    } catch (error) {
      console.error("[storyBundleStart] Could not save the rating:", error);
      toastError(error, t("contentRating.start.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={request !== null}
      onClose={() => finish(null)}
      title={t("contentRating.start.title")}
      width="max-w-md"
      testId="story-bundle-start-connections-modal"
      closeDisabled={saving}
    >
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--foreground)]">
            {request?.bundleName}
          </span>
          {request?.rating && <ContentRatingBadge rating={request.rating} />}
        </div>

        {request && !request.rating && (
          <div className="space-y-1.5">
            <p className="text-xs text-[var(--muted-foreground)]">{t("contentRating.start.rateFirst")}</p>
            <ContentRatingToggle
              rating={rating}
              onChange={setRating}
              disabled={saving}
              testIdPrefix="story-bundle-start-rating"
            />
          </div>
        )}

        {rating && (
          <>
            <p className="text-xs text-[var(--muted-foreground)]">{t(`contentRating.start.hint.${rating}`)}</p>
            <StoryBundleRatingMembers rating={rating} members={members} />
            {defaultConflict && (
              <p
                data-testid="story-bundle-start-default-blocked"
                className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)]"
              >
                <AlertTriangle size="0.875rem" className="mt-px shrink-0" />
                {t(`contentRating.start.defaultBlocked.${defaultConflict}`, { name: defaultConnection?.name ?? "" })}
              </p>
            )}
            {hasAllowed ? (
              <RatingConnectionFields
                rating={rating}
                connections={connections}
                value={choice}
                onChange={setChoice}
                disabled={saving || choicesLoading}
              />
            ) : (
              <p data-testid="story-bundle-start-none-allowed" className="text-xs text-[var(--destructive)]">
                {t(`contentRating.start.noneAllowed.${rating}`)}
              </p>
            )}
          </>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            data-testid="story-bundle-start-connections-cancel"
            onClick={() => finish(null)}
            disabled={saving}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("storyBundles.cancel", "Cancel")}
          </button>
          <button
            type="button"
            data-testid="story-bundle-start-connections-confirm"
            onClick={() => void handleStart()}
            disabled={saving || choicesLoading || !rating || !choice.mainConnectionId || !membersReady}
            className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("contentRating.start.continue")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
