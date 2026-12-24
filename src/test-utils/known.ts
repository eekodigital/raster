/**
 * Scenarios run once per kind of missing value (#186), with the kinds that
 * fail today marked as known failures of their issue. A known failure runs as
 * `it.fails`, so it flips when the fix lands: then drop it from `failing`.
 */
import { it } from "vite-plus/test";
import { MISSING_KINDS } from "./fixtures.js";

export type MissingKind = "null" | "undefined" | "NaN" | "Infinity" | "-Infinity";
export const ALL_KINDS: MissingKind[] = ["null", "undefined", "NaN", "Infinity", "-Infinity"];

export function eachMissing(
  title: string,
  known: { issue: string; failing: MissingKind[] } | undefined,
  fn: (missing: number, kind: MissingKind) => void | Promise<void>,
) {
  for (const { name, value } of MISSING_KINDS) {
    const kind = name as MissingKind;
    // Plain JavaScript can pass any of them where the types say number.
    const missing = value as number;
    if (known?.failing.includes(kind))
      it.fails(`${title} (${kind}): known, ${known!.issue}`, () => fn(missing, kind));
    else it(`${title} (${kind})`, () => fn(missing, kind));
  }
}
