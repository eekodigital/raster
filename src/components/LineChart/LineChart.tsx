import {
  compactPath,
  decimate,
  polylinePath,
  extent,
  fitExtent,
  linearScale,
  markerPath,
  monotonePath,
  ticks,
  categoryTicks,
  valueAxisMargin,
  niceExtent,
} from "../../utils/chart-math.js";
import { domain, isPresent, normalise, presentOf } from "../../utils/data.js";
import type { Maybe } from "../../utils/data.js";
import { markParts, type NumberFormat } from "../../utils/labels.js";
import type { XAxis, XTick } from "../../utils/time.js";
import { seriesColor } from "../../utils/palette.js";

export type { LineStyle, ReferenceLine, XAxis };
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
import type { ReferenceLine } from "../shared/ReferenceLines.js";
import { lineStyleModifier } from "../shared/line-style.js";
import type { LineStyle } from "../shared/line-style.js";
import { markProps, useChart } from "../shared/use-chart.js";
import type { MarkClick } from "../shared/use-chart.js";
import { DenseOverlay } from "./DenseOverlay.js";
import { gapLabels } from "./gap-labels.js";

export type LineSeries = {
  name: string;
  /**
   * One value per category. A missing value (`null`, `undefined`, `NaN` or
   * `±Infinity`) breaks the line, draws no point and reads "No data"; values
   * beyond the categories are ignored.
   */
  data: (number | null)[];
  color?: string;
  /**
   * How the line is drawn. The legend swatch repeats it, so series that differ
   * only by colour can be told apart. Default: `"solid"`.
   */
  lineStyle?: LineStyle;
};

type GridOption = "horizontal" | "vertical" | "both" | "none";

export type LinePointIndex = { series: number; point: number };

export type LineChartProps = ChartFrameOptions &
  PlotSizeOptions &
  (
    | {
        /**
         * X-axis categories, one per data point, evenly spaced. They name each
         * point and label the data table, so keep them complete: use
         * `xTickFilter`/`formatXTick` to thin or shorten the axis labels. (A
         * `""` category still hides its tick, but also leaves that point
         * without an x value in its name.)
         */
        categories: string[];
        xAxis?: never;
      }
    | {
        /**
         * A date axis instead of categories: `timeAxis(dates, options)` from
         * `@eekodigital/raster/time`. Points are spaced by elapsed time, ticks
         * fall on calendar boundaries, and the line breaks at gaps.
         *
         * The axis holds functions, so with React Server Components build it in
         * a client component: a Server Component can't pass it as a prop.
         */
        xAxis: XAxis;
        categories?: never;
      }
  ) & {
    series: LineSeries[];
    /**
     * Which x-axis ticks to label, given each tick's index and text. With
     * categories it replaces the automatic thinning (`xLabelMinSpacing`); with
     * a date axis it filters the calendar ticks. Points and the table keep
     * every value.
     */
    xTickFilter?: (index: number, category: string) => boolean;
    /** Text for an x-axis tick, given its text and index. Return `""` to hide it. Default: the category, or the date tick's label. */
    formatXTick?: (category: string, index: number) => string;
    /** Fills below each line. Always includes 0: `yRange` is ignored. */
    area?: boolean;
    /** Stacks each series on the ones before it. Always includes 0: `yRange` is ignored. */
    stacked?: boolean;
    curve?: "linear" | "smooth";
    xLabel?: string;
    yLabel?: string;
    /**
     * How the value axis's range is chosen. `"zero"` (default) always includes
     * 0. `"data"` fits it to the data, so small movements in large values stay
     * visible, and the summary says where it runs. Ignored with `area` or
     * `stacked`. See [Fitted value axis](https://raster.eeko.digital/components/line-chart/#fitted-value-axis).
     */
    yRange?: "zero" | "data";
    grid?: GridOption;
    /** Formats values in ticks, marks and the table. Default: `Intl.NumberFormat(labels.locale)`. */
    formatValue?: NumberFormat;
    /**
     * Minimum px between adjacent x-axis ticks. Labels already thin out so
     * they don't touch (by their estimated width); set this to space them
     * further apart.
     */
    xLabelMinSpacing?: number;
    /**
     * Called when a mark is clicked (or activated with Enter/Space), with its
     * index (as `onSelect` gives it), value and no datum. Passing this (or
     * `onSelect`/`selectedIndex`) makes marks toggle buttons.
     */
    onMarkClick?: (mark: MarkClick<LinePointIndex>) => void;
    selectedIndex?: LinePointIndex | null;
    onSelect?: (index: LinePointIndex | null) => void;
    /**
     * Dense mode for long series: each series is one downsampled path with no
     * per-point marks, and a single slider steps through the points. `true` or
     * `false` forces it; a number is the threshold. Default: on when a series
     * has more than 200 points.
     */
    dense?: boolean | number;
    /** Targets, thresholds or goals (`axis: "x"` needs a time axis): dashed, labelled lines, named in the summary and table caption. */
    referenceLines?: ReferenceLine[];
  };

// The left margin fits the value axis's labels.
const MARGIN = { top: 8, right: 8, bottom: 40 };

export function LineChart({
  series,
  categories,
  xAxis: x,
  yRange = "zero",
  area = false,
  stacked = false,
  curve = "linear",
  xLabel,
  yLabel,
  grid = "horizontal",
  formatValue,
  xLabelMinSpacing,
  xTickFilter,
  formatXTick,
  onMarkClick,
  selectedIndex,
  onSelect,
  height: heightProp,
  aspectRatio,
  labels: labelOverrides,
  dense,
  referenceLines = [],
  ...frame
}: LineChartProps) {
  const { plotRef, labels, n, format, tableFormat, tickFormat, tooltip, describe } = useChart(
    labelOverrides,
    formatValue,
  );
  const selection = useSelection<LinePointIndex>(selectedIndex, onSelect, labels);
  const interactive = !!(onMarkClick || onSelect || selectedIndex !== undefined);
  const longest = Math.max(0, ...series.map((s) => s.data.length));
  const isDense = typeof dense === "boolean" ? dense : longest > (dense ?? 200);

  // The point's x as text: its category, or its formatted date.
  const names = x ? x.names(labels.locale) : categories!;
  const count = names.length;
  // Each series over exactly the categories: a missing value is null.
  const values = series.map((s) =>
    normalise(s.data as Maybe[], count, `LineChart series "${s.name}"`),
  );

  // Stacked, a missing value counts as nothing: the series above rest on what is present.
  const stackedData: (number | null)[][] = stacked
    ? values.reduce<number[][]>((acc, row, si) => {
        const prev = si > 0 ? acc[si - 1] : row.map(() => 0);
        acc.push(row.map((v, i) => (v ?? 0) + prev[i]));
        return acc;
      }, [])
    : values;

  // The value scale reaches every horizontal reference line, and ignores
  // values that aren't finite. A loop, not Math.min(...values): spreading a
  // long series overflows the call stack.
  const reach = [...stackedData.flat(), ...referenceValues(referenceLines, "y")].filter(isPresent);
  // Areas need 0 for their size to mean anything.
  const fitted = yRange === "data" && !area && !stacked;
  const [lo, hi] = extent(reach);
  // Rounded out to whole ticks, so no point is above the top gridline.
  const [yMin, yMax] = fitted
    ? fitExtent(reach, 4)
    : niceExtent(Math.min(0, lo), Math.max(1, hi), 4);
  const yTicks = ticks(yMin, yMax, 4);
  const tickText = tickFormat(yTicks);
  const left = valueAxisMargin(yTicks.map(tickText), yLabel);

  const size = plotSize(useContainerWidth(plotRef, 720), { height: heightProp, aspectRatio }, 200);
  const plotWidth = size.width - left - MARGIN.right;
  const plotHeight = size.height - MARGIN.top - MARGIN.bottom;

  const showHGrid = grid === "horizontal" || grid === "both";
  const showVGrid = grid === "vertical" || grid === "both";

  const xScale = (i: number) =>
    x ? x.position(i, plotWidth) : count <= 1 ? plotWidth / 2 : (i / (count - 1)) * plotWidth;
  const yScale = linearScale([yMin, yMax], [plotHeight, 0]);
  const present = presentOf(values.flat());
  // With no value at all there is nothing to scale: no value axis, ticks or gridlines, only categories.
  const noValues = present.length === 0;
  // Vertical lines need a time axis that can place them. With no value there are no lines.
  const references = placeReferences(
    "LineChart",
    noValues ? [] : referenceLines,
    (r) => {
      if (r.axis !== "x")
        return Number.isFinite(r.value) ? [yScale(r.value), format(r.value)] : null;
      const v = typeof r.value === "string" ? Date.parse(r.value) : +r.value;
      // `at` and `format` are required, but a hand-built axis from plain JS may lack them.
      return typeof x?.at === "function" ? [x.at(v, plotWidth), x.format(v, labels.locale)] : null;
    },
    plotWidth,
    plotHeight,
    labels,
  );
  const referenceTexts = references.map((r) => r.text);
  // Which ticks get a label. A filter wins; otherwise defer to consumers who
  // pre-decimated with "" categories; otherwise thin to the smallest step
  // whose labels fit, always keeping the last category. Only the true first
  // and last categories sit at the plot edges, so only they anchor inwards.
  // A date axis places its own ticks; xTickFilter and formatXTick then take
  // each tick's index and text.
  const last = count - 1;
  const categoryTick = (i: number): XTick => ({
    x: xScale(i),
    text: formatXTick ? formatXTick(names[i], i) : names[i],
    anchor: last < 1 ? "middle" : i === 0 ? "start" : i === last ? "end" : "middle",
  });
  const xTicks = (
    x
      ? x
          .ticks(plotWidth, labels.locale, xLabelMinSpacing)
          .map((t, i) => ({ t, i }))
          .filter(({ t, i }) => !xTickFilter || xTickFilter(i, t.text))
          .map(({ t, i }) => (formatXTick ? { ...t, text: formatXTick(t.text, i) } : t))
      : xTickFilter || names.some((l) => l === "")
        ? names.flatMap((_, i) =>
            !xTickFilter || xTickFilter(i, names[i]) ? [categoryTick(i)] : [],
          )
        : categoryTicks(count, categoryTick, xLabelMinSpacing)
  ).filter((t) => t.text !== "");

  const activate = interactive
    ? (si: number, pi: number) => {
        const point = { series: si, point: pi };
        // A dense chart's slider has no pressed state to report, so announce it.
        selection.toggle(
          point,
          isDense
            ? selection.isSelected(point)
              ? labels.selectionCleared
              : `${pointLabel(si, pi)}, ${labels.selected}`
            : undefined,
        );
        // A missing value is selectable, but has no value to report.
        const value = values[si][pi];
        if (value !== null) onMarkClick?.({ index: point, value, datum: undefined });
      }
    : undefined;

  const roving = useRovingFocus({
    counts: series.map(() => count),
    itemKeys: HORIZONTAL_KEYS,
    rowKeys: VERTICAL_KEYS,
    onActivate: activate,
  });

  // Where each point is drawn; a missing value has no position.
  const pos = stackedData.map((d, si) =>
    d.map((v, i) => (values[si][i] === null ? null : { x: xScale(i), y: yScale(v!) })),
  );
  const pointLabel = (si: number, pi: number) =>
    labels.mark(
      markParts({
        series: series.length > 1 ? series[si].name : undefined,
        x: names[pi] ?? "",
        value: values[si][pi] === null ? labels.noData : format(values[si][pi]!),
        index: pi,
        count,
      }),
      n,
    );

  // "No data" in each gap in the lines: dense lines have no room, nor does a chart with nothing.
  const gaps =
    isDense || stackedData.length === 0
      ? { labels: [], boxes: [] }
      : gapLabels(labels.noData, values, pos, xScale, (i) => !x?.gap(i), plotWidth, plotHeight);

  const range = domain(present);
  const named = names.filter(Boolean);
  const summary = describe({
    type: "line",
    series: series.length,
    points: present.length,
    missing: values.flat().length - present.length,
    x: named.length ? [named[0], named[named.length - 1]] : undefined,
    y: range ? [format(range[0]), format(range[1])] : undefined,
    // A fitted axis that leaves out 0 exaggerates change, so say where it runs.
    yAxis: yMin > 0 || yMax < 0 ? [format(yMin), format(yMax)] : undefined,
    references: referenceTexts,
  });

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
      tooltip={isDense ? undefined : tooltip}
      legend={
        series.length > 1 && (
          <ChartLegend
            marker
            // Dense lines have no markers: in forced colours the swatch's
            // pattern is all that ties a line to its name, so show all of it.
            wide={isDense}
            items={series.map((s, i) => ({
              label: s.name,
              color: s.color ?? seriesColor(i),
              lineStyle: s.lineStyle,
            }))}
          />
        )
      }
      overlay={
        isDense && (
          <DenseOverlay
            width={size.width}
            height={size.height}
            left={left}
            top={MARGIN.top}
            plotWidth={plotWidth}
            plotHeight={plotHeight}
            pos={pos}
            xs={names.map((_, i) => xScale(i))}
            series={series.map((s, i) => ({ name: s.name, color: s.color ?? seriesColor(i) }))}
            label={pointLabel}
            selectedText={labels.selected}
            selection={selection}
            activate={activate}
          />
        )
      }
      table={{
        caption: referenceCaption(labels.tableCaption(frame.title), referenceTexts, labels),
        headers: [x ? labels.dateColumn : labels.periodColumn, ...series.map((s) => s.name)],
        rows: names.map((label, i) => ({
          key: i,
          cells: [
            label,
            ...values.map((row) => (row[i] === null ? labels.noData : tableFormat(row[i]!))),
          ],
        })),
      }}
    >
      <g transform={`translate(${left}, ${MARGIN.top})`}>
        {(noValues ? [] : yTicks).map((tick, i) => (
          <g key={i} transform={`translate(0, ${yScale(tick)})`}>
            {showHGrid && (
              <line
                x1={0}
                x2={plotWidth}
                // 0 inside the axis is a baseline: solid, unlike the other gridlines.
                className={
                  tick === 0 && yMin < 0
                    ? "raster-chart__grid raster-chart__grid--zero"
                    : "raster-chart__grid"
                }
              />
            )}
            <text x={-8} dy="0.35em" textAnchor="end" className="raster-chart__tick">
              {tickText(tick)}
            </text>
          </g>
        ))}

        {showVGrid &&
          !noValues &&
          (x ? xTicks.map((t) => t.x) : names.map((_, i) => xScale(i))).map((gx, i) => (
            <line key={i} x1={gx} x2={gx} y1={0} y2={plotHeight} className="raster-chart__grid" />
          ))}
        {xTicks.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={plotHeight + 20}
            textAnchor={t.anchor}
            className="raster-chart__tick"
          >
            {t.text}
          </text>
        ))}

        <line
          x1={0}
          x2={plotWidth}
          y1={plotHeight}
          y2={plotHeight}
          className="raster-chart__axis"
        />

        {xLabel && (
          <text
            x={plotWidth / 2}
            y={plotHeight + 36}
            textAnchor="middle"
            className="raster-chart__tick"
          >
            {xLabel}
          </text>
        )}
        {yLabel && !noValues && (
          <text
            x={-plotHeight / 2}
            y={12 - left}
            textAnchor="middle"
            transform="rotate(-90)"
            className="raster-chart__tick"
          >
            {yLabel}
          </text>
        )}

        {/* Series (reversed when stacked so the first series is on top) */}
        {(stacked ? [...series].toReversed() : series).map((s, rawIdx) => {
          const si = stacked ? series.length - 1 - rawIdx : rawIdx;
          const color = s.color ?? seriesColor(si);
          // Dashed and dotted lines take their pattern from the stylesheet;
          // solid ones draw in with a dash as long as the line.
          const style = lineStyleModifier("raster-line__line", s.lineStyle);
          // Each point carries its area baseline: the series below, or the x axis.
          const below = stacked && si > 0 && stackedData[si - 1];
          const points = pos[si].map((p, i) =>
            p ? { ...p, b: below ? yScale(below[i] ?? 0) : plotHeight } : null,
          );
          if (!points.length) return null;

          // Runs of points the line joins: a missing value, or a time axis's gap, breaks it.
          const runs: NonNullable<(typeof points)[number]>[][] = [];
          let joined = false;
          points.forEach((p, i) => {
            if (!p) {
              joined = false;
              return;
            }
            if (!joined || x?.gap(i)) runs.push([]);
            joined = true;
            runs[runs.length - 1].push(p);
          });
          // Dense lines are straight (curves can't be seen at that density),
          // downsampled and compact.
          const drawn = isDense ? runs.map(decimate) : runs;
          const path = isDense ? compactPath : curve === "smooth" ? monotonePath : polylinePath;
          const linePath = drawn.map((r) => path(r)).join(" ");
          // Each run's area closes along its baseline, right to left.
          const areaPath =
            area &&
            drawn
              .map(
                (r) =>
                  `${path(r)} ${path(
                    (below ? r : [r[0], r[r.length - 1]])
                      .map((p) => ({ x: p.x, y: p.b }))
                      .toReversed(),
                  ).replace(/^M/, "L")} Z`,
              )
              .join(" ");

          // Length of the drawn line, for the draw-in animation. A smooth curve is
          // monotone in x and y, so its segments are at most |dx| + |dy| long.
          const lineLength = drawn.reduce(
            (len, r) =>
              r.reduce((l, p, j) => {
                if (!j) return l;
                const dx = Math.abs(p.x - r[j - 1].x);
                const dy = Math.abs(p.y - r[j - 1].y);
                return l + (path === monotonePath ? dx + dy : Math.hypot(dx, dy));
              }, len),
            0,
          );

          return (
            <g
              key={si}
              role={isDense ? undefined : "group"}
              aria-label={
                isDense ? undefined : labels.series(s.name, presentOf(values[si]).length, n)
              }
              data-series={(si % 8) + 1}
            >
              {areaPath && <path d={areaPath} fill={color} className="raster-line__area" />}
              <path
                d={linePath}
                stroke={color}
                className={`raster-line__line${isDense ? " raster-line__line--dense" : ""}${style}`}
                style={
                  style
                    ? undefined
                    : ({
                        "--line-length": `${lineLength}`,
                        strokeDasharray: `${lineLength}`,
                      } as React.CSSProperties)
                }
              />
              {isDense && runs.some((r) => r.length === 1) && (
                // Points a gap leaves on their own would otherwise vanish.
                <path
                  d={runs
                    .filter((r) => r.length === 1)
                    .map((r) => markerPath(si, r[0].x, r[0].y, 2))
                    .join("")}
                  fill={color}
                  className="raster-line__dots"
                  aria-hidden="true"
                />
              )}
              {!isDense &&
                points.map((p, pi) => {
                  const selected = selection.isSelected({ series: si, point: pi });
                  const mark = markProps({
                    label: pointLabel(si, pi),
                    row: si,
                    item: pi,
                    roving,
                    tooltip,
                    onActivate: activate,
                    selected,
                    dimmed: selection.selected !== null && !selected,
                  });
                  // A missing value draws no point, but the keyboard stops on it:
                  // a guide down its category, shown only on focus and hover.
                  return p ? (
                    <path
                      key={pi}
                      d={markerPath(si, p.x, p.y, 3.5)}
                      fill={color}
                      className="raster-line__point"
                      {...mark}
                    />
                  ) : (
                    <path
                      key={pi}
                      d={`M${xScale(pi)} 0V${plotHeight}`}
                      className="raster-missing"
                      {...mark}
                    />
                  );
                })}
            </g>
          );
        })}

        {!noValues &&
          gaps.labels.map(({ x, y, rotated }, i) => (
            <text
              key={i}
              x={x}
              y={y}
              dy={rotated ? "0.35em" : undefined}
              textAnchor={rotated ? "start" : "middle"}
              transform={rotated ? `rotate(-90, ${x}, ${y})` : undefined}
              className="raster-chart__tick raster-line__gap"
              aria-hidden="true"
            >
              {labels.noData}
            </text>
          ))}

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
          avoid={{ runs: pos.map((row) => row.filter((p) => p !== null)), boxes: gaps.boxes }}
        />
      </g>
    </SvgChartFrame>
  );
}
