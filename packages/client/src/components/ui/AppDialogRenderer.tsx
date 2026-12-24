import { useEffect, useRef, useState } from "react";
import { BookOpen, Dices, Sparkles } from "lucide-react";
import { normalizeAvatarCrop } from "@marinara-engine/shared";
import { Modal } from "./Modal";
import { Avatar } from "./Avatar";
import { Checkbox } from "./Checkbox";
import {
  CUSTOM_SCENARIO_CHOICE_PREFIX,
  SURPRISE_ME_CHOICE_KEY,
  dismissActiveDialog,
  resolveActiveDialog,
} from "../../lib/app-dialogs";
import { useDialogStore } from "../../stores/dialog.store";
import { getAvatarCropStyle } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";

function getDialogTitle(
  kind: "alert" | "confirm" | "prompt" | "choice" | "scenario",
  localizeUi: (key: string) => string,
  title?: string,
) {
  if (title) return title;
  if (kind === "alert") return localizeUi("ui.dialogs.noticeTitle");
  if (kind === "prompt") return localizeUi("ui.dialogs.inputRequiredTitle");
  return localizeUi("ui.dialogs.confirmActionTitle");
}

export function AppDialogRenderer() {
  const { t: localizeUi } = useUiTranslation();
  const dialog = useDialogStore((state) => state.dialog);
  const [promptValue, setPromptValue] = useState("");
  const promptInputRef = useRef<HTMLInputElement>(null);
  const [optionChecked, setOptionChecked] = useState(false);
  const [customScenarioMode, setCustomScenarioMode] = useState(false);
  const [customScenarioText, setCustomScenarioText] = useState("");

  // Every new dialog starts with its option unticked.
  useEffect(() => {
    setOptionChecked(false);
  }, [dialog]);

  useEffect(() => {
    if (dialog?.kind !== "prompt") {
      setPromptValue("");
      return;
    }

    setPromptValue(dialog.defaultValue ?? "");
  }, [dialog]);

  useEffect(() => {
    if (dialog?.kind !== "scenario") {
      setCustomScenarioMode(false);
      setCustomScenarioText("");
    }
  }, [dialog]);

  useEffect(() => {
    if (dialog?.kind !== "prompt") return;

    const timer = window.setTimeout(() => {
      promptInputRef.current?.focus();
      promptInputRef.current?.select();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [dialog]);

  // Keep the last dialog on screen while Modal plays its exit animation, then Modal unmounts itself.
  const [shown, setShown] = useState(dialog);
  if (dialog && dialog !== shown) setShown(dialog);
  if (!shown) return null;

  const confirmToneClass =
    shown.tone === "destructive"
      ? "mari-chrome-control--danger border font-semibold"
      : shown.tone === "accent"
        ? "mari-chrome-control mari-chrome-control--primary"
        : "bg-[var(--primary)] text-white hover:bg-[var(--primary)]/85";
  const chatControlClass = shown.chatStyle ? "mari-chat-style-control" : "";

  return (
    // chatFloatingPanel: app dialogs are topmost confirmations — clicking them
    // must never register as an outside click that closes a chat drawer (and
    // unmounts the very modal whose dirty-draft guard opened the dialog).
    // App dialogs also open above the UI Editor and other overlays.
    <Modal
      open={dialog !== null}
      onClose={dismissActiveDialog}
      title={getDialogTitle(shown.kind, localizeUi, shown.title)}
      width={shown.kind === "scenario" ? "max-w-2xl" : "max-w-sm"}
      testId={shown.testId}
      chatFloatingPanel
      layer="app-dialog"
      pullToClose={false}
      closeButtonClassName="max-sm:hidden"
      panelClassName={shown.chatStyle ? "mari-chat-style-surface mari-chat-action-panel" : undefined}
    >
      <div className="space-y-4">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--foreground)]">
          {shown.message}
        </p>

        {shown.kind === "prompt" && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              resolveActiveDialog(promptValue);
            }}
          >
            {shown.previewImageUrl && (
              <div className="flex justify-center">
                <img
                  src={shown.previewImageUrl}
                  alt={localizeUi("settings.notifications.customSound.actions.preview")}
                  className="max-h-24 max-w-[8rem] rounded-md object-contain ring-1 ring-[var(--border)]"
                />
              </div>
            )}
            <input
              ref={promptInputRef}
              data-testid="app-dialog-prompt-input"
              value={promptValue}
              onChange={(event) => setPromptValue(event.target.value)}
              placeholder={shown.placeholder}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--foreground)] outline-none max-sm:text-base transition-colors focus:border-[var(--primary)]"
            />
            <div className="flex flex-row-reverse items-center justify-start gap-2 max-sm:flex-col max-sm:items-stretch">
              <button
                type="submit"
                data-testid="app-dialog-confirm-button"
                className={`rounded-lg px-3 py-2 max-sm:py-3 text-sm font-medium transition-colors ${confirmToneClass}`}
              >
                {shown.confirmLabel ?? "Confirm"}
              </button>
              <button
                type="button"
                data-testid="app-dialog-cancel-button"
                onClick={dismissActiveDialog}
                className="rounded-lg px-3 py-2 max-sm:py-3 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              >
                {shown.cancelLabel ?? "Cancel"}
              </button>
            </div>
          </form>
        )}

        {shown.kind === "confirm" && (
          <div className="space-y-4">
            {shown.option && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-[var(--foreground)] sm:min-h-7">
                <Checkbox checked={optionChecked} onChange={(event) => setOptionChecked(event.target.checked)} />
                <span className="min-w-0 flex-1">{shown.option.label}</span>
              </label>
            )}
            <div className="flex flex-row-reverse items-center justify-start gap-2 max-sm:flex-col max-sm:items-stretch">
              <button
                type="button"
                data-testid="app-dialog-confirm-button"
                onClick={() => resolveActiveDialog(shown.option ? { option: optionChecked } : true)}
                className={`rounded-lg px-3 py-2 max-sm:py-3 text-sm font-medium transition-colors ${confirmToneClass} ${chatControlClass}`}
              >
                {shown.confirmLabel ?? "Confirm"}
              </button>
              <button
                type="button"
                data-autofocus
                data-testid="app-dialog-cancel-button"
                onClick={dismissActiveDialog}
                className={`rounded-lg px-3 py-2 max-sm:py-3 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] ${chatControlClass}`}
              >
                {shown.cancelLabel ?? "Cancel"}
              </button>
            </div>
          </div>
        )}

        {shown.kind === "alert" && (
          <div className="flex items-center justify-end max-sm:flex-col max-sm:items-stretch">
            <button
              type="button"
              onClick={() => resolveActiveDialog(undefined)}
              className={`rounded-lg px-3 py-2 max-sm:py-3 text-sm font-medium transition-colors ${confirmToneClass}`}
            >
              {shown.confirmLabel ?? "OK"}
            </button>
          </div>
        )}

        {shown.kind === "choice" && (
          <div className="space-y-2">
            <div className="max-h-[50vh] space-y-2 overflow-y-auto">
              {shown.choices.map((choice, i) =>
                choice.avatar ? (
                  <button
                    key={choice.key}
                    type="button"
                    onClick={() => resolveActiveDialog(choice.key)}
                    className="flex w-full items-center gap-3 rounded-lg border border-[var(--border)] px-3 py-2 text-left text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
                  >
                    <Avatar
                      src={choice.avatar.url}
                      crop={choice.avatar.crop}
                      size="xl"
                      loading="lazy"
                      fallbackFrameClassName="bg-[var(--accent)]"
                      fallbackClassName="text-xs font-bold"
                      fallback={choice.label[0]}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{choice.label}</span>
                      {choice.description && (
                        <span className="block truncate text-xs italic text-[var(--muted-foreground)]">
                          {choice.description}
                        </span>
                      )}
                    </span>
                  </button>
                ) : (
                  <button
                    key={choice.key}
                    type="button"
                    onClick={() => resolveActiveDialog(choice.key)}
                    className={`w-full rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      choice.tone === "destructive"
                        ? "mari-chrome-control--danger border font-semibold"
                        : choice.tone === "accent"
                          ? "mari-chrome-control mari-chrome-control--primary"
                          : i === 0 && !shown.choices.some((c) => c.tone)
                            ? "bg-[var(--primary)] text-white hover:bg-[var(--primary)]/85"
                            : "ring-1 ring-[var(--border)] text-[var(--foreground)] hover:bg-[var(--accent)]"
                    }`}
                  >
                    {choice.label}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              onClick={dismissActiveDialog}
              className="w-full rounded-lg px-3 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              {shown.cancelLabel ?? "Cancel"}
            </button>
          </div>
        )}

        {shown.kind === "scenario" && !customScenarioMode && (
          <div className="space-y-3">
            <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
              {/* Static first card — always the default, AI-improvised opening.
                  There is no "None"/empty scenario state anymore; dismissing
                  the dialog resolves to this same key (see resolveFallback in
                  lib/app-dialogs.ts). */}
              {[{ key: SURPRISE_ME_CHOICE_KEY, title: "", imagePath: null, avatarCrop: null }, ...shown.scenarios].map(
                (scenario) => {
                  const isSurpriseMe = scenario.key === SURPRISE_ME_CHOICE_KEY;
                  return (
                    <button
                      key={scenario.key}
                      type="button"
                      data-testid={
                        isSurpriseMe ? "app-dialog-scenario-surprise-me" : `app-dialog-scenario-${scenario.key}`
                      }
                      onClick={() => resolveActiveDialog(scenario.key)}
                      className={`group relative aspect-square overflow-hidden rounded-xl border border-[var(--border)] text-left transition-transform hover:-translate-y-0.5 hover:shadow-lg ${
                        isSurpriseMe ? "bg-gradient-to-br from-slate-900 via-violet-950 to-slate-900" : ""
                      }`}
                    >
                      {isSurpriseMe && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-white/15 px-1.5 py-0.5 text-[0.5625rem] font-semibold uppercase tracking-wide text-white/90 backdrop-blur-sm">
                          {localizeUi("storyBundles.scenarioSurpriseMeBadge", "Default")}
                        </span>
                      )}
                      {isSurpriseMe ? (
                        <div className="flex h-full w-full items-center justify-center text-violet-200">
                          <Dices size="1.75rem" />
                        </div>
                      ) : scenario.imagePath ? (
                        <img
                          src={scenario.imagePath}
                          alt=""
                          className="h-full w-full object-cover"
                          style={getAvatarCropStyle(normalizeAvatarCrop(scenario.avatarCrop))}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--primary)]/25 to-[var(--primary)]/5 text-[var(--muted-foreground)]">
                          <BookOpen size="1.5rem" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 pb-2 pt-6">
                        <span className="line-clamp-2 text-xs font-semibold text-white drop-shadow">
                          {isSurpriseMe ? localizeUi("storyBundles.scenarioSurpriseMe", "Surprise Me") : scenario.title}
                        </span>
                      </div>
                    </button>
                  );
                },
              )}
            </div>
            {shown.allowCustomScenario && (
              <button
                type="button"
                data-testid="app-dialog-custom-scenario-button"
                onClick={() => setCustomScenarioMode(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:border-[var(--ring)] hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
              >
                <Sparkles size="0.875rem" />
                {shown.customScenarioLabel ?? "Custom Scenario"}
              </button>
            )}
            <button
              type="button"
              data-testid="app-dialog-scenario-cancel-button"
              onClick={dismissActiveDialog}
              className="w-full rounded-lg px-3 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              {shown.cancelLabel ?? "Cancel"}
            </button>
          </div>
        )}

        {shown.kind === "scenario" && customScenarioMode && (
          <div className="space-y-3">
            <textarea
              data-testid="app-dialog-custom-scenario-input"
              value={customScenarioText}
              onChange={(event) => setCustomScenarioText(event.target.value)}
              placeholder={shown.customScenarioPlaceholder ?? "Describe how the story should begin…"}
              rows={5}
              autoFocus
              className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="app-dialog-custom-scenario-back-button"
                onClick={() => setCustomScenarioMode(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              >
                {shown.cancelLabel ?? "Cancel"}
              </button>
              <button
                type="button"
                data-testid="app-dialog-custom-scenario-confirm-button"
                disabled={!customScenarioText.trim()}
                onClick={() => resolveActiveDialog(`${CUSTOM_SCENARIO_CHOICE_PREFIX}${customScenarioText.trim()}`)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${confirmToneClass}`}
              >
                {shown.customScenarioConfirmLabel ?? "Start Scenario"}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
