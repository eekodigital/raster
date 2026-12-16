import { markerPath } from "../../utils/chart-math.js";
import { lineStyleModifier } from "./line-style.js";
import type { LineStyle } from "./line-style.js";

export type ChartLegendItem = {
  label: string;
  color: string;
  /** The series' line style, repeated on the swatch's line. */
  lineStyle?: LineStyle;
};

type ChartLegendProps = {
  items: ChartLegendItem[];
  /** `line` for line/area/bar/radar series, `dot` for points and segments. */
  swatch?: "line" | "dot";
  /** Draw each series' marker shape (charts whose points use `markerPath`). */
  marker?: boolean;
  /** Widen marker swatches even with no dashed or dotted series (dense lines have no markers). */
  wide?: boolean;
};

/**
 * HTML legend for multi-series charts. Swatches are inline SVG (not CSS
 * backgrounds) so forced-colours mode can restyle them to match the marks,
 * and they repeat the marks' dash pattern and marker shape. A line swatch
 * with a marker (`--marker`) takes its line's pattern in forced colours; one
 * without takes its bar's.
 *
 * When any series has a dashed or dotted `lineStyle` (or `wide` is set), every
 * line swatch with a marker is 32 px wide (`--wide`): the marker, then 23 px of
 * line, 2 px wide like the plotted one, so a whole period of each pattern
 * shows. The line is drawn from the label's side towards the marker, so every
 * pattern starts on a mark flush with the swatch's edge and every label sits
 * the same distance away, whatever the style. Otherwise
 * swatches are 16 px, the marker on the line's middle.
 */
export function ChartLegend({
  items,
  swatch = "line",
  marker = false,
  wide: widen = false,
}: ChartLegendProps) {
  const line = swatch === "line";
  const styles = items.map((item) => lineStyleModifier("raster-legend__line", item.lineStyle));
  const wide = line && marker && (widen || styles.some(Boolean));
  const className = `raster-legend__swatch${line && marker ? " raster-legend__swatch--marker" : ""}${wide ? " raster-legend__swatch--wide" : ""}`;
  return (
    <div className="raster-legend">
      {items.map((item, i) => (
        <span key={item.label} className="raster-legend__item">
          <svg
            className={className}
            width={wide ? 32 : line ? 16 : 8}
            height={8}
            aria-hidden="true"
            data-series={(i % 8) + 1}
          >
            {line && (
              <line
                className={`raster-legend__line${styles[i]}`}
                x1={wide ? 32 : 2}
                x2={wide ? 9 : 14}
                y1={4}
                y2={4}
                stroke={item.color}
              />
            )}
            {marker ? (
              <path
                className="raster-legend__marker"
                d={markerPath(i, wide ? 3.5 : line ? 8 : 4, 4, 3)}
                fill={item.color}
              />
            ) : (
              !line && <circle cx={4} cy={4} r={4} fill={item.color} />
            )}
          </svg>
          {item.label}
        </span>
      ))}
    </div>
  );
}
