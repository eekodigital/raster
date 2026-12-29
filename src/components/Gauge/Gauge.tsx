import { useId } from "react";
import { fraction } from "../../utils/chart-math.js";
import { cn } from "../../utils/cn.js";
import { gaugeState } from "../../utils/gauge.js";
import type { GaugeLabels } from "../../utils/gauge.js";
import { seriesColor } from "../../utils/palette.js";
import { useRootRef } from "../../utils/use-merged-ref.js";

import { useContainerWidth } from "../../utils/use-container-width.js";

export type GaugeProps = {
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
  /** Visible title, below the ring and wrapped in full; also the meter's accessible name. */
  title: string;
  color?: string;
  trackColor?: string;
  /** The ring's fixed diameter in px; the title sits below it, so the gauge is taller. Omit to fill the container's width. */
  size?: number;
  thickness?: number;
  /** Formats the value in the visible text, and the value, `min` and `max` in `aria-valuetext`. Default: `Intl.NumberFormat(labels.locale)`. */
  formatValue?: (value: number) => string;
  /** `locale`, `noData` and `gaugeValue` ("60 of 100", for `aria-valuetext`), as for the other charts. */
  labels?: GaugeLabels;
  /** The chart's root element, e.g. for `exportSVG` from `@eekodigital/raster/export`. */
  ref?: React.Ref<HTMLDivElement>;
  className?: string;
};

export function Gauge({
  value,
  min = 0,
  max,
  title,
  color = seriesColor(0),
  trackColor = "var(--raster-grid, currentColor)",
  size: sizeProp,
  thickness = 10,
  formatValue,
  labels,
  ref,
  className,
}: GaugeProps) {
  const { containerRef, rootRef } = useRootRef<HTMLDivElement>(ref);
  const measured = useContainerWidth(containerRef, 120);
  const size = sizeProp ?? measured;
  const labelId = useId();

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const { usable, pinned, text, valueText } = gaugeState(
    `Gauge: "${title}"`,
    value,
    min,
    max,
    formatValue,
    labels,
  );
  const offset = circumference * (1 - fraction(pinned, min, max));
  const c = size / 2;
  // The centre text sits in a square inscribed in the inner circle (the ring's inside edge), then
  // shrunk to 85% so there is clear space from the ring: side = inner diameter / sqrt(2) * 0.85.
  const inner = Math.max(size - 2 * thickness, 0);
  const box = (inner / Math.SQRT2) * 0.85;
  const boxStart = c - box / 2;
  // Only the value is inside the ring, so it can use the inner space. It is bold, about 0.6em a
  // character: shrink it so the longest text fits the box's width, but not below 11px. Text that
  // can't fit at the floor overflows the box sideways (the foreignObject doesn't clip it) rather
  // than becoming unreadable. The title sits below the ring, at a size from the ring's diameter,
  // not below 10px.
  const valueSize = Math.max(
    11,
    Math.min(inner * 0.4, box / (Math.max(valueText.length, 3) * 0.6)),
  );
  const titleSize = Math.max(10, Math.min(size * 0.1, 16));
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
    <div
      ref={rootRef}
      className={cn("raster-gauge", className)}
      // The sizes are custom properties, as LinearGauge's --gauge-pct is, so a font-size rule of the
      // author's on .raster-gauge__value or __label still wins.
      style={
        {
          ...(sizeProp ? { width: sizeProp } : undefined),
          "--gauge-value-size": `${valueSize}px`,
          "--gauge-label-size": `${titleSize}px`,
        } as React.CSSProperties
      }
      {...aria}
      data-chart-container
    >
      <svg
        data-raster-chart=""
        className="raster-gauge__svg"
        width="100%"
        viewBox={`0 0 ${size} ${size}`}
      >
        <circle
          className="raster-gauge__track"
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={thickness}
        />
        {usable && (
          <circle
            className="raster-gauge__fill"
            cx={c}
            cy={c}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${c} ${c})`}
          />
        )}
        <foreignObject x={boxStart} y={boxStart} width={box} height={box}>
          <div className="raster-gauge__centre">
            <span className="raster-gauge__value">{valueText}</span>
          </div>
        </foreignObject>
      </svg>
      <div id={labelId} className="raster-gauge__label">
        {title}
      </div>
    </div>
  );
}
