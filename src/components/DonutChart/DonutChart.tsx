import { shareFormatter } from "../../utils/number-format.js";
import { fitInCircle, LINE_HEIGHT, pieAngles, strokeArcPath, sum } from "../../utils/chart-math.js";
import { cn } from "../../utils/cn.js";
import { domain, isPresent, presentOf, warnDev } from "../../utils/data.js";
import { markParts, type NumberFormat } from "../../utils/labels.js";

import { useContainerWidth } from "../../utils/use-container-width.js";
import { ALL_ARROW_KEYS, useRovingFocus } from "../../utils/use-roving-focus.js";
import { useSelection } from "../../utils/use-selection.js";
import { SvgChartFrame } from "../shared/ChartFrame.js";
import type { ChartFrameOptions } from "../shared/ChartFrame.js";
import { ChartLegend } from "../shared/ChartLegend.js";
import { markProps, useChart } from "../shared/use-chart.js";
import type { MarkClick } from "../shared/use-chart.js";

export type DonutDatum = {
  label: string;
  /**
   * A missing value (`null`, `undefined`, `NaN` or `±Infinity`) draws no segment and reads "No data".
   * A negative value is invalid: it is treated like a missing one, but reads its real value and
   * "cannot be drawn", with a warning in development.
   */
  value: number | null;
  color: string;
};

export type DonutChartProps = ChartFrameOptions & {
  data: DonutDatum[];
  /** Fixed diameter in px. Omit to fill the container's width. */
  size?: number;
  thickness?: number;
  /**
   * Centre content (HTML). When nothing is drawn, the chart's own text ("No data", "All values
   * are 0", "2 points cannot be drawn") follows it on a line of its own.
   */
  children?: React.ReactNode;
  showLegend?: boolean;
  /** Formats values in marks and the table. Default: `Intl.NumberFormat(labels.locale)`. */
  formatValue?: NumberFormat;
  /**
   * Called when a mark is clicked (or activated with Enter/Space), with its
   * index (as `onSelect` gives it), value and segment. Passing this (or
   * `onSelect`/`selectedIndex`) makes marks toggle buttons.
   */
  onMarkClick?: (mark: MarkClick<number, DonutDatum>) => void;
  selectedIndex?: number | null;
  onSelect?: (index: number | null) => void;
};

export function DonutChart({
  data: given,
  size: sizeProp,
  thickness = 24,
  children,
  showLegend = false,
  formatValue,
  onMarkClick,
  selectedIndex,
  onSelect,
  labels: labelOverrides,
  className,
  ...frame
}: DonutChartProps) {
  const { plotRef, labels, n, format, tableFormat, tooltip, describe } = useChart(
    labelOverrides,
    formatValue,
  );
  const selection = useSelection<number>(selectedIndex, onSelect, labels);
  const interactive = !!(onMarkClick || onSelect || selectedIndex !== undefined);
  const measured = useContainerWidth(plotRef, 160);
  const size = sizeProp ?? measured;

  const cx = size / 2;
  const outerRadius = size / 2 - 2; // room for the focus ring
  const midRadius = outerRadius - thickness / 2;

  // A negative value can't be a share: it is treated as missing (no segment, no share) but its
  // table row keeps the real value, with "cannot be drawn".
  const data = given;
  const negative = data.map((d) => isPresent(d.value) && d.value < 0);
  data.forEach((d, i) => {
    if (negative[i])
      warnDev(
        `DonutChart: "${d.label}" is ${d.value}; a donut cannot draw a negative value, so it is not drawn.`,
      );
  });
  // A missing value takes no share: shares are of the present total.
  const values = data.map((d, i) => (isPresent(d.value) && !negative[i] ? d.value : null));
  const present = presentOf(values);
  const total = sum(present);
  const angles = pieAngles(values.map((v) => v ?? 0));
  const percent = shareFormatter(labels.locale);
  const pct = (v: number) => percent(total > 0 ? v / total : 0);
  // The value cell gives the real value whenever there is one; the share cell says the state.
  const cellOf = (i: number) =>
    negative[i]
      ? tableFormat(data[i].value!)
      : values[i] === null
        ? labels.noData
        : tableFormat(values[i]!);
  // A value of exactly 0 has no segment: it isn't drawn or focusable, so the names' "of N" leaves it
  // out, but the summary counts it as a point. A tiny positive value is real data and keeps its true (hairline) angle.
  const visible = data.map((_, i) => i).filter((i) => values[i] !== null && values[i]! > 0);

  const cannotDraw = negative.filter(Boolean).length;
  // Every present value is 0: the ring is empty, which isn't the same as no data. Values that
  // cannot be drawn take precedence (their sentence is shown instead).
  const allZero = visible.length === 0 && present.length > 0 && cannotDraw === 0;
  // Nothing drawn, so the plot says why: values that cannot be drawn, all zeros, or no value at all.
  const state =
    visible.length > 0
      ? undefined
      : cannotDraw > 0
        ? labels.cannotDrawCount(cannotDraw, n)
        : allZero
          ? labels.allZero
          : labels.noData;
  // The room it has: the hole inside the empty ring, or the whole disc when no ring is drawn.
  const stateRoom = allZero ? outerRadius - thickness : outerRadius;
  const stateText = state && !children ? fitInCircle(state, stateRoom) : undefined;

  const activate = interactive
    ? (_: number, item: number) => {
        const i = visible[item];
        selection.toggle(i);
        onMarkClick?.({ index: i, value: values[i]!, datum: data[i] });
      }
    : undefined;

  const roving = useRovingFocus({
    counts: [visible.length],
    itemKeys: ALL_ARROW_KEYS,
    wrap: true,
    onActivate: activate,
  });

  // The points drawn: a zero is a value, so it counts, though it has no ring stop.
  const range = domain(present);
  const summary = describe({
    type: "donut",
    series: 1,
    points: present.length,
    missing: data.length - present.length - cannotDraw,
    cannotDraw,
    y: range ? [format(range[0]), format(range[1])] : undefined,
  });

  let sweepBefore = 0;
  // Touching segments are held about 2px apart at the ring's middle, so the surface between them
  // separates them (WCAG 1.4.11). A segment narrower than 1px is left whole, not trimmed away:
  // its neighbours' trimmed ends still leave it a gap each side.
  const gapAngle = visible.length > 1 && midRadius > 0 ? 2 / midRadius : 0;
  const arcOf = (start: number, end: number) => {
    const sweep = end - start;
    const kept = Math.max(sweep - gapAngle, Math.min(sweep, 1 / midRadius));
    const trim = (sweep - kept) / 2;
    return strokeArcPath(cx, cx, midRadius, start + trim, end - trim);
  };

  return (
    <SvgChartFrame
      {...frame}
      className={cn("raster-donut", className)}
      labels={labels}
      summary={summary}
      plotRef={plotRef}
      plotStyle={sizeProp ? { width: sizeProp, height: sizeProp } : { aspectRatio: "1" }}
      width={size}
      height={size}
      selection={selection}
      tooltip={tooltip}
      legend={
        showLegend && (
          <ChartLegend swatch="dot" items={data.map((d) => ({ label: d.label, color: d.color }))} />
        )
      }
      table={{
        caption: labels.tableCaption(frame.title),
        headers: [labels.categoryColumn, labels.valueColumn, labels.percentageColumn],
        rows: data.map((d, i) => ({
          key: i,
          cells: [
            d.label,
            cellOf(i),
            negative[i] ? labels.cannotDraw : values[i] === null ? labels.noData : pct(values[i]!),
          ],
        })),
      }}
    >
      {visible.map((i, item) => {
        const d = data[i];
        const v = values[i]!;
        const { start, end } = angles[i];
        const sweep = end - start;
        const delay = sweepBefore * 200;
        sweepBefore += sweep;
        const selected = selection.isSelected(i);

        return (
          <path
            key={i}
            className="raster-donut__segment"
            data-series={(i % 8) + 1}
            d={arcOf(start, end)}
            fill="none"
            stroke={d.color}
            strokeWidth={selected ? thickness + 4 : thickness}
            pathLength={1}
            style={
              {
                "--donut-duration": `${Math.max(sweep * 200, 100)}ms`,
                "--donut-delay": `${delay}ms`,
              } as React.CSSProperties
            }
            {...markProps({
              label: labels.mark(
                markParts({
                  x: d.label,
                  value: format(v),
                  share: pct(v),
                  index: item,
                  count: visible.length,
                }),
                n,
              ),
              row: 0,
              item,
              roving,
              tooltip,
              onActivate: activate,
              selected,
              dimmed: selection.selected !== null && !selected,
            })}
          />
        );
      })}

      {/* Every value is 0 (and none cannot be drawn): an empty ring in the track colour. */}
      {allZero && (
        <circle
          className="raster-donut__track"
          cx={cx}
          cy={cx}
          r={midRadius}
          fill="none"
          stroke="var(--raster-grid, color-mix(in srgb, currentColor 25%, transparent))"
          strokeWidth={thickness}
          aria-hidden="true"
        />
      )}

      {/* On its own, the state text is wrapped and sized to stay inside the hole (or the disc). */}
      {stateText && (
        <text
          x={cx}
          y={cx}
          dy={stateText.lines.length > 1 ? undefined : "0.35em"}
          textAnchor="middle"
          className="raster-chart__tick raster-chart__no-data"
          style={stateText.fontSize < 12 ? { fontSize: stateText.fontSize } : undefined}
        >
          {stateText.lines.length > 1
            ? stateText.lines.map((line, i, all) => (
                <tspan
                  key={i}
                  x={cx}
                  dy={`${i ? LINE_HEIGHT : 0.35 - ((all.length - 1) * LINE_HEIGHT) / 2}em`}
                >
                  {/* The space keeps the words apart for a reader of the text. */}
                  {i < all.length - 1 ? `${line} ` : line}
                </tspan>
              ))
            : state}
        </text>
      )}

      {/* With the author's centre content, the state text is not dropped (the summary is hidden
          from a sighted reader) and is not drawn over it: it follows it, in the same column. */}
      {children && (
        <foreignObject x={0} y={0} width={size} height={size}>
          <div className="raster-donut__centre">
            {children}
            {state && (
              <span
                className="raster-chart__no-data raster-donut__state"
                style={{ maxWidth: Math.max(outerRadius - thickness, 0) * Math.SQRT2 }}
              >
                {state}
              </span>
            )}
          </div>
        </foreignObject>
      )}
    </SvgChartFrame>
  );
}
