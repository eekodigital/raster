import type { GaugeValueParts } from "./labels.js";
import type { NumberFormat } from "./number-format.js";

/**
 * The words a gauge uses, kept apart from the rest of `labels.ts` so a gauge bundles only these:
 * `DEFAULT_LABELS` is one object, which a bundler can't take apart. `DEFAULT_LABELS` reads them from
 * here, so there is one copy of each.
 */
export const GAUGE_LABELS = {
  locale: "en",
  noData: "No data",
  gaugeValue: ({ value, min, max, fromZero }: GaugeValueParts, _n?: NumberFormat) =>
    fromZero ? `${value} of ${max}` : `${value} on a scale of ${min} to ${max}`,
};
