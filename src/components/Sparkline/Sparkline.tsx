import { linearScale } from "../../utils/chart-math.js";
import { cn } from "../../utils/cn.js";
import { domain, isPresent } from "../../utils/data.js";
import { numberFormatter, resolveLabels, summarize } from "../../utils/labels.js";
import type { NumberFormat, ChartLabelOverrides } from "../../utils/labels.js";
import { seriesColor } from "../../utils/palette.js";
import { useRootRef } from "../../utils/use-merged-ref.js";

import { SR_ONLY_STYLE } from "../shared/ChartDataTable.js";

export type SparklineProps = {
  /**
   * The values. A missing one (`null`, `undefined`, `NaN` or `±Infinity`)
   * breaks the line. "First" and "last" in the summary are the first and last
   * present values; with one present value, a single point is drawn, and with
   * none the summary says "No data".
   */
  data: (number | null)[];
  /** What the values are. Not displayed; it leads the text summary. */
  title: string;
  /** Fixed width in px. Omit to fill the container's width. */
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
  /** Formats values in the summary. Default: `Intl.NumberFormat(labels.locale)`. */
  formatValue?: NumberFormat;
  labels?: ChartLabelOverrides;
  /** The chart's root element, e.g. for `exportSVG` from `@eekodigital/raster/export`. */
  ref?: React.Ref<HTMLSpanElement>;
  className?: string;
};

/**
 * Word-sized trend line. The drawing is decorative (`aria-hidden`); a
 * visually hidden text summary — title, range, first and last value — carries
 * the information instead of a data table.
 */
export function Sparkline({
  data,
  title,
  width,
  height = 24,
  color = seriesColor(0),
  fill = false,
  formatValue,
  labels: labelOverrides,
  ref,
  className,
}: SparklineProps) {
  const { rootRef } = useRootRef<HTMLSpanElement>(ref);

  const labels = resolveLabels(labelOverrides);
  const n = numberFormatter(labels.locale);
  const format = formatValue ?? n;

  // Drawn in a nominal box and stretched to the container
  // (preserveAspectRatio="none"); strokes don't scale.
  const w = width ?? 100;
  const padding = 2;
  const values = data.map((v) => (isPresent(v) ? v : null));
  const present = values.filter((v) => v !== null);
  const range = domain(present);
  const yScale = linearScale(range ?? [0, 1], [height - padding * 2, 0]);
  const x = (i: number) =>
    values.length < 2 ? w / 2 : padding + (i / (values.length - 1)) * (w - padding * 2);
  // Runs of present values: a missing one breaks the line.
  const runs: { x: number; y: number }[][] = [];
  let joined = false;
  values.forEach((v, i) => {
    if (v === null) joined = false;
    else {
      if (!joined) runs.push([]);
      runs[runs.length - 1].push({ x: x(i), y: padding + yScale(v) });
      joined = true;
    }
  });
  const base = height - padding;
  const areaPath = fill
    ? runs
        .filter((r) => r.length > 1)
        .map(
          (r) =>
            `M ${r.map((p) => `${p.x} ${p.y}`).join(" L ")} L ${r[r.length - 1].x} ${base} L ${r[0].x} ${base} Z`,
        )
        .join(" ")
    : undefined;

  const summary = summarize(
    {
      type: "sparkline",
      series: 1,
      points: present.length,
      missing: values.length - present.length,
      y: range ? [format(range[0]), format(range[1])] : undefined,
      first: present.length ? format(present[0]!) : undefined,
      last: present.length ? format(present[present.length - 1]!) : undefined,
    },
    labels,
    n,
  );

  return (
    <span
      ref={rootRef}
      className={cn("raster-sparkline", className)}
      style={{ width: width ?? "100%", height }}
      data-chart-container
    >
      <svg
        data-raster-chart=""
        width="100%"
        height="100%"
        viewBox={`0 0 ${w} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {areaPath && <path d={areaPath} fill={color} className="raster-sparkline__area" />}
        {runs.map((r, i) =>
          r.length > 1 ? (
            <polyline
              key={i}
              points={r.map((p) => `${p.x},${p.y}`).join(" ")}
              stroke={color}
              className="raster-sparkline__line"
            />
          ) : (
            // A run of one: a dot (a zero-length line with round caps).
            <line
              key={i}
              x1={r[0].x}
              x2={r[0].x}
              y1={r[0].y}
              y2={r[0].y}
              stroke={color}
              style={{ strokeWidth: 4 }}
              className="raster-sparkline__line"
            />
          ),
        )}
      </svg>
      <span className="raster-sr-only" style={SR_ONLY_STYLE}>
        {`${title}: ${summary}`}
      </span>
    </span>
  );
}
