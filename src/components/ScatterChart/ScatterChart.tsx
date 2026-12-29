import {
  extent,
  labelSkip,
  linearScale,
  markerPath,
  niceExtent,
  ticks,
  valueAxisMargin,
} from "../../utils/chart-math.js";
import { isPresent } from "../../utils/data.js";
import { markParts, type NumberFormat } from "../../utils/labels.js";
import type { XAxis, XTick } from "../../utils/time.js";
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

export type ScatterPoint = {
  /** A missing coordinate (`null`, `undefined`, `NaN` or `±Infinity`) leaves the point undrawn and not focusable; the table reads "No data" for it. */
  x: number | null;
  y: number | null;
  label?: string;
};

export type ScatterSeries = {
  name: string;
  data: ScatterPoint[];
  color?: string;
};

type GridOption = "horizontal" | "vertical" | "both" | "none";

export type ScatterPointIndex = { series: number; point: number };

export type ScatterChartProps = ChartFrameOptions &
  PlotSizeOptions & {
    /** Single series — pass an array of points. */
    data?: ScatterPoint[];
    /** Multi-series — pass named series. */
    series?: ScatterSeries[];
    xLabel?: string;
    yLabel?: string;
    grid?: GridOption;
    /** Formats y values, and x values unless `formatX` is set. Default: `Intl.NumberFormat(labels.locale)`. */
    formatValue?: NumberFormat;
    /**
     * Formats x values in ticks, point names, the table and the summary, e.g.
     * dates from epoch ms. Default: `formatValue`.
     */
    formatX?: NumberFormat;
    /**
     * A date axis for x: `timeAxis(points.map((p) => p.x))` from
     * `@eekodigital/raster/time`, with x values as epoch ms. Ticks fall on
     * calendar boundaries and x values are worded as dates. Overrides `formatX`.
     */
    xAxis?: XAxis;
    /**
     * Called when a mark is clicked (or activated with Enter/Space), with its
     * index (as `onSelect` gives it), value (its y) and point. Passing this (or
     * `onSelect`/`selectedIndex`) makes marks toggle buttons.
     */
    onMarkClick?: (mark: MarkClick<ScatterPointIndex, ScatterPoint>) => void;
    /** `point` is the index in the series' `data`. */
    selectedIndex?: ScatterPointIndex | null;
    onSelect?: (index: ScatterPointIndex | null) => void;
    /** Targets, thresholds or goals: dashed, labelled lines across y (or x with `axis: "x"`), named in the summary and table caption. */
    referenceLines?: NumericReferenceLine[];
  };

// The left margin fits the value axis's labels.
const MARGIN = { top: 8, right: 8, bottom: 40 };

/**
 * A scale range for points: min–max with 4% room each side (not crossing
 * zero), rounded out to whole ticks, so no point sits on an axis.
 */
function padded(min: number, max: number): [number, number] {
  // One value, or identical values, have no width: open it around the value
  // (by half of it, or by 1 at zero) so the axis still has two distinct ticks.
  if (min === max) {
    const half = Math.abs(min) / 2 || 1;
    [min, max] = [min - half, max + half];
  }
  const pad = (max - min) * 0.04;
  return niceExtent(
    min >= 0 ? Math.max(0, min - pad) : min - pad,
    max <= 0 ? Math.min(0, max + pad) : max + pad,
    5,
  );
}

export function ScatterChart({
  data,
  series: seriesProp,
  xLabel,
  yLabel,
  grid = "both",
  formatValue,
  formatX,
  xAxis,
  onMarkClick,
  selectedIndex,
  onSelect,
  height,
  aspectRatio,
  labels: labelOverrides,
  referenceLines = [],
  ...frame
}: ScatterChartProps) {
  const { plotRef, labels, n, format, tableFormat, tickFormat, tooltip, describe } = useChart(
    labelOverrides,
    formatValue,
  );
  const selection = useSelection<ScatterPointIndex>(selectedIndex, onSelect, labels);
  const interactive = !!(onMarkClick || onSelect || selectedIndex !== undefined);

  const fx = xAxis ? (v: number) => xAxis.format(v, labels.locale) : (formatX ?? format);
  const series: ScatterSeries[] = seriesProp ?? (data ? [{ name: "Data", data }] : []);
  const named = !!seriesProp;
  const hasPointLabels = series.some((s) => s.data.some((p) => p.label));
  // A point with a missing coordinate isn't drawn or focusable, and is counted as missing.
  const isDrawn = (p: ScatterPoint) => isPresent(p.x) && isPresent(p.y);
  // Keyboard order follows x, so Left/Right match the drawing.
  const order = series.map((s) =>
    s.data
      .map((_, i) => i)
      .filter((i) => isDrawn(s.data[i]))
      .sort((a, b) => s.data[a].x! - s.data[b].x!),
  );
  const allPoints = series.flatMap((s) => s.data.filter(isDrawn)) as { x: number; y: number }[];
  const missing = series.reduce((total, s) => total + s.data.length, 0) - allPoints.length;

  // The data's range (for the summary), and the scales' range, which also
  // reaches every reference line.
  const xs = allPoints.map((p) => p.x);
  const ys = allPoints.map((p) => p.y);
  const [dataXMin, dataXMax] = xs.length ? extent(xs) : [0, 1];
  const [dataYMin, dataYMax] = ys.length ? extent(ys) : [0, 1];
  // Rounded out to whole ticks, so no point sits on the axis corner or beyond
  // the last tick. A date axis keeps the data's own range.
  const xRange = extent([dataXMin, dataXMax, ...referenceValues(referenceLines, "x")]);
  const [xMin, xMax] = xAxis ? xRange : padded(...xRange);
  const [yMin, yMax] = padded(
    ...extent([dataYMin, dataYMax, ...referenceValues(referenceLines, "y")]),
  );
  const yTicks = ticks(yMin, yMax, 5);
  const tickText = tickFormat(yTicks);
  const left = valueAxisMargin(yTicks.map(tickText), yLabel);

  const size = plotSize(useContainerWidth(plotRef, 720), { height, aspectRatio }, 240);
  const plotWidth = size.width - left - MARGIN.right;
  const plotHeight = size.height - MARGIN.top - MARGIN.bottom;

  // A date axis places points and ticks on its own (calendar) scale.
  const xScale = xAxis
    ? (v: number) => xAxis.at(v, plotWidth)
    : linearScale([xMin, xMax], [0, plotWidth]);
  const yScale = linearScale([yMin, yMax], [plotHeight, 0]);
  const xTicks = xAxis ? [] : ticks(xMin, xMax, 5);
  const fxTick = formatX ?? (xAxis ? fx : tickFormat(xTicks));
  const fxTable = formatX ?? (xAxis ? fx : tableFormat);
  // Custom x labels (e.g. dates) can be wider than numbers: thin by their
  // estimated width (7 px a character, plus a gap).
  const xTickSkip = labelSkip(
    xTicks.length,
    plotWidth,
    formatX ? Math.max(40, ...xTicks.map((t) => fxTick(t).length * 7 + 12)) : 40,
  );
  const xLabels: XTick[] = xAxis
    ? xAxis.ticks(plotWidth, labels.locale)
    : xTicks
        .filter((_, i) => i % xTickSkip === 0)
        .map((t) => ({ x: xScale(t), text: fxTick(t), anchor: "middle" }));
  const xGrid = xAxis ? xLabels.map((t) => t.x) : xTicks.map(xScale);

  const showHGrid = grid === "horizontal" || grid === "both";
  const showVGrid = grid === "vertical" || grid === "both";

  const activate = interactive
    ? (si: number, item: number) => {
        const pi = order[si][item];
        selection.toggle({ series: si, point: pi });
        const p = series[si].data[pi];
        onMarkClick?.({ index: { series: si, point: pi }, value: p.y!, datum: p });
      }
    : undefined;

  const roving = useRovingFocus({
    counts: order.map((o) => o.length),
    itemKeys: HORIZONTAL_KEYS,
    rowKeys: VERTICAL_KEYS,
    onActivate: activate,
  });

  const references = placeReferences(
    "ScatterChart",
    // With no point there is no axis for a line to sit on.
    allPoints.length === 0 ? [] : referenceLines,
    (r) =>
      Number.isFinite(r.value)
        ? r.axis === "x"
          ? [xScale(r.value), fx(r.value)]
          : [yScale(r.value), format(r.value)]
        : null,
    plotWidth,
    plotHeight,
    labels,
  );
  const referenceTexts = references.map((r) => r.text);

  const summary = describe({
    type: "scatter",
    series: series.length,
    points: allPoints.length,
    missing,
    x: allPoints.length ? [fx(dataXMin), fx(dataXMax)] : undefined,
    y: allPoints.length ? [format(dataYMin), format(dataYMax)] : undefined,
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
      tooltip={tooltip}
      legend={
        series.length > 1 && (
          <ChartLegend
            swatch="dot"
            marker
            items={series.map((s, i) => ({ label: s.name, color: s.color ?? seriesColor(i) }))}
          />
        )
      }
      table={{
        caption: referenceCaption(labels.tableCaption(frame.title), referenceTexts, labels),
        // A point may have no label and a multi-series row no unique key, so
        // no cell is guaranteed to identify its row.
        rowHeaders: false,
        headers: [
          ...(series.length > 1 ? [labels.seriesColumn] : []),
          ...(hasPointLabels ? [labels.labelColumn] : []),
          xLabel ?? labels.xColumn,
          yLabel ?? labels.yColumn,
        ],
        rows: series.flatMap((s, si) =>
          s.data.map((p, i) => ({
            key: `${si}-${i}`,
            cells: [
              ...(series.length > 1 ? [s.name] : []),
              ...(hasPointLabels ? [p.label ?? ""] : []),
              isPresent(p.x) ? fxTable(p.x) : labels.noData,
              isPresent(p.y) ? tableFormat(p.y) : labels.noData,
            ],
          })),
        ),
      }}
    >
      <g transform={`translate(${left}, ${MARGIN.top})`}>
        {(allPoints.length === 0 ? [] : yTicks).map((tick) => (
          <g key={`y-${tick}`} transform={`translate(0, ${yScale(tick)})`}>
            {showHGrid && <line x1={0} x2={plotWidth} className="raster-chart__grid" />}
            <text x={-8} dy="0.35em" textAnchor="end" className="raster-chart__tick">
              {tickText(tick)}
            </text>
          </g>
        ))}

        {showVGrid &&
          allPoints.length > 0 &&
          xGrid.map((gx, i) => (
            <line
              key={`xg-${i}`}
              x1={gx}
              x2={gx}
              y1={0}
              y2={plotHeight}
              className="raster-chart__grid"
            />
          ))}
        {(allPoints.length === 0 ? [] : xLabels).map((t, i) => (
          <text
            key={`x-${i}`}
            x={t.x}
            y={plotHeight + 16}
            textAnchor={t.anchor}
            className="raster-chart__tick"
          >
            {t.text}
          </text>
        ))}

        {/* With no point there is nothing to scale: no axes, ticks, gridlines or titles. */}
        {allPoints.length > 0 && (
          <>
            <line
              x1={0}
              x2={plotWidth}
              y1={plotHeight}
              y2={plotHeight}
              className="raster-chart__axis"
            />
            <line x1={0} x2={0} y1={0} y2={plotHeight} className="raster-chart__axis" />
          </>
        )}

        {xLabel && allPoints.length > 0 && (
          <text
            x={plotWidth / 2}
            y={plotHeight + 32}
            textAnchor="middle"
            className="raster-chart__tick raster-chart__axis-title"
          >
            {xLabel}
          </text>
        )}
        {yLabel && allPoints.length > 0 && (
          <text
            x={-plotHeight / 2}
            y={12 - left}
            textAnchor="middle"
            transform="rotate(-90)"
            className="raster-chart__tick raster-chart__axis-title"
          >
            {yLabel}
          </text>
        )}

        {series.map((s, si) => {
          const color = s.color ?? seriesColor(si);
          const points = order[si].map((pi, item) => {
            const p = s.data[pi] as { x: number; y: number; label?: string };
            const x = fx(p.x);
            const selected = selection.isSelected({ series: si, point: pi });
            return (
              <path
                key={pi}
                d={markerPath(si, xScale(p.x), yScale(p.y), 4)}
                fill={color}
                className="raster-scatter__point"
                style={{ animationDelay: `${Math.min(pi, 50) * 20}ms` }}
                {...markProps({
                  label: labels.mark(
                    markParts({
                      series: series.length > 1 ? s.name : undefined,
                      x: p.label ? `${p.label} (${x})` : x,
                      value: format(p.y),
                      index: item,
                      count: order[si].length,
                    }),
                    n,
                  ),
                  row: si,
                  item,
                  roving,
                  tooltip,
                  onActivate: activate,
                  selected,
                  dimmed: selection.selected !== null && !selected,
                })}
              />
            );
          });
          return named ? (
            <g
              key={si}
              role="group"
              aria-label={labels.series(s.name, order[si].length, n)}
              data-series={(si % 8) + 1}
            >
              {points}
            </g>
          ) : (
            <g key={si} data-series={1}>
              {points}
            </g>
          );
        })}
        {allPoints.length === 0 && (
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
            boxes: allPoints.map((p): Box => {
              const [x, y] = [xScale(p.x), yScale(p.y)];
              return [x - 4, y - 4, x + 4, y + 4];
            }),
          }}
        />
      </g>
    </SvgChartFrame>
  );
}
