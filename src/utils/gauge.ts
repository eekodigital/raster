import { clamp } from "./chart-math.js";
import { warnDev } from "./data.js";
import { GAUGE_LABELS } from "./gauge-labels.js";
import type { ChartLabelOverrides } from "./labels.js";
import { numberFormatter } from "./number-format.js";

/** The labels a gauge takes. */
export type GaugeLabels = Pick<ChartLabelOverrides, "locale" | "noData" | "gaugeValue">;

/**
 * What a gauge shows, worked out from its props. `who` names it in development warnings
 * (`Gauge: "Score"`). A value that isn't a finite number is missing: the gauge is then not a
 * meter, and says `labels.noData`. A scale that isn't one (`min` not below `max`) is an author
 * error: it isn't a meter either, but the value is real, so it is still named and shown.
 */
export function gaugeState(
  who: string,
  value: number,
  min: number,
  max: number,
  formatValue: ((value: number) => string) | undefined,
  overrides: GaugeLabels | undefined,
) {
  // Only what a gauge says, not `resolveLabels`: that would bundle every label. A label left
  // `undefined` keeps its default, and `locale: undefined` means "en", as in 4.1, not the runtime's
  // locale, which could differ between the server and the browser.
  const labels = {
    noData: overrides?.noData ?? GAUGE_LABELS.noData,
    gaugeValue: overrides?.gaugeValue ?? GAUGE_LABELS.gaugeValue,
  };
  const n = numberFormatter(overrides?.locale ?? GAUGE_LABELS.locale);
  const hasValue = typeof value === "number" && Number.isFinite(value);
  const scaled = Number.isFinite(min) && Number.isFinite(max) && min < max;
  const usable = hasValue && scaled;
  const format = formatValue ?? n;
  if (hasValue && !scaled)
    warnDev(
      `${who} has min ${min} and max ${max}; min must be below max, so it is not drawn as a meter.`,
    );
  else if (usable && (value < min || value > max))
    warnDev(
      `${who} is ${value}; the scale is ${min} to ${max}, so it is drawn pinned at ${value < min ? min : max}.`,
    );
  return {
    usable,
    /** The value held to the scale, for `aria-valuenow` and the drawing. */
    pinned: usable ? clamp(value, min, max) : 0,
    /** The visible text, and the name of a gauge that isn't a meter: the formatted real value ("60"), also when pinned, or `noData` when there is none. */
    valueText: hasValue ? format(value) : labels.noData,
    /** The spoken text for `aria-valuetext` ("60 of 100"), or `noData`. */
    text: usable
      ? labels.gaugeValue(
          { value: format(value), min: format(min), max: format(max), fromZero: min === 0 },
          n,
        )
      : labels.noData,
  };
}
