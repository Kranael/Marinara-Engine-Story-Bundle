/**
 * True for upstream's own tests, which look for upstream's names (`app-names.ts`). Not in `build-flags.ts`, because many
 * Node regressions load client modules without Vite's `import.meta.env`; the environment counts there.
 */
export const UPSTREAM_NAMES =
  (import.meta.env?.VITE_MARINARA_UPSTREAM_NAMES ??
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      ?.VITE_MARINARA_UPSTREAM_NAMES) === "true";
