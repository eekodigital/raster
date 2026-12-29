import { useId } from "react";
import { cn } from "../../utils/cn.js";
import { gaugeState } from "../../utils/gauge.js";
import type { GaugeLabels } from "../../utils/gauge.js";
import { seriesColor } from "../../utils/palette.js";
import { fraction } from "../../utils/chart-math.js";

export type LinearGaugeProps = {
  /**
   * A finite number. Anything else (`null`, `NaN`, `±Infinity`) is missing: the gauge is then an
   * image named "{title}: No data", not a meter. A `min` that isn't below `max` is an author error:
   * an image named with the real value ("{title}: 60"), with a warning in development.
   * A finite value outside `min` to `max` is drawn pinned at the end; `aria-valuenow` is held to the
   * scale, and the real value is in `aria-valuetext`.
   */
  value: number;
  min?: number;
  max: number;
  /** Visible title; also the meter's accessible name. */
  title: string;
  color?: string;
  height?: number;
  /** Formats the value in the visible text, and the value, `min` and `max` in `aria-valuetext`. Default: `Intl.NumberFormat(labels.locale)`. */
  formatValue?: (value: number) => string;
  /** `locale`, `noData` and `gaugeValue` ("60 of 100"), as for the other charts. */
  labels?: GaugeLabels;
  /** Visible value text. Default: the formatted value ("60"). Overrides the visible text only; `aria-valuetext` keeps `labels.gaugeValue` ("60 of 100"). */
  formatLabel?: (value: number, max: number) => string;
  className?: string;
};

export function LinearGauge({
  value,
  min = 0,
  max,
  title,
  color = seriesColor(0),
  height = 8,
  formatValue,
  labels,
  formatLabel,
  className,
}: LinearGaugeProps) {
  const labelId = useId();
  const { usable, pinned, text, valueText } = gaugeState(
    `LinearGauge: "${title}"`,
    value,
    min,
    max,
    formatValue,
    labels,
  );
  const pct = `${fraction(pinned, min, max) * 100}%`;
  // Not a meter without a usable value: a meter needs aria-valuenow, and there is none to give.
  const aria = usable
    ? {
        role: "meter",
        "aria-labelledby": labelId,
        "aria-valuenow": pinned,
        "aria-valuemin": min,
        "aria-valuemax": max,
        "aria-valuetext": text,
      }
    : { role: "img", "aria-label": `${title}: ${valueText}` };
  return (
    <div className={cn("raster-linear-gauge", className)} {...aria}>
      <div className="raster-linear-gauge__header">
        <span id={labelId} className="raster-linear-gauge__label">
          {title}
        </span>
        <span className="raster-linear-gauge__value">
          {usable && formatLabel ? formatLabel(value, max) : valueText}
        </span>
      </div>
      <div className="raster-linear-gauge__track" style={{ height }}>
        {usable && (
          <div
            className="raster-linear-gauge__fill"
            style={{ width: pct, background: color, "--gauge-pct": pct } as React.CSSProperties}
          />
        )}
      </div>
    </div>
  );
}
