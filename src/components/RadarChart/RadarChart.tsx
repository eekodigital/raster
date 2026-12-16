import { clamp, extent, markerPath, TICK_CHAR, truncateLabel } from "../../utils/chart-math.js";
import type { NumberFormat } from "../../utils/labels.js";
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
  data: number[];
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
  const { plotRef, labels, n, format, tooltip, describe } = useChart(labelOverrides, formatValue);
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
  // One value per axis: extra values have no axis to sit on; missing ones aren't drawn.
  const data = series.map((s) => s.data.slice(0, count));
  const values = data.flat();
  const maxVal = maxProp ?? Math.max(...values, 1);

  const activate = interactive
    ? (si: number, pi: number) => {
        selection.toggle({ series: si, point: pi });
        onMarkClick?.({ index: { series: si, point: pi }, value: data[si][pi], datum: undefined });
      }
    : undefined;

  const roving = useRovingFocus({
    counts: data.map((d) => d.length),
    itemKeys: HORIZONTAL_KEYS,
    rowKeys: VERTICAL_KEYS,
    wrap: true,
    onActivate: activate,
  });

  const [minVal, maxData] = values.length ? extent(values) : [0, 0];
  const summary = describe({
    type: "radar",
    series: series.length,
    points: values.length,
    x: count ? [axes[0], axes[count - 1]] : undefined,
    y: values.length ? [format(minVal), format(maxData)] : undefined,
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
          cells: [axis, ...data.map((d) => (d[i] === undefined ? "" : format(d[i])))],
        })),
      }}
    >
      {gridLevels.map((r) => (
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
        const points = data[si].map((v, i) =>
          polarToCartesian(c, c, (v / maxVal) * radius, i, count),
        );
        const polygon = points.map((p) => `${p.x},${p.y}`).join(" ");

        return (
          <g
            key={s.name}
            role="group"
            aria-label={labels.series(s.name, data[si].length, n)}
            data-series={(si % 8) + 1}
          >
            <polygon points={polygon} fill={color} className="raster-radar__area" />
            <polygon
              points={polygon}
              stroke={color}
              className={`raster-radar__line${lineStyleModifier("raster-radar__line", s.lineStyle)}`}
            />
            {points.map((p, pi) => {
              const selected = selection.isSelected({ series: si, point: pi });
              return (
                <path
                  key={pi}
                  d={markerPath(si, p.x, p.y, 3.5)}
                  fill={color}
                  className="raster-radar__point"
                  {...markProps({
                    label: labels.mark(
                      {
                        series: s.name,
                        x: axes[pi],
                        y: format(data[si][pi]),
                        index: pi,
                        count: data[si].length,
                      },
                      n,
                    ),
                    row: si,
                    item: pi,
                    roving,
                    tooltip,
                    onActivate: activate,
                    selected,
                    dimmed: selection.selected !== null && !selected,
                  })}
                />
              );
            })}
          </g>
        );
      })}
    </SvgChartFrame>
  );
}
