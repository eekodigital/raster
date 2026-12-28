/** A value as data arrives: from an API or plain JavaScript it can be missing. */
export type Maybe = number | null | undefined;

/** Whether `v` is a present value: a finite number. `null`, `undefined`, `NaN` and `±Infinity` are missing. */
export const isPresent = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Warns in development only, and never in a production build. */
export function warnDev(message: string): void {
  if (process.env.NODE_ENV !== "production") console.warn(`[raster] ${message}`);
}

/**
 * A series as exactly `count` values: a missing value is `null`, a short
 * series is padded with `null`, and values beyond `count` (no category to sit
 * in) are ignored, with a development warning naming `what`. `places` is the
 * chart's word for them: "categories" for line and bar, "axes" for radar.
 */
export function normalise(
  data: readonly Maybe[] | undefined,
  count: number,
  what = "series",
  places = "categories",
) {
  const values = data ?? [];
  if (values.length > count) {
    const extra = values.length - count;
    warnDev(
      `${what} has ${values.length} values for ${count} ${places}: the extra ${extra} ${extra === 1 ? "is" : "are"} ignored.`,
    );
  }
  return Array.from({ length: count }, (_, i): number | null =>
    isPresent(values[i]) ? values[i] : null,
  );
}

/** The present values among `values`. */
export const presentOf = (values: readonly Maybe[]): number[] => values.filter(isPresent);

/** Smallest and largest present value, or `null` when there is none. A loop, not `Math.min(...values)`: spreading a long series overflows the call stack. */
export function domain(values: readonly Maybe[]): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values)
    if (isPresent(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  return lo <= hi ? [lo, hi] : null;
}
