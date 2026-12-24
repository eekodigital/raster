import {
  bandScale,
  extent,
  linearScale,
  ticks,
  valueAxisMargin,
  sum,
  TICK_CHAR,
  truncateLabel,
  labelSkip,
  niceExtent,
} from "../../utils/chart-math.js";
import type { NumberFormat } from "../../utils/labels.js";
import { seriesColor } from "../../utils/palette.js";

export type { NumericReferenceLine };
import { plotSize, useContainerWidth } from "../../utils/use-container-width.js";
import type { PlotSizeOptions } from "../../utils/use-container-width.js";
import { HORIZONTAL_KEYS, VERTICAL_KEYS, useRovingFocus } from "../../utils/use-roving-focus.js";
import { useSelection } from "../../utils/use-selection.js";
import { SvgChartFrame } from "../shared/ChartFrame.js";
import type { ChartFrameOptions } from "../shared/ChartFrame.js";
import { ChartLegend } from "../shared/ChartLegend.js";
import {
  ReferenceLines,
  placeReferences,
  referenceCaption,
  referenceValues,
} from "../shared/ReferenceLines.js";
import type { Box, NumericReferenceLine } from "../shared/ReferenceLines.js";
import { markProps, useChart } from "../shared/use-chart.js";
import type { MarkClick } from "../shared/use-chart.js";

export type BarDatum = {
  label: string;
  value: number;
  /** The bar's colour. Default: the palette, one colour per bar. */
  color?: string;
};

export type BarSeries = {
  name: string;
  /** One value per category. */
  data: number[];
  color?: string;
};

/** A bar: its series and its category. */
export type BarPointIndex = { series: number; point: number };

type GridOption = "horizontal" | "vertical" | "both" | "none";

export type BarChartProps = ChartFrameOptions &
  PlotSizeOptions &
  (
    | {
        /** One bar per category: `{ label, value, color? }[]`. */
        data: BarDatum[];
        series?: never;
        categories?: never;
      }
    | {
        /**
         * Several series, as on LineChart: `{ name, data, color? }[]`, one
         * value per category. Grouped side by side, or `stacked`.
         */
        series: BarSeries[];
        /** The categories, one per value in each series. */
        categories: string[];
        data?: never;
      }
  ) & {
    direction?: "vertical" | "horizontal";
    /** Stack several series in one bar per category, instead of side by side. */
    stacked?: boolean;
    xLabel?: string;
    yLabel?: string;
    grid?: GridOption;
    /** Formats values in ticks, marks and the table. Default: `Intl.NumberFormat(labels.locale)`. */
    formatValue?: NumberFormat;
    /**
     * Called when a bar is clicked (or activated with Enter/Space): its index,
     * value and `{ label, value }`. Passing this (or `onSelect`/`selectedIndex`)
     * makes bars toggle buttons.
     */
    onMarkClick?: (mark: MarkClick<BarPointIndex, BarDatum>) => void;
    /** The selected bar. */
    selectedIndex?: BarPointIndex | null;
    onSelect?: (index: BarPointIndex | null) => void;
    /** Targets, thresholds or goals across the value axis: dashed, labelled lines, named in the summary and table caption. */
    referenceLines?: Omit<NumericReferenceLine, "axis">[];
  };

const MARGIN_V = { top: 8, right: 8, bottom: 28 };
const MARGIN_H = { top: 8, right: 8, bottom: 28, left: 40 };
/** Longest rotated category label, in px, before it's cut with an ellipsis. */
const ROTATED_LABEL_MAX = 100;
/** Vertical stacks: Up climbs the stack (next series), Down descends. */
const STACK_KEYS = { next: ["ArrowUp"], prev: ["ArrowDown"] };

export function BarChart({
  data,
  series: seriesProp,
  categories: categoriesProp,
  direction = "vertical",
  stacked = false,
  xLabel,
  yLabel,
  grid: gridProp,
  formatValue,
  onMarkClick,
  selectedIndex,
  onSelect,
  height: heightProp,
  aspectRatio,
  labels: labelOverrides,
  referenceLines = [],
  ...frame
}: BarChartProps) {
  const { plotRef, labels, n, format, tooltip, describe } = useChart(labelOverrides, formatValue);
  const selection = useSelection<BarPointIndex>(selectedIndex, onSelect, labels);
  const interactive = !!(onMarkClick || onSelect || selectedIndex !== undefined);

  // One shape inside: series × categories. `data` is a single unnamed series.
  const multi = !!seriesProp;
  // Missing props (from plain JS, or the v3 API) render an empty chart, not a crash.
  const categories = seriesProp ? (categoriesProp ?? []) : (data ?? []).map((d) => d.label);
  const rows: BarSeries[] = seriesProp ?? [{ name: "", data: (data ?? []).map((d) => d.value) }];
  const count = categories.length;
  const cell = (si: number, i: number) => rows[si].data[i] ?? 0;
  const color = (si: number, i: number) =>
    multi ? (rows[si].color ?? seriesColor(si)) : (data?.[i]?.color ?? seriesColor(i));

  const barValues = rows.flatMap((r) => categories.map((_, i) => r.data[i] ?? 0));
  // Stacks grow from zero both ways: positives up, negatives down.
  const stackEnds = (i: number) => {
    const column = rows.map((_, si) => cell(si, i));
    return [sum(column.filter((v) => !(v < 0))), sum(column.filter((v) => v < 0))];
  };
  // The value scale holds zero, every bar and every reference line.
  const reach = [
    ...(stacked ? categories.flatMap((_, i) => stackEnds(i)) : barValues),
    ...referenceValues(referenceLines, "y"),
  ];
  // (-Infinity is left out of the low end: how missing values read is #186's to settle.)
  const valueMin0 = Math.min(0, ...reach.filter((v) => v !== -Infinity));
  // With nothing above zero and something below it, the axis ends at zero.
  const valueMax0 = Math.max(valueMin0 < 0 ? 0 : 1, ...reach);
  // Rounded out to whole ticks, so no bar is beyond the last gridline.
  const [valueMin, valueMax] = niceExtent(valueMin0, valueMax0, 4);
  const valueTicks = ticks(valueMin, valueMax, 4);

  const isHorizontal = direction === "horizontal";
  const width = useContainerWidth(plotRef, 720);
  // Category labels by their estimated width: rotated when they're wider than
  // a bar's slot (vertical), or given a left margin to fit (horizontal), up to
  // a limit past which they're cut with an ellipsis.
  const longest = Math.max(0, ...categories.map((c) => c.length)) * TICK_CHAR;
  // Vertical bars: the left margin fits the value axis's labels.
  const valueLeft = valueAxisMargin(valueTicks.map(format), yLabel);
  const rotateLabels =
    !isHorizontal && count > 1 && longest + 8 > (width - valueLeft - MARGIN_V.right) / count;
  const labelRoom = isHorizontal
    ? Math.min(longest, Math.max(28, Math.round(width * 0.4) - 12))
    : rotateLabels
      ? Math.min(longest, ROTATED_LABEL_MAX)
      : Infinity;
  const MARGIN = isHorizontal
    ? { ...MARGIN_H, left: Math.max(MARGIN_H.left, labelRoom + 12) + (yLabel ? 18 : 0) }
    : // A label rotated 45° drops by its length × sin 45°.
      {
        ...MARGIN_V,
        left: valueLeft,
        bottom: rotateLabels ? Math.ceil(labelRoom * 0.71) + 22 : 28,
      };
  const size = plotSize(
    width,
    { height: heightProp, aspectRatio },
    isHorizontal ? Math.max(120, count * 36) : 200,
  );
  const plotWidth = size.width - MARGIN.left - MARGIN.right;
  const plotHeight = size.height - MARGIN.top - MARGIN.bottom;

  const categoryScale = bandScale(count, [0, isHorizontal ? plotHeight : plotWidth], 0.2);
  const valueScale = linearScale(
    [valueMin, valueMax],
    isHorizontal ? [0, plotWidth] : [plotHeight, 0],
  );
  const references = placeReferences(
    referenceLines.map((r) => ({ ...r, axis: isHorizontal ? ("x" as const) : undefined })),
    (r) => (Number.isFinite(r.value) ? [valueScale(r.value), format(r.value)] : null),
    plotWidth,
    plotHeight,
    labels,
  );
  const referenceTexts = references.map((r) => r.text);
  const skip = isHorizontal
    ? labelSkip(count, plotHeight, 20)
    : rotateLabels
      ? labelSkip(count, plotWidth, 18)
      : 1;

  const activate = interactive
    ? (si: number, i: number) => {
        const index = { series: si, point: i };
        selection.toggle(index);
        onMarkClick?.({
          index,
          value: cell(si, i),
          // A single series gives back your own datum; several, the bar's { label, value }.
          datum: multi ? { label: categories[i], value: cell(si, i) } : data![i],
        });
      }
    : undefined;

  const roving = useRovingFocus({
    counts: rows.map(() => count),
    itemKeys: isHorizontal ? VERTICAL_KEYS : HORIZONTAL_KEYS,
    // Series keys are the other axis from category keys: Left/Right between
    // series of horizontal bars; Up/Down (Up climbing a stack) for vertical.
    rowKeys: multi
      ? isHorizontal
        ? HORIZONTAL_KEYS
        : stacked
          ? STACK_KEYS
          : VERTICAL_KEYS
      : undefined,
    onActivate: activate,
  });

  const [minVal, maxBar] = barValues.length ? extent(barValues) : [0, 0];
  const summary = describe({
    type: "bar",
    series: rows.length,
    points: barValues.length,
    x: count ? [categories[0], categories[count - 1]] : undefined,
    y: barValues.length ? [format(minVal), format(maxBar)] : undefined,
    references: referenceTexts,
  });

  const subBarWidth = categoryScale.bandwidth / (stacked ? 1 : rows.length);
  /** A bar's rectangle in plot px. */
  const barRect = (si: number, i: number) => {
    const v = cell(si, i);
    // Stacks: positives and negatives each pile up from zero, apart.
    let from = 0;
    if (stacked)
      for (let s = 0; s < si; s++) {
        const u = cell(s, i);
        if (v < 0 ? u < 0 : !(u < 0)) from += u;
      }
    const band = multi && !stacked ? Math.max(subBarWidth - 1, 0) : categoryScale.bandwidth;
    const bandStart = categoryScale.offset(i) + (stacked ? 0 : si * subBarWidth);
    const [p, q] = [valueScale(from), valueScale(from + v)];
    // A bar runs from `p` (the zero line, or the stack so far) to `q`, whichever way that points.
    // A value that isn't finite keeps its signed size, as it did before (#186 settles it).
    const ok = Number.isFinite(v);
    return isHorizontal
      ? {
          x: ok ? Math.min(p, q) : p,
          y: bandStart,
          width: ok ? Math.abs(q - p) : q - p,
          height: band,
        }
      : {
          x: bandStart,
          y: ok ? Math.min(p, q) : q,
          width: band,
          height: ok ? Math.abs(q - p) : p - q,
        };
  };
  const bars = rows.map((row, si) => {
    const marks = categories.map((label, i) => {
      const selected = selection.isSelected({ series: si, point: i });
      return (
        <rect
          key={i}
          {...barRect(si, i)}
          className={[
            "raster-bar__bar",
            isHorizontal && "raster-bar__bar--horizontal",
            cell(si, i) < 0 && "raster-bar__bar--negative",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{ animationDelay: `${(i * rows.length + si) * 40}ms` }}
          fill={color(si, i)}
          rx={stacked && si < rows.length - 1 ? 0 : 2}
          {...markProps({
            label: labels.mark(
              {
                series: multi ? row.name : undefined,
                x: label,
                y: format(cell(si, i)),
                index: i,
                count,
              },
              n,
            ),
            row: si,
            item: i,
            roving,
            tooltip,
            onActivate: activate,
            selected,
            dimmed: selection.selected !== null && !selected,
          })}
        />
      );
    });
    return multi ? (
      <g
        key={row.name}
        role="group"
        aria-label={labels.series(row.name, count, n)}
        data-series={(si % 8) + 1}
      >
        {marks}
      </g>
    ) : (
      marks
    );
  });

  // A solid zero line wherever the axis reaches below zero; the axis stays at the edge.
  const crosses = valueMin < 0;
  // Gridlines follow the value axis unless the author chooses.
  const grid = gridProp ?? (isHorizontal ? "vertical" : "horizontal");
  const showHGrid = grid === "horizontal" || grid === "both";
  const showVGrid = grid === "vertical" || grid === "both";

  return (
    <SvgChartFrame
      {...frame}
      labels={labels}
      summary={summary}
      plotRef={plotRef}
      plotStyle={size.style}
      width={size.width}
      height={size.height}
      selection={selection}
      tooltip={tooltip}
      legend={
        multi && (
          <ChartLegend items={rows.map((r, si) => ({ label: r.name, color: color(si, 0) }))} />
        )
      }
      table={{
        caption: referenceCaption(labels.tableCaption(frame.title), referenceTexts, labels),
        headers: [
          labels.categoryColumn,
          ...(multi ? rows.map((r) => r.name) : [labels.valueColumn]),
        ],
        rows: categories.map((label, i) => ({
          key: i,
          cells: [label, ...rows.map((_, si) => format(cell(si, i)))],
        })),
      }}
    >
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {valueTicks.map((tick) => {
          if (isHorizontal) {
            const x = valueScale(tick);
            return (
              <g key={tick}>
                {showVGrid && !(crosses && (tick === 0 || tick === valueMin)) && (
                  <line x1={x} x2={x} y1={0} y2={plotHeight} className="raster-chart__grid" />
                )}
                <text x={x} y={plotHeight + 16} textAnchor="middle" className="raster-chart__tick">
                  {format(tick)}
                </text>
              </g>
            );
          }
          return (
            <g key={tick} transform={`translate(0, ${valueScale(tick)})`}>
              {showHGrid && !(crosses && (tick === 0 || tick === valueMin)) && (
                <line x1={0} x2={plotWidth} className="raster-chart__grid" />
              )}
              <text x={-8} dy="0.35em" textAnchor="end" className="raster-chart__tick">
                {format(tick)}
              </text>
            </g>
          );
        })}

        {crosses &&
          (isHorizontal ? (
            <line
              x1={valueScale(0)}
              x2={valueScale(0)}
              y1={0}
              y2={plotHeight}
              className="raster-chart__grid raster-chart__grid--zero"
            />
          ) : (
            <line
              x1={0}
              x2={plotWidth}
              y1={valueScale(0)}
              y2={valueScale(0)}
              className="raster-chart__grid raster-chart__grid--zero"
            />
          ))}

        {/* Below zero the zero line is the only solid one; the plot edge is an ordinary gridline,
            drawn only when the value axis has gridlines. */}
        {crosses && !(isHorizontal ? showVGrid : showHGrid) ? null : isHorizontal ? (
          <line
            x1={0}
            x2={0}
            y1={0}
            y2={plotHeight}
            className={crosses ? "raster-chart__grid raster-chart__edge" : "raster-chart__axis"}
          />
        ) : (
          <line
            x1={0}
            x2={plotWidth}
            y1={plotHeight}
            y2={plotHeight}
            className={crosses ? "raster-chart__grid raster-chart__edge" : "raster-chart__axis"}
          />
        )}

        {xLabel && (
          <text
            x={plotWidth / 2}
            y={plotHeight + 28}
            textAnchor="middle"
            className="raster-chart__tick"
          >
            {xLabel}
          </text>
        )}
        {yLabel && (
          <text
            x={-plotHeight / 2}
            y={12 - MARGIN.left}
            textAnchor="middle"
            transform="rotate(-90)"
            className="raster-chart__tick"
          >
            {yLabel}
          </text>
        )}

        {/* Category labels */}
        {categories.map((label, i) => {
          if (i % skip !== 0) return null;
          const mid = categoryScale.offset(i) + categoryScale.bandwidth / 2;
          return isHorizontal ? (
            <text
              key={i}
              x={-6}
              y={mid}
              dy="0.35em"
              textAnchor="end"
              className="raster-chart__tick"
            >
              {truncateLabel(label, labelRoom)}
            </text>
          ) : (
            <text
              key={i}
              x={mid}
              y={plotHeight + 16}
              textAnchor={rotateLabels ? "end" : "middle"}
              className="raster-chart__tick"
              transform={rotateLabels ? `rotate(-45, ${mid}, ${plotHeight + 16})` : undefined}
            >
              {truncateLabel(label, labelRoom)}
            </text>
          );
        })}

        {bars}
        <ReferenceLines
          lines={references}
          plotWidth={plotWidth}
          plotHeight={plotHeight}
          avoid={{
            boxes: rows.flatMap((_, si) =>
              categories.map((_, i): Box => {
                const r = barRect(si, i);
                return [r.x, r.y, r.x + r.width, r.y + r.height];
              }),
            ),
          }}
        />
      </g>
    </SvgChartFrame>
  );
}
