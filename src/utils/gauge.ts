import { clamp } from "./chart-math.js";
import { numberFormatter, resolveLabels } from "./labels.js";
import type { ChartLabelOverrides } from "./labels.js";

/** The labels a gauge takes. */
export type GaugeLabels = Pick<ChartLabelOverrides, "locale" | "noData" | "gaugeValue">;

/**
 * What a gauge shows, worked out from its props. A value that isn't a finite
 * number, or a scale that isn't (`min` below `max`), is no usable value: the
 * gauge is then not a meter, and `valueText` and `text` are `labels.noData`.
 */
export function gaugeState(
  value: number,
  min: number,
  max: number,
  formatValue: ((value: number) => string) | undefined,
  overrides: GaugeLabels | undefined,
) {
  const labels = resolveLabels(overrides);
  const n = numberFormatter(labels.locale);
  const usable =
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isFinite(min) &&
    Number.isFinite(max) &&
    min < max;
  const format = formatValue ?? n;
  return {
    usable,
    noData: labels.noData,
    /** The value held to the scale, for `aria-valuenow` and the drawing. */
    pinned: usable ? clamp(value, min, max) : 0,
    /** The visible text: the formatted real value ("60"), also when pinned, or `noData`. */
    valueText: usable ? format(value) : labels.noData,
    /** The spoken text for `aria-valuetext` ("60 of 100"), or `noData`. */
    text: usable
      ? labels.gaugeValue(
          { value: format(value), min: format(min), max: format(max), fromZero: min === 0 },
          n,
        )
      : labels.noData,
  };
}
