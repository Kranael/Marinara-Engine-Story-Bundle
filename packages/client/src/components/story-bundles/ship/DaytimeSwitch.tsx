import { Moon, Sun, Sunset } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { setShipDaytime, useShipDaytime } from "../../../stores/ship-daytime.store";

const TIMES = [
  ["day", Sun],
  ["evening", Sunset],
  ["night", Moon],
] as const;

export function DaytimeSwitch() {
  const { t } = useTranslation();
  const daytime = useShipDaytime();
  return (
    <div
      role="group"
      aria-label={t("storyBundles.ship.daytime")}
      className="inline-flex shrink-0 rounded-xl border border-[var(--border)] bg-[var(--card)]/85 p-0.5"
    >
      {TIMES.map(([value, Icon]) => (
        <button
          key={value}
          type="button"
          data-testid={`ship-daytime-${value}`}
          aria-label={t(`storyBundles.ship.daytime.${value}`)}
          title={t(`storyBundles.ship.daytime.${value}`)}
          aria-pressed={daytime === value}
          onClick={() => setShipDaytime(value)}
          className={cn(
            "inline-flex min-h-9 items-center rounded-[0.625rem] px-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
            daytime === value
              ? "bg-[var(--primary)]/20 text-[var(--foreground)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
          )}
        >
          <Icon size="0.9375rem" aria-hidden />
        </button>
      ))}
    </div>
  );
}
