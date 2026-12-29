import { clamp, markerPath, TICK_CHAR, truncateLabel } from "../../utils/chart-math.js";
import { domain, normalise, presentOf, warnDev } from "../../utils/data.js";
import type { Maybe } from "../../utils/data.js";
import { markParts, type NumberFormat } from "../../utils/labels.js";
import { seriesColor } from "../../utils/palette.js";

import { useContainerWidth } from "../../utils/use-container-width.js";
import { HORIZONTAL_KEYS, VERTICAL_KEYS, useRovingFocus } from "../../utils/use-roving-focus.js";
import { useSelection } from "../../utils/use-selection.js";
import { SvgChartFrame } from "../shared/ChartFrame.js";
import type { ChartFrameOptions } from "../shared/ChartFrame.js";
import { ChartLegend } from "../shared/ChartLegend.js";
import { lineStyleModifier } from "../shared/line-style.js";
import type { LineStyle } from "../shared/line-style.js";
export type { LineStyle };
import { markProps, useChart } from "../shared/use-chart.js";
import type { MarkClick } from "../shared/use-chart.js";

export type RadarSeries = {
  name: string;
  /**
   * One value per axis. A missing value (`null`, `undefined`, `NaN` or
   * `±Infinity`) breaks the outline at its axis, draws no point and reads
   * "No data"; values beyond the axes are ignored. A negative value is invalid:
   * it is treated like a missing one, but reads its real value and "cannot be drawn",
   * with a warning in development; so is a value above `max`.
   */
  data: (number | null)[];
  color?: string;
  /**
   * How the outline is drawn. The legend swatch repeats it, so series that
   * differ only by colour can be told apart. Default: `"solid"`.
   */
  lineStyle?: LineStyle;
};

export type RadarPointIndex = { series: number; point: number };

export type RadarChartProps = ChartFrameOptions & {
  axes: string[];
  series: RadarSeries[];
  /**
   * The value at the outer ring; the centre is 0. Must be above 0, otherwise
   * it is ignored with a warning in development. Default: the largest value
   * (at least 1; negative values don't count). A value above `max` cannot be
   * drawn: like a negative one, it draws nothing and reads its real value and
   * "cannot be drawn". The summary gives the scale ("Value axis from 0 to 10.").
   */
  max?: number;
  /** Fixed diameter in px. Omit to fill the container's width. */
  size?: number;
  levels?: number;
  /** Formats values in marks and the table. Default: `Intl.NumberFormat(labels.locale)`. */
  formatValue?: NumberFormat;
  /**
   * Called when a mark is clicked (or activated with Enter/Space), with its
   * index (as `onSelect` gives it), value and no datum. Passing this (or
   * `onSelect`/`selectedIndex`) makes marks toggle buttons.
   */
  onMarkClick?: (mark: MarkClick<RadarPointIndex>) => void;
  selectedIndex?: RadarPointIndex | null;
  onSelect?: (index: RadarPointIndex | null) => void;
};

function polarToCartesian(cx: number, cy: number, r: number, angleIndex: number, total: number) {
  const angle = (Math.PI * 2 * angleIndex) / total - Math.PI / 2;
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

export function RadarChart({
  axes,
  series,
  max: maxProp,
  size: sizeProp,
  levels = 4,
  formatValue,
  onMarkClick,
  selectedIndex,
  onSelect,
  labels: labelOverrides,
  ...frame
}: RadarChartProps) {
  const { plotRef, labels, n, format, tableFormat, tooltip, describe } = useChart(
    labelOverrides,
    formatValue,
  );
  const selection = useSelection<RadarPointIndex>(selectedIndex, onSelect, labels);
  const interactive = !!(onMarkClick || onSelect || selectedIndex !== undefined);

  const measured = useContainerWidth(plotRef, 300);
  const size = sizeProp ?? measured;
  const c = size / 2;
  const count = axes.length;
  // Axis labels sit outside the web, anchored away from the centre. Labels to
  // the sides need room for their width: the margin fits the longest (40 px
  // to 30% of the chart), and longer ones are cut with an ellipsis.
  const cos = (i: number) => Math.cos((Math.PI * 2 * i) / count - Math.PI / 2);
  const sideRoom = Math.max(
    0,
    ...axes.map((a, i) => (Math.abs(cos(i)) > 0.3 ? a.length * TICK_CHAR : 0)),
  );
  const margin = clamp(sideRoom + 14, 40, size * 0.3);
  const radius = Math.max(size / 2 - margin, 0);
  // One value per axis: extra values have no axis to sit on; a missing one is null and isn't drawn.
  const given = series.map((s) =>
    normalise(s.data as Maybe[], count, `RadarChart series "${s.name}"`, "axes"),
  );
  // A value the chart cannot draw (negative, or above an author's `max`) is treated as missing
  // (nothing drawn) but keeps its real value, which its name and the table give with
  // "cannot be drawn". `data` is what is drawn.
  const nonNegative = given.map((row, si) =>
    row.map((v, i) => {
      if (v === null || v >= 0) return v;
      warnDev(
        `RadarChart: "${series[si].name}", "${axes[i]}" is ${v}; the scale starts at 0, so it is not drawn.`,
      );
      return null;
    }),
  );
  // The scale runs from the centre (0) to `max`; a `max` that can't be a scale is ignored.
  const auto = Math.max(domain(nonNegative.flat())?.[1] ?? 1, 1);
  const validMax = maxProp !== undefined && Number.isFinite(maxProp) && maxProp > 0;
  if (maxProp !== undefined && !validMax)
    warnDev(`RadarChart: max is ${maxProp}; it must be a number above 0, so ${auto} is used.`);
  const maxVal = validMax ? maxProp : auto;
  const data = nonNegative.map((row, si) =>
    row.map((v, i) => {
      if (v === null || v <= maxVal) return v;
      warnDev(
        `RadarChart: "${series[si].name}", "${axes[i]}" is ${v}; the scale ends at ${maxVal}, so it is not drawn.`,
      );
      return null;
    }),
  );
  const hidden = (si: number, i: number) => given[si][i] !== null && data[si][i] === null;
  const present = presentOf(data.flat());
  const cannotDraw = presentOf(given.flat()).length - present.length;

  const cellOf = (si: number, i: number) =>
    hidden(si, i)
      ? `${tableFormat(given[si][i]!)}, ${labels.cannotDraw}`
      : data[si][i] === null
        ? labels.noData
        : tableFormat(data[si][i]!);

  const activate = interactive
    ? (si: number, pi: number) => {
        selection.toggle({ series: si, point: pi });
        // A missing or out-of-range value is selectable, but has no value to report.
        const value = data[si][pi];
        if (value !== null)
          onMarkClick?.({ index: { series: si, point: pi }, value, datum: undefined });
      }
    : undefined;

  const roving = useRovingFocus({
    counts: data.map((d) => d.length),
    itemKeys: HORIZONTAL_KEYS,
    rowKeys: VERTICAL_KEYS,
    wrap: true,
    onActivate: activate,
  });

  const range = domain(present);
  const summary = describe({
    type: "radar",
    series: series.length,
    points: present.length,
    missing: data.flat().length - present.length - cannotDraw,
    cannotDraw,
    x: count ? [axes[0], axes[count - 1]] : undefined,
    y: range ? [format(range[0]), format(range[1])] : undefined,
    // The scale is part of what the chart says: with no visible numbers, a value's place on it is its only meaning.
    yAxis: present.length > 0 ? [format(0), format(maxVal)] : undefined,
  });

  const gridLevels = Array.from({ length: levels }, (_, i) => ((i + 1) / levels) * radius);

  return (
    <SvgChartFrame
      {...frame}
      labels={labels}
      summary={summary}
      plotRef={plotRef}
      plotStyle={sizeProp ? { width: sizeProp, height: sizeProp } : { aspectRatio: "1" }}
      width={size}
      height={size}
      selection={selection}
      tooltip={tooltip}
      legend={
        series.length > 1 && (
          <ChartLegend
            marker
            items={series.map((s, i) => ({
              label: s.name,
              color: s.color ?? seriesColor(i),
              lineStyle: s.lineStyle,
            }))}
          />
        )
      }
      table={{
        caption: labels.tableCaption(frame.title),
        headers: [labels.axisColumn, ...series.map((s) => s.name)],
        rows: axes.map((axis, i) => ({
          key: i,
          cells: [axis, ...data.map((_, si) => cellOf(si, i))],
        })),
      }}
    >
      {(present.length === 0 ? [] : gridLevels).map((r) => (
        <polygon
          key={r}
          points={Array.from({ length: count }, (_, i) => polarToCartesian(c, c, r, i, count))
            .map((p) => `${p.x},${p.y}`)
            .join(" ")}
          className="raster-radar__grid"
        />
      ))}

      {axes.map((axis, i) => {
        const end = polarToCartesian(c, c, radius, i, count);
        const labelPos = polarToCartesian(c, c, radius + 8, i, count);
        const [x, y] = [cos(i), Math.sin((Math.PI * 2 * i) / count - Math.PI / 2)];
        return (
          <g key={axis}>
            <line x1={c} y1={c} x2={end.x} y2={end.y} className="raster-chart__axis" />
            <text
              x={labelPos.x}
              y={labelPos.y}
              // Away from the centre: beside the axis end, above or below it.
              textAnchor={x > 0.3 ? "start" : x < -0.3 ? "end" : "middle"}
              dy={y < -0.3 ? "0" : y > 0.3 ? "0.8em" : "0.35em"}
              className="raster-chart__tick raster-radar__label"
            >
              {Math.abs(x) > 0.3 ? truncateLabel(axis, margin - 14) : axis}
            </text>
          </g>
        );
      })}

      {series.map((s, si) => {
        const color = s.color ?? seriesColor(si);
        const row = data[si];
        const points = row.map((v, i) =>
          v === null ? null : polarToCartesian(c, c, (v / maxVal) * radius, i, count),
        );
        const text = (ps: { x: number; y: number }[]) => ps.map((p) => `${p.x},${p.y}`).join(" ");
        // The outline is one ring; a missing value breaks it at its axis. Each
        // run of present points, read round the ring, is an open outline,
        // filled as a sector back to the centre.
        const start = row.findIndex((v) => v === null);
        const outline: { x: number; y: number }[][] = [];
        if (start >= 0) {
          // Start just after a missing value, so no run is split by the ring's seam.
          let joined = false;
          for (let k = 1; k <= count; k++) {
            const p = points[(start + k) % count];
            if (!p) joined = false;
            else {
              if (!joined) outline.push([]);
              outline[outline.length - 1].push(p);
              joined = true;
            }
          }
        }
        const lineClass = `raster-radar__line${lineStyleModifier("raster-radar__line", s.lineStyle)}`;

        return (
          <g
            key={si}
            role="group"
            aria-label={labels.series(s.name, presentOf(row).length, n)}
            data-series={(si % 8) + 1}
          >
            {start < 0 ? (
              <>
                <polygon
                  points={text(points as { x: number; y: number }[])}
                  fill={color}
                  className="raster-radar__area"
                />
                <polygon
                  points={text(points as { x: number; y: number }[])}
                  stroke={color}
                  className={lineClass}
                />
              </>
            ) : (
              outline.length > 0 && (
                <>
                  <path
                    d={outline.map((r) => `M${c} ${c}L${text(r).replaceAll(" ", "L")}Z`).join("")}
                    fill={color}
                    className="raster-radar__area"
                  />
                  <path
                    d={outline.map((r) => `M${text(r).replaceAll(" ", "L")}`).join("")}
                    stroke={color}
                    className={lineClass}
                  />
                </>
              )
            )}
            {points.map((p, pi) => {
              const selected = selection.isSelected({ series: si, point: pi });
              const mark = markProps({
                label: labels.mark(
                  markParts({
                    series: series.length > 1 ? s.name : undefined,
                    x: axes[pi],
                    value: hidden(si, pi)
                      ? format(given[si][pi]!)
                      : data[si][pi] === null
                        ? labels.noData
                        : format(data[si][pi]!),
                    state: hidden(si, pi) ? labels.cannotDraw : undefined,
                    index: pi,
                    count,
                  }),
                  n,
                ),
                row: si,
                item: pi,
                roving,
                tooltip,
                onActivate: activate,
                selected,
                dimmed: selection.selected !== null && !selected,
              });
              if (!p) {
                // A missing value draws no point; its stop is a guide along its axis, shown on focus and hover.
                const end = polarToCartesian(c, c, radius, pi, count);
                return (
                  <path
                    key={pi}
                    d={`M${c} ${c}L${end.x} ${end.y}`}
                    className="raster-missing"
                    {...mark}
                  />
                );
              }
              return (
                <path
                  key={pi}
                  d={markerPath(si, p.x, p.y, 3.5)}
                  fill={color}
                  className="raster-radar__point"
                  {...mark}
                />
              );
            })}
          </g>
        );
      })}

      {present.length === 0 && (
        <text
          x={c}
          y={c}
          dy="0.35em"
          textAnchor="middle"
          className="raster-chart__tick raster-chart__no-data"
        >
          {cannotDraw > 0 ? labels.cannotDrawCount(cannotDraw, n) : labels.noData}
        </text>
      )}
    </SvgChartFrame>
  );
}
