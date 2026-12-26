// "Who are you?": the first step of every start from a Story Bundle. Lists all personas of the user.
import { Check, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PersonaOption } from "../../lib/last-persona";
import { cn } from "../../lib/utils";

export function StoryBundlePersonaStep({
  personas,
  selectedId,
  onSelect,
  disabled,
  optionTestId,
}: {
  personas: readonly PersonaOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled: boolean;
  /** Prefix of each option's test id. */
  optionTestId: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div>
        <h4 className="text-sm font-semibold text-[var(--foreground)]">
          {t("storyBundles.whoAreYouTitle", "Who are you?")}
        </h4>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          {t("storyBundles.whoAreYouHint", "Pick the persona you'll play as. Your last one is picked already.")}
        </p>
      </div>

      <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--card)] p-1.5">
        {personas.length === 0 && (
          <div className="py-4 text-center text-xs text-[var(--muted-foreground)]">
            {t("storyBundles.noPersonasAvailable", "No personas available.")}
          </div>
        )}
        {personas.map((persona) => {
          const selected = selectedId === persona.id;
          return (
            <button
              key={persona.id}
              type="button"
              data-testid={`${optionTestId}-${persona.id}`}
              onClick={() => onSelect(persona.id)}
              disabled={disabled}
              aria-pressed={selected}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60",
                selected ? "bg-[var(--primary)]/10 text-[var(--primary)]" : "hover:bg-[var(--accent)]",
              )}
            >
              {persona.avatarPath ? (
                <img
                  src={persona.avatarPath}
                  alt={persona.name}
                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                />
              ) : (
                <UserRound size="1.1rem" className="shrink-0 text-[var(--muted-foreground)]" />
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{persona.name}</span>
              {selected && <Check size="0.9rem" className="shrink-0" />}
            </button>
          );
        })}
      </div>
    </>
  );
}
