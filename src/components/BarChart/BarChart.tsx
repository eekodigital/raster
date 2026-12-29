import {
  bandScale,
  linearScale,
  ticks,
  valueAxisMargin,
  sum,
  TICK_CHAR,
  truncateLabel,
  labelSkip,
  niceExtent,
} from "../../utils/chart-math.js";
import { domain, isPresent, normalise, presentOf } from "../../utils/data.js";
import type { Maybe } from "../../utils/data.js";
import { markParts, type NumberFormat } from "../../utils/labels.js";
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
  /** A missing value (`null`, `undefined`, `NaN` or `±Infinity`) draws no bar and reads "No data". */
  value: number | null;
  /** The bar's colour. Default: the palette, one colour per bar. */
  color?: string;
};

export type BarSeries = {
  name: string;
  /** One value per category. A missing value (`null`, `undefined`, `NaN` or `±Infinity`) draws no bar and reads "No data"; values beyond the categories are ignored. */
  data: (number | null)[];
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
  const { plotRef, labels, n, format, tableFormat, tickFormat, tooltip, describe } = useChart(
    labelOverrides,
    formatValue,
  );
  const selection = useSelection<BarPointIndex>(selectedIndex, onSelect, labels);
  const interactive = !!(onMarkClick || onSelect || selectedIndex !== undefined);

  // One shape inside: series × categories. `data` is a single unnamed series.
  const multi = !!seriesProp;
  // Missing props (from plain JS, or the v3 API) render an empty chart, not a crash.
  const categories = seriesProp ? (categoriesProp ?? []) : (data ?? []).map((d) => d.label);
  const rows: BarSeries[] = seriesProp ?? [{ name: "", data: (data ?? []).map((d) => d.value) }];
  const count = categories.length;
  // Each series over exactly the categories: a missing value is null.
  const values = rows.map((r) =>
    normalise(r.data as Maybe[], count, `BarChart series "${r.name}"`),
  );
  const cell = (si: number, i: number) => values[si][i];
  const color = (si: number, i: number) =>
    multi ? (rows[si].color ?? seriesColor(si)) : (data?.[i]?.color ?? seriesColor(i));

  const barValues = presentOf(values.flat());
  const missing = values.flat().length - barValues.length;
  // With no value at all there is nothing to scale: no value axis, ticks or gridlines, only categories.
  const noValues = barValues.length === 0;
  // Stacks grow from zero both ways: positives up, negatives down; a missing value counts as nothing.
  const stackEnds = (i: number) => {
    const column = presentOf(rows.map((_, si) => cell(si, i)));
    return [sum(column.filter((v) => v >= 0)), sum(column.filter((v) => v < 0))];
  };
  // The value scale holds zero, every present bar and every reference line.
  const reach = [
    ...(stacked ? categories.flatMap((_, i) => stackEnds(i)) : barValues),
    ...referenceValues(referenceLines, "y"),
  ].filter(isPresent);
  const [reachMin, reachMax] = domain(reach) ?? [0, 0];
  const valueMin0 = Math.min(0, reachMin);
  // With nothing above zero and something below it, the axis ends at zero.
  const valueMax0 = Math.max(valueMin0 < 0 ? 0 : 1, reachMax);
  // Rounded out to whole ticks, so no bar is beyond the last gridline.
  const [valueMin, valueMax] = niceExtent(valueMin0, valueMax0, 4);
  const valueTicks = ticks(valueMin, valueMax, 4);

  const isHorizontal = direction === "horizontal";
  const width = useContainerWidth(plotRef, 720);
  // Category labels by their estimated width: rotated when they're wider than
  // a bar's slot (vertical), or given a left margin to fit (horizontal), up to
  // a limit past which they're cut with an ellipsis.
  const longest = categories.reduce((most, c) => Math.max(most, c.length), 0) * TICK_CHAR;
  // Vertical bars: the left margin fits the value axis's labels.
  const tickText = tickFormat(valueTicks);
  const valueLeft = valueAxisMargin(valueTicks.map(tickText), yLabel);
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
    "BarChart",
    // With nothing to draw there is no axis for a line to sit on.
    noValues
      ? []
      : referenceLines.map((r) => ({ ...r, axis: isHorizontal ? ("x" as const) : undefined })),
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
        const value = cell(si, i);
        // A missing value is selectable, but has no value to report.
        if (value !== null)
          onMarkClick?.({
            index,
            value,
            // A single series gives back your own datum; several, the bar's { label, value }.
            datum: multi ? { label: categories[i], value } : data![i],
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

  const range = domain(barValues);
  const summary = describe({
    type: "bar",
    series: rows.length,
    points: barValues.length,
    missing,
    x: count ? [categories[0], categories[count - 1]] : undefined,
    y: range ? [format(range[0]), format(range[1])] : undefined,
    references: referenceTexts,
  });

  const subBarWidth = categoryScale.bandwidth / (stacked ? 1 : rows.length);
  /** A bar's rectangle in plot px. */
  const barRect = (si: number, i: number) => {
    // Only bars with a value are drawn: a missing one has no rectangle.
    const v = cell(si, i) ?? 0;
    // Stacks: positives and negatives each pile up from zero, apart.
    let from = 0;
    if (stacked)
      for (let s = 0; s < si; s++) {
        const u = cell(s, i);
        if (u !== null && (v < 0 ? u < 0 : u >= 0)) from += u;
      }
    const band = multi && !stacked ? Math.max(subBarWidth - 1, 0) : categoryScale.bandwidth;
    const bandStart = categoryScale.offset(i) + (stacked ? 0 : si * subBarWidth);
    const [p, q] = [valueScale(from), valueScale(from + v)];
    // A bar runs from `p` (the zero line, or the stack so far) to `q`, whichever way that points.
    return isHorizontal
      ? { x: Math.min(p, q), y: bandStart, width: Math.abs(q - p), height: band }
      : { x: bandStart, y: Math.min(p, q), width: band, height: Math.abs(q - p) };
  };
  // Where the zero line is, and which side of it a missing value's label goes: the roomy one.
  const zero = valueScale(0);
  const roomAfter = valueMax > 0;
  /** The "No data" label of a missing value: in the empty slot, at the zero line. */
  const missingLabel = (si: number, i: number) => {
    const r = barRect(si, i);
    const text = labels.noData;
    if (isHorizontal) {
      return {
        x: zero + (roomAfter ? 4 : -4),
        y: r.y + r.height / 2,
        dy: "0.35em",
        textAnchor: roomAfter ? "start" : "end",
        text,
      } as const;
    }
    const mid = r.x + r.width / 2;
    // A slot too narrow for the words turns the label to read along the bar's direction.
    if (r.width < text.length * TICK_CHAR) {
      const x = mid;
      const y = zero + (roomAfter ? -5 : 5);
      return {
        x,
        y,
        dy: "0.35em",
        textAnchor: roomAfter ? "start" : "end",
        transform: `rotate(-90, ${x}, ${y})`,
        text,
      } as const;
    }
    return { x: mid, y: zero + (roomAfter ? -5 : 13), textAnchor: "middle", text } as const;
  };
  const bars = rows.map((row, si) => {
    const marks = categories.map((label, i) => {
      const selected = selection.isSelected({ series: si, point: i });
      const v = cell(si, i);
      const markName = labels.mark(
        markParts({
          series: rows.length > 1 ? row.name : undefined,
          x: label,
          value: v === null ? labels.noData : format(v),
          index: i,
          count,
        }),
        n,
      );
      const shared = markProps({
        label: markName,
        row: si,
        item: i,
        roving,
        tooltip,
        onActivate: activate,
        selected,
        dimmed: selection.selected !== null && !selected,
        // A vertical stack's bars sit one on another: a tooltip above one would cover the rest of
        // its stack, and have them between it and the pointer. It goes beside the stack. Elsewhere
        // it is above the bar, across a gap that the next row of horizontal bars can lie in.
        tipReach: stacked && multi && !isHorizontal ? "beside" : "bridged",
      });
      // A missing value's stop is a guide along its category, with no label of its own, when
      // there is no room for one: nothing at all drawn, or a stack, whose slot is shared with the
      // values stacked there (one label per column, when the whole column is missing).
      const labelled =
        !stacked ||
        (si === rows.findIndex((_, s) => cell(s, i) === null) &&
          rows.every((_, s) => cell(s, i) === null));
      if (v === null && (noValues || !labelled)) {
        const r = barRect(si, i);
        const d = isHorizontal
          ? `M0 ${r.y + r.height / 2}H${plotWidth}`
          : `M${r.x + r.width / 2} 0V${plotHeight}`;
        return <path key={i} d={d} className="raster-missing" {...shared} />;
      }
      if (v === null) {
        const { text, ...at } = missingLabel(si, i);
        return (
          <text key={i} {...at} className="raster-chart__tick raster-bar__missing" {...shared}>
            {text}
          </text>
        );
      }
      return (
        <rect
          key={i}
          {...barRect(si, i)}
          className={[
            "raster-bar__bar",
            isHorizontal && "raster-bar__bar--horizontal",
            v < 0 && "raster-bar__bar--negative",
            // Touching bars: the stylesheet draws the separator.
            stacked && rows.length > 1 && "raster-bar__bar--stacked",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{ animationDelay: `${(i * rows.length + si) * 40}ms` }}
          fill={color(si, i)}
          rx={stacked && si < rows.length - 1 ? 0 : 2}
          {...shared}
        />
      );
    });
    return multi ? (
      <g
        key={si}
        role="group"
        aria-label={labels.series(row.name, presentOf(values[si]).length, n)}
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
          cells: [
            label,
            ...rows.map((_, si) => {
              const v = cell(si, i);
              return v === null ? labels.noData : tableFormat(v);
            }),
          ],
        })),
      }}
    >
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {(noValues ? [] : valueTicks).map((tick) => {
          if (isHorizontal) {
            const x = valueScale(tick);
            return (
              <g key={tick}>
                {showVGrid && !(crosses && (tick === 0 || tick === valueMin)) && (
                  <line x1={x} x2={x} y1={0} y2={plotHeight} className="raster-chart__grid" />
                )}
                <text x={x} y={plotHeight + 16} textAnchor="middle" className="raster-chart__tick">
                  {tickText(tick)}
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
                {tickText(tick)}
              </text>
            </g>
          );
        })}

        {xLabel && !(noValues && isHorizontal) && (
          <text
            x={plotWidth / 2}
            y={plotHeight + 28}
            textAnchor="middle"
            className="raster-chart__tick"
          >
            {xLabel}
          </text>
        )}
        {yLabel && !(noValues && !isHorizontal) && (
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

        {/* The axis and the zero line go over the bars: a stack's separator would erase them. */}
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

        {noValues && (
          <text
            x={plotWidth / 2}
            y={plotHeight / 2}
            textAnchor="middle"
            className="raster-chart__tick raster-chart__no-data"
          >
            {labels.noData}
          </text>
        )}
        <ReferenceLines
          lines={references}
          plotWidth={plotWidth}
          plotHeight={plotHeight}
          avoid={{
            boxes: rows.flatMap((_, si) =>
              categories.flatMap((_, i): Box[] => {
                if (cell(si, i) === null) return [];
                const r = barRect(si, i);
                return [[r.x, r.y, r.x + r.width, r.y + r.height]];
              }),
            ),
          }}
        />
      </g>
    </SvgChartFrame>
  );
}
