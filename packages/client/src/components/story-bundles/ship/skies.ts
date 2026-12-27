/** Day, evening and night: the same light as over the harbour of the library, so that ship and harbour belong together. */
import { lerp, mix } from "./brush";

export type Daytime = "day" | "evening" | "night";
type Colors = Record<
  | "top"
  | "mid"
  | "low"
  | "sea"
  | "deep"
  | "far"
  | "land"
  | "wall"
  | "wood"
  | "roof"
  | "stone"
  | "dark"
  | "cloud"
  | "glow",
  string
>;
export type Sky = Colors & { lamp: number; star: number; sunk: number; moon: number };

export const SKIES: Record<Daytime, Sky> = {
  day: {
    top: "#3f8fc9",
    mid: "#8cc7e2",
    low: "#fbe6c0",
    sea: "#2f86a6",
    deep: "#174a6c",
    far: "#7fa9c0",
    land: "#4a6480",
    wall: "#d9c3a0",
    wood: "#8c6046",
    roof: "#b3563f",
    stone: "#8d8a8c",
    dark: "#3a3f55",
    cloud: "#ffffff",
    glow: "#fff1c9",
    lamp: 0,
    star: 0,
    sunk: 0,
    moon: 0,
  },
  evening: {
    top: "#1f2c66",
    mid: "#6d5b9c",
    low: "#ff9f7a",
    sea: "#4a5b96",
    deep: "#17204c",
    far: "#6a5c92",
    land: "#3d3b70",
    wall: "#7a6590",
    wood: "#4b3a63",
    roof: "#6d3a5d",
    stone: "#54507c",
    dark: "#1d1f45",
    cloud: "#f0a3a0",
    glow: "#ffd9a0",
    lamp: 1,
    star: 0.35,
    sunk: 1,
    moon: 0,
  },
  night: {
    top: "#070d26",
    mid: "#162453",
    low: "#3b568f",
    sea: "#1c3262",
    deep: "#080f2a",
    far: "#1f3160",
    land: "#17224a",
    wall: "#2f3a68",
    wood: "#222b52",
    roof: "#2b2750",
    stone: "#29345f",
    dark: "#0a1130",
    cloud: "#3c5287",
    glow: "#e8efff",
    lamp: 1,
    star: 1,
    sunk: 0,
    moon: 1,
  },
};
/** The light between two times of day. */
export function blend(from: Sky, to: Sky, part: number): Sky {
  const result = { ...to };
  for (const key of Object.keys(to) as (keyof Sky)[]) {
    const [a, b] = [from[key], to[key]];
    Object.assign(result, {
      [key]: typeof a === "number" || typeof b === "number" ? lerp(Number(a), Number(b), part) : mix(a, b, part),
    });
  }
  return result;
}
