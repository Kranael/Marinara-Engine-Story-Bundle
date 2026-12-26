import { LayoutGrid, Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useHomeViewStore } from "../../stores/home-view.store";

/** Worlds or widgets on Home. Shown on both, so each is one press away. */
export function HomeViewSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const view = useHomeViewStore((state) => state.view);
  const setView = useHomeViewStore((state) => state.setView);
  return (
    <div
      role="group"
      aria-label={t("storyBundles.home.viewLabel")}
      className={cn(
        "inline-flex shrink-0 rounded-xl border border-[var(--border)] bg-[var(--card)]/85 p-0.5 text-xs font-semibold",
        className,
      )}
    >
      {(
        [
          ["worlds", Library],
          ["widgets", LayoutGrid],
        ] as const
      ).map(([value, Icon]) => (
        <button
          key={value}
          type="button"
          data-testid={`home-view-${value}`}
          aria-label={t(`storyBundles.home.viewName.${value}`)}
          aria-pressed={view === value}
          onClick={() => setView(value)}
          className={cn(
            "inline-flex min-h-9 items-center gap-1.5 rounded-[0.625rem] px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
            view === value
              ? "bg-[var(--primary)]/20 text-[var(--foreground)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
          )}
        >
          <Icon size="0.875rem" aria-hidden />
          {t(`storyBundles.home.view.${value}`)}
        </button>
      ))}
    </div>
  );
}
