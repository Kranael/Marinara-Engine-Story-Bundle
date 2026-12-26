// ──────────────────────────────────────────────
// GM "Start Adventure" wizard — Click 2 of the Start Adventure flow
// ──────────────────────────────────────────────
// Single modal, two steps (Persona, then Scenario), mirroring the visual
// language of the native chat setup wizards (dot stepper, Next/Back footer,
// Start button only on the final step) instead of stacking two separate
// modals. The X close button is always present and always cancels, at any
// step — same for the Persona step's "Cancel" button. The Scenario step's
// "Back" button only returns to Persona, it never cancels. A bundle with no
// saved scenarios has just the one Persona step, whose primary button is
// "Start Adventure" directly (nothing to pick, "Surprise Me" is implicit).
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, ChevronRight, Dices, Sparkles } from "lucide-react";
import { normalizeAvatarCrop, type StoryBundle } from "@marinara-engine/shared";
import { Modal } from "../ui/Modal";
import { StoryBundlePersonaStep } from "./StoryBundlePersonaStep";
import { usePersonaChoice } from "../../lib/last-persona";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { CUSTOM_SCENARIO_CHOICE_PREFIX, SURPRISE_ME_CHOICE_KEY } from "../../lib/app-dialogs";
import {
  buildGameStartOpeningGuideOverride,
  DIRECT_INJECT_STEP_INDEX,
  DIRECT_INJECT_STEP_ORDER,
  type DirectInjectStep,
} from "../../lib/story-bundle-gm-direct-inject";

export interface StoryBundleGmStartModalProps {
  bundle: StoryBundle | null;
  isConfirming: boolean;
  /** Which DirectInject step is in flight — drives the progress bar while confirming. */
  step: DirectInjectStep | null;
  onConfirm: (personaId: string | null, openingGuideOverride: string | null) => void;
  onCancel: () => void;
}

type WizardStep = "persona" | "scenario";

export function StoryBundleGmStartModal({
  bundle,
  isConfirming,
  step,
  onConfirm,
  onCancel,
}: StoryBundleGmStartModalProps) {
  const { t } = useTranslation();
  const { personas, lastPlayedId } = usePersonaChoice();
  const [chosenPersonaId, setChosenPersonaId] = useState<string | null>(null);
  const selectedPersonaId = chosenPersonaId ?? lastPlayedId;
  const scenarios = bundle?.scenarios ?? [];
  const hasScenarios = scenarios.length > 0;

  const [wizardStep, setWizardStep] = useState<WizardStep>("persona");
  const [customScenarioMode, setCustomScenarioMode] = useState(false);
  const [customScenarioText, setCustomScenarioText] = useState("");

  // Reset every per-bundle draft whenever a new bundle is queued (Click 1).
  useEffect(() => {
    setChosenPersonaId(null);
    setWizardStep("persona");
    setCustomScenarioMode(false);
    setCustomScenarioText("");
  }, [bundle?.id]);

  // The world-setup step is the only unbounded, AI-driven one — its percentage
  // never moves, so a ticking elapsed-seconds counter is what actually shows
  // it's still working (same convention GameSetupWizard uses for its own
  // world-generation wait).
  const [worldSetupElapsedSeconds, setWorldSetupElapsedSeconds] = useState(0);
  useEffect(() => {
    if (step !== "world-setup") {
      setWorldSetupElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const updateElapsed = () => setWorldSetupElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    updateElapsed();
    const interval = window.setInterval(updateElapsed, 1_000);
    return () => window.clearInterval(interval);
  }, [step]);

  const stepLabels: Record<DirectInjectStep, string> = {
    creating: t("storyBundles.gmStepCreating", "Creating game session…"),
    tagging: t("storyBundles.gmStepTagging", "Applying story bundle settings…"),
    "world-setup": t("storyBundles.gmStepWorldSetup", "Generating the world…"),
    done: t("storyBundles.gmStepDone", "Ready!"),
  };
  // Friendly, human-readable description of what each step is doing under the
  // hood — shown on the right of the progress row instead of a raw percentage.
  const stepDescriptions: Record<DirectInjectStep, string> = {
    creating: t("storyBundles.gmStepCreatingDesc", "Setting up your game and chat…"),
    tagging: t("storyBundles.gmStepTaggingDesc", "Linking characters, lorebooks and assets…"),
    "world-setup": t("storyBundles.gmStepWorldSetupDesc", "Writing the world, NPCs and opening scene…"),
    done: t("storyBundles.gmStepDoneDesc", "Opening your adventure…"),
  };
  const stepIndex = step ? DIRECT_INJECT_STEP_INDEX[step] : 0;
  const stepTotal = DIRECT_INJECT_STEP_ORDER.length;

  /** Resolves a scenario grid choice (a scenario id, Surprise Me, or custom text) into the final commit. */
  const finalize = (choiceKey: string) => {
    let openingGuideOverride: string | null = null;
    if (choiceKey.startsWith(CUSTOM_SCENARIO_CHOICE_PREFIX)) {
      openingGuideOverride = buildGameStartOpeningGuideOverride(
        choiceKey.slice(CUSTOM_SCENARIO_CHOICE_PREFIX.length).trim(),
      );
    } else if (choiceKey !== SURPRISE_ME_CHOICE_KEY) {
      const picked = scenarios.find((s) => s.id === choiceKey);
      if (picked) openingGuideOverride = buildGameStartOpeningGuideOverride(picked.openingMessage);
    }
    onConfirm(selectedPersonaId, openingGuideOverride);
  };

  const wizardSteps: WizardStep[] = hasScenarios ? ["persona", "scenario"] : ["persona"];
  const wizardStepIndex = wizardSteps.indexOf(wizardStep);

  return (
    <Modal
      open={!!bundle}
      onClose={onCancel}
      title={t("storyBundles.startAdventure", "Start Adventure")}
      width={wizardStep === "scenario" ? "max-w-2xl" : "max-w-sm"}
      testId="story-bundle-gm-start-modal"
      closeDisabled={isConfirming}
    >
      <div className="flex flex-col gap-3 p-4">
        {wizardStep === "persona" ? (
          <>
            <StoryBundlePersonaStep
              personas={personas}
              selectedId={selectedPersonaId}
              onSelect={setChosenPersonaId}
              disabled={isConfirming}
              optionTestId="story-bundle-persona-picker-option"
            />
          </>
        ) : customScenarioMode ? (
          <>
            <div>
              <h4 className="text-sm font-semibold text-[var(--foreground)]">
                {t("storyBundles.customScenario", "Custom Scenario")}
              </h4>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                {t("storyBundles.customScenarioPlaceholder", "Describe how the story should begin…")}
              </p>
            </div>
            <textarea
              data-testid="story-bundle-gm-custom-scenario-input"
              value={customScenarioText}
              onChange={(event) => setCustomScenarioText(event.target.value)}
              placeholder={t("storyBundles.customScenarioPlaceholder", "Describe how the story should begin…")}
              rows={5}
              autoFocus
              disabled={isConfirming}
              className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)] disabled:opacity-60"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="story-bundle-gm-custom-scenario-back"
                onClick={() => setCustomScenarioMode(false)}
                disabled={isConfirming}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("storyBundles.cancel", "Cancel")}
              </button>
              <button
                type="button"
                data-testid="story-bundle-gm-custom-scenario-confirm"
                disabled={isConfirming || !customScenarioText.trim()}
                onClick={() => finalize(`${CUSTOM_SCENARIO_CHOICE_PREFIX}${customScenarioText.trim()}`)}
                className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("storyBundles.customScenarioStart", "Start Scenario")}
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h4 className="text-sm font-semibold text-[var(--foreground)]">
                {t("storyBundles.scenarioPickTitle", "Choose a Scenario")}
              </h4>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                {t("storyBundles.scenarioPickMessage", "Select a scenario to use as the first message.")}
              </p>
            </div>

            <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
              {/* Static first card — always the default, AI-improvised opening. */}
              {[{ id: SURPRISE_ME_CHOICE_KEY, title: "", imagePath: null, avatarCrop: null }, ...scenarios].map(
                (scenario) => {
                  const isSurpriseMe = scenario.id === SURPRISE_ME_CHOICE_KEY;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      data-testid={
                        isSurpriseMe
                          ? "story-bundle-gm-scenario-surprise-me"
                          : `story-bundle-gm-scenario-${scenario.id}`
                      }
                      onClick={() => finalize(scenario.id)}
                      disabled={isConfirming}
                      className={cn(
                        "group relative aspect-square overflow-hidden rounded-xl border border-[var(--border)] text-left transition-transform hover:-translate-y-0.5 hover:shadow-lg disabled:pointer-events-none disabled:opacity-60",
                        isSurpriseMe && "bg-gradient-to-br from-slate-900 via-violet-950 to-slate-900",
                      )}
                    >
                      {isSurpriseMe && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-white/15 px-1.5 py-0.5 text-[0.5625rem] font-semibold uppercase tracking-wide text-white/90 backdrop-blur-sm">
                          {t("storyBundles.scenarioSurpriseMeBadge", "Default")}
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
                          {isSurpriseMe ? t("storyBundles.scenarioSurpriseMe", "Surprise Me") : scenario.title}
                        </span>
                      </div>
                    </button>
                  );
                },
              )}
            </div>

            <button
              type="button"
              data-testid="story-bundle-gm-custom-scenario-button"
              onClick={() => setCustomScenarioMode(true)}
              disabled={isConfirming}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:border-[var(--ring)] hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles size="0.875rem" />
              {t("storyBundles.customScenario", "Custom Scenario")}
            </button>
          </>
        )}

        {isConfirming && step ? (
          <div className="space-y-1.5 border-t border-[var(--border)]/70 pt-3">
            <div className="flex items-center justify-between gap-2 text-[0.6875rem] font-medium text-[var(--foreground)]">
              <span role="status" aria-live="polite">
                {stepLabels[step]}
              </span>
              <span className="shrink-0 tabular-nums text-[var(--muted-foreground)]">
                {t("storyBundles.gmStepCounter", "Step {{current}}/{{total}}", {
                  current: stepIndex,
                  total: stepTotal,
                })}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
              <span aria-live="polite">{stepDescriptions[step]}</span>
              {step === "world-setup" && (
                <span className="shrink-0 tabular-nums">
                  {t("storyBundles.gmElapsedSeconds", "{{count}}s", { count: worldSetupElapsedSeconds })}
                </span>
              )}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
              <div
                role="progressbar"
                aria-valuenow={stepIndex}
                aria-valuemin={1}
                aria-valuemax={stepTotal}
                aria-label={stepLabels[step]}
                className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                style={{ width: `${(stepIndex / stepTotal) * 100}%` }}
              />
            </div>
          </div>
        ) : (
          !customScenarioMode && (
            <div className="flex flex-col gap-2 border-t border-[var(--border)]/70 pt-3">
              {wizardSteps.length > 1 && (
                <div className="flex items-center justify-center gap-1.5">
                  {wizardSteps.map((s, i) => (
                    <span
                      key={s}
                      className={cn(
                        "h-1.5 rounded-full transition-all duration-300",
                        i === wizardStepIndex
                          ? "w-5 bg-[var(--primary)]"
                          : i < wizardStepIndex
                            ? "w-3 bg-[var(--primary)]/45"
                            : "w-1.5 bg-[var(--muted-foreground)]/25",
                      )}
                    />
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid={
                    wizardStep === "persona" ? "story-bundle-gm-wizard-cancel" : "story-bundle-gm-wizard-back"
                  }
                  onClick={() => (wizardStep === "persona" ? onCancel() : setWizardStep("persona"))}
                  className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                >
                  {wizardStep === "persona"
                    ? t("storyBundles.cancel", "Cancel")
                    : t("ui.noodle.noodlerframe.back", "Back")}
                </button>
                {wizardStep === "persona" && hasScenarios ? (
                  <button
                    type="button"
                    data-testid="story-bundle-gm-wizard-next"
                    onClick={() => setWizardStep("scenario")}
                    className="flex items-center justify-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90"
                  >
                    {t("onboarding.actions.next", "Next")}
                    <ChevronRight size="0.8125rem" />
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="story-bundle-persona-picker-confirm"
                    onClick={() => finalize(SURPRISE_ME_CHOICE_KEY)}
                    className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90"
                  >
                    {t("storyBundles.startAdventure", "Start Adventure")}
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </Modal>
  );
}
