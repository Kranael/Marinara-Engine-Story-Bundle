import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Daytime } from "../components/story-bundles/ship/skies";
import { readStoredText, removeStoredValue, writeStoredText } from "../lib/stored-settings";
import { useUIStore } from "./ui.store";

/** Which dark the Ship style shows. The light color scheme is its day, so scheme and time of day never disagree. */
type Dusk = Exclude<Daytime, "day">;

const useDuskStore = create<{ dusk: Dusk }>()(
  persist(() => ({ dusk: "evening" as Dusk }), {
    name: "marinara:ship:daytime",
    version: 1,
    storage: createJSONStorage(() => ({
      getItem: readStoredText,
      setItem: writeStoredText,
      removeItem: removeStoredValue,
    })),
  }),
);

// The colors of styles/themes/ship.css hang on the page itself.
const paint = ({ dusk }: { dusk: Dusk }) => {
  if (typeof document !== "undefined") document.documentElement.dataset.shipDusk = dusk;
};
useDuskStore.subscribe(paint);
paint(useDuskStore.getState());

export function useShipDaytime(): Daytime {
  const light = useUIStore((state) => state.theme === "light");
  const dusk = useDuskStore((state) => state.dusk);
  return light ? "day" : dusk;
}

export function setShipDaytime(value: Daytime): void {
  if (value !== "day") useDuskStore.setState({ dusk: value });
  useUIStore.getState().setTheme(value === "day" ? "light" : "dark");
}

export const useShipStyle = (): boolean => useUIStore((state) => state.visualTheme === "ship");
