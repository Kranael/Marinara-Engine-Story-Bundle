import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle, Play, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import type { AvatarCrop } from "@marinara-engine/shared";
import { applyActiveTTSTakes, getTTSTakesSnapshotVersion, subscribeTTSTakes } from "../../lib/tts-audio-takes";
import type { CachedTTSVoiceRequest } from "../../lib/tts-dialogue";
import { ttsService } from "../../lib/tts-service";
import { Avatar } from "../ui/Avatar";
import { IconButton } from "../ui/Button";

export type DialogueAudioQueue = (prepare: () => Promise<void>) => Promise<void>;

/** Each new reply prepares its lines in order rather than opening a request per quote at once. */
export function useDialogueAudioQueue(): DialogueAudioQueue {
  const tail = useRef(Promise.resolve());
  return useMemo(
    () => (prepare) => {
      const next = tail.current.then(prepare);
      tail.current = next.catch(() => {});
      return next;
    },
    [],
  );
}

type LineAudioProps = {
  requests: CachedTTSVoiceRequest[];
  messageId: string;
  chatId: string;
  queue: DialogueAudioQueue;
  autoPrepare: boolean;
  clearing: boolean;
  volume: number;
};

function LineAudio({
  requests,
  messageId,
  chatId,
  queue,
  autoPrepare,
  clearing,
  volume,
  prominent = false,
}: LineAudioProps & { prominent?: boolean }) {
  const { t } = useTranslation();
  const takeVersion = useSyncExternalStore(subscribeTTSTakes, getTTSTakesSnapshotVersion, getTTSTakesSnapshotVersion);
  const clips = useMemo(() => {
    // The active take is external state; read it again when the version changes.
    void takeVersion;
    return applyActiveTTSTakes(requests);
  }, [requests, takeVersion]);
  const id = `${messageId}:line:${clips[0]!.cacheKey}`;
  const [readyId, setReadyId] = useState<string>();
  const [requestedId, setRequestedId] = useState<string>();
  const [active, setActive] = useState(() => ttsService.getActiveId() === id);
  const [preparedId, setPreparedId] = useState<string>();
  const ready = readyId === id && !clearing;

  useEffect(() => {
    const update = () => setActive(ttsService.getActiveId() === id && ttsService.getState() !== "error");
    update();
    return ttsService.subscribe(update);
  }, [id]);

  useEffect(() => {
    if (clearing) {
      setReadyId(undefined);
      setPreparedId(id);
      return;
    }
    let mounted = true;
    const check = () => {
      void Promise.all(clips.map((clip) => ttsService.hasCachedAudio(clip)))
        .then((available) => {
          if (mounted && available.every(Boolean)) setReadyId(id);
        })
        .catch(() => {});
    };
    check();
    const unsubscribe = ttsService.subscribeBlobReady(check);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [clearing, clips, id]);

  useEffect(() => {
    if (!autoPrepare || clearing || preparedId === id) return;
    const controller = new AbortController();
    void queue(async () => {
      for (const clip of clips) {
        if (controller.signal.aborted) return;
        await ttsService.prepareAudio(clip.text, { ...clip, signal: controller.signal });
      }
      if (!controller.signal.aborted) setReadyId(id);
    })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setPreparedId(id);
      });
    return () => controller.abort();
  }, [autoPrepare, clearing, clips, id, preparedId, queue]);

  const pending = !ready && ((autoPrepare && preparedId !== id) || requestedId === id);
  const label = active
    ? t("chat.roleplay.dialogue.stop")
    : ready
      ? t("chat.roleplay.dialogue.play")
      : pending
        ? t("chat.roleplay.dialogue.preparing")
        : t("chat.roleplay.dialogue.generate");
  const Glyph = active ? Square : ready ? Play : pending ? LoaderCircle : Volume2;

  return (
    <IconButton
      label={label}
      size="icon"
      variant={prominent ? "primary" : undefined}
      aria-busy={pending || undefined}
      className={
        prominent
          ? "inline-flex !h-9 !min-h-9 !w-9 !min-w-9 shrink-0 align-middle pointer-coarse:!h-11 pointer-coarse:!w-11"
          : "ms-1 inline-flex !h-8 !min-h-8 !w-8 !min-w-8 align-middle pointer-coarse:!h-11 pointer-coarse:!w-11"
      }
      disabled={pending || clearing}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        if (active) {
          if (ttsService.getActiveId() === id) ttsService.stop();
        } else if (ready) {
          void ttsService.speakSequence(clips, id, { chatId, volume, throwOnError: true }).catch(() => {
            toast.error(t("chat.roleplay.dialogue.failed"));
          });
        } else {
          setRequestedId(id);
          void queue(async () => {
            for (const clip of clips) await ttsService.prepareAudio(clip.text, clip);
          })
            .then(() => setReadyId(id))
            .catch(() => toast.error(t("chat.roleplay.dialogue.failed")))
            .finally(() => setRequestedId(undefined));
        }
      }}
    >
      <Glyph
        size={prominent ? 16 : 14}
        fill={prominent && ready ? "currentColor" : "none"}
        className={pending ? "motion-safe:animate-spin" : undefined}
        aria-hidden="true"
      />
    </IconButton>
  );
}

export function RoleplayDialogueAudio({
  children,
  speaker,
  avatarUrl,
  avatarCrop,
  audio,
  gloss,
  layout = "inline",
}: {
  children: ReactNode;
  speaker?: string;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop | null;
  audio?: LineAudioProps;
  gloss?: string;
  layout?: "inline" | "turn";
}) {
  const { t } = useTranslation();
  const turn = layout === "turn";
  const portrait = speaker ? (
    <Avatar
      alt={speaker}
      src={avatarUrl}
      crop={avatarCrop}
      loading="lazy"
      className={`inline-flex ring-1 ring-[var(--border)] ${turn ? "size-[2.8125rem]" : "size-[2.34375rem]"}`}
      fallback={speaker.slice(0, 1).toUpperCase()}
      fallbackClassName="bg-[var(--secondary)] text-[0.625rem] text-[var(--secondary-foreground)]"
    />
  ) : null;
  const control = audio && <LineAudio {...audio} prominent={turn} />;
  const line = (
    <>
      {children}
      {gloss && (
        <>
          {" "}
          <span data-roleplay-dialogue-gloss="" className="font-normal text-[var(--marinara-chat-chrome-panel-muted)]">
            {gloss}
          </span>
        </>
      )}
    </>
  );
  if (turn) {
    return (
      <div
        data-roleplay-dialogue=""
        data-roleplay-turn="dialogue"
        className="min-w-0 rounded-xl border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-panel-bg)] px-3 py-2.5"
      >
        <div className="flex min-w-0 items-center gap-2 text-[0.75rem] font-semibold text-[var(--marinara-chat-chrome-highlight-text)]">
          {portrait}
          <span className="truncate">{speaker ?? t("chat.roleplay.dialogue.unknownSpeaker")}</span>
        </div>
        <div className="mt-1 flex min-w-0 items-center gap-2">
          {control}
          <div className="min-w-0">{line}</div>
        </div>
      </div>
    );
  }
  return (
    <span data-roleplay-dialogue="" className="inline-flex max-w-full flex-col align-middle whitespace-normal">
      {speaker && (
        <span className="mb-1 flex min-w-0 items-center gap-2 text-xs leading-tight font-semibold text-[var(--marinara-chat-chrome-highlight-text)]">
          {portrait}
          <span className="min-w-0">{speaker}</span>
        </span>
      )}
      <span className="min-w-0">
        {line}
        {control}
      </span>
    </span>
  );
}
