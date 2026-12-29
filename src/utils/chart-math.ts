/**
 * Chart math utilities. No D3 dependency — pure TypeScript.
 */

/** Clamp a value between min and max. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Get [min, max] of an array. */
/** Where `value` sits between `min` and `max`, clamped to 0–1 (0 for an empty range). */
export function fraction(value: number, min: number, max: number): number {
  return max > min ? clamp((value - min) / (max - min), 0, 1) : 0;
}

export function extent(values: number[]): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** Sum an array of numbers. */
export function sum(values: number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

/**
 * Linear scale: maps a value from [domainMin, domainMax] to [rangeMin, rangeMax].
 * Returns a function for reuse.
 */
export function linearScale(
  domain: [number, number],
  range: [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const dSpan = d1 - d0;
  if (dSpan === 0) return () => (r0 + r1) / 2;
  return (value: number) => r0 + ((value - d0) / dSpan) * (r1 - r0);
}

/**
 * Band scale: maps categorical indices to evenly-spaced bands.
 * Returns { offset(index), bandwidth } where offset gives the start position
 * of the band at the given index.
 */
export function bandScale(
  count: number,
  range: [number, number],
  padding = 0.1,
): { offset: (index: number) => number; bandwidth: number } {
  const [r0, r1] = range;
  const totalWidth = r1 - r0;
  const step = totalWidth / (count + padding * 2);
  const bandwidth = step * (1 - padding);
  const paddingOffset = step * padding;

  return {
    offset: (index: number) => r0 + paddingOffset + index * step,
    bandwidth,
  };
}

/** The round number (1, 2 or 5 × a power of ten) nearest `raw`. */
function nice(raw: number): number {
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const residual = raw / magnitude;
  return (residual <= 1.5 ? 1 : residual <= 3.5 ? 2 : residual <= 7.5 ? 5 : 10) * magnitude;
}

/** A round step for about `count` ticks across min–max. */
const niceStep = (min: number, max: number, count: number) => nice((max - min) / count);

/**
 * `v` rounded to a digit below `step`'s: clears floating-point drift (0.1 × 3
 * = 0.30000000000000004) at any scale, where a fixed number of decimals would
 * merge ticks on a narrow axis.
 */
function snap(v: number, step: number): number {
  const scale = 10 ** Math.max(0, 1 - Math.floor(Math.log10(step)));
  // + 0 turns -0 into 0.
  return Math.round(v * scale) / scale + 0;
}

/**
 * How many `step`s `v` is, rounded to a whole number when within a millionth
 * of one: 0.3 / 0.1 is 2.9999999999999996, and a quotient in the millions
 * drifts further.
 */
function steps(v: number, step: number): number {
  const q = v / step;
  return Math.abs(q - Math.round(q)) < 1e-6 ? Math.round(q) : q;
}

/**
 * Generate nice tick values between min and max.
 */
export function ticks(min: number, max: number, count: number): number[] {
  if (count <= 0) return [];
  if (min === max) return [min];

  const step = niceStep(min, max, count);
  const result: number[] = [];
  for (let k = Math.ceil(steps(min, step)); k <= Math.floor(steps(max, step)); k++) {
    result.push(snap(k * step, step));
  }
  return result;
}

/**
 * min–max widened out to whole steps of its `count` ticks, so the first and
 * last ticks sit on the ends of the axis and no mark is beyond them.
 */
export function niceExtent(min: number, max: number, count: number): [number, number] {
  if (count <= 0 || !(max > min)) return [min, max];
  // Widening can change the step; repeat until the ends sit on its ticks.
  for (let i = 0; i < 4; i++) {
    const step = niceStep(min, max, count);
    let lo = snap(Math.floor(steps(min, step)) * step, step);
    let hi = snap(Math.ceil(steps(max, step)) * step, step);
    // Rounding must never cut a value off.
    if (lo > min) lo = snap(lo - step, step);
    if (hi < max) hi = snap(hi + step, step);
    if (lo === min && hi === max) break;
    [min, max] = [lo, hi];
  }
  return [min, max];
}

// The least room between a fitted axis's ends and any value, as a fraction of
// the axis: about 8 px at the default height. A fraction of the axis, not px,
// so the same data gets the same axis at any size.
const ROOM = 0.05;

/**
 * A value axis fitted to `values` rather than starting at 0, with about
 * `count` ticks. Values that aren't finite are ignored; with none left the
 * axis is 0–1.
 *
 * The range is rounded out to whole ticks. Where a value would sit on an end,
 * or closer to it than `room` (a fraction of the axis), that end gets one more
 * tick, so no point touches the axis line or the top gridline. An end at 0
 * stays there, so the axis never crosses 0 unless the values do.
 *
 * Equal values, or a spread under a billionth of their size (too small to
 * label), are flat: the axis runs two ticks either side of them, a tick being
 * about a tenth of their size (1, 2 or 5 × a power of ten; 0.5 at 0). The line
 * sits on the middle gridline, or within half a tick of it when the value
 * isn't a multiple of the tick.
 */
export function fitExtent(values: number[], count: number, room = ROOM): [number, number] {
  const [min, max] = extent(values.filter(Number.isFinite));
  if (min > max) return [0, 1];
  if (max - min <= Math.max(Math.abs(min), Math.abs(max)) * 1e-9) {
    const mid = (min + max) / 2;
    const step = mid ? nice(Math.abs(mid) / 10) : 0.5;
    const centre = Math.round(mid / step) * step;
    return [snap(centre - 2 * step, step), snap(centre + 2 * step, step)];
  }
  let [lo, hi] = niceExtent(min, max, count);
  // Push an end out past a value that's too close, then round out again
  // (which can take a larger step) until both ends are clear.
  for (let i = 0; i < 4; i++) {
    const gap = room * (hi - lo);
    const a = lo && min - lo < gap ? min - gap : lo;
    const b = hi && hi - max < gap ? max + gap : hi;
    if (a === lo && b === hi) break;
    [lo, hi] = niceExtent(min >= 0 ? Math.max(0, a) : a, max <= 0 ? Math.min(0, b) : b, count);
  }
  return [lo, hi];
}

/**
 * Compute a label skip factor so that labels don't overlap.
 * Returns `n` where only every nth label should be rendered.
 *
 * @param count Total number of labels
 * @param availableWidth Available width in SVG units for all labels
 * @param minSpacing Minimum width per label in SVG units (default 30)
 */
export function labelSkip(count: number, availableWidth: number, minSpacing = 30): number {
  if (count <= 1) return 1;
  const perLabel = availableWidth / count;
  if (perLabel >= minSpacing) return 1;
  return Math.ceil(minSpacing / perLabel);
}

/** An axis label: its x in px, its text and how it anchors there. */
export type AxisTick = { x: number; text: string; anchor: "start" | "middle" | "end" };

/** Estimated px per character of the 0.75rem tick font. */
export const TICK_CHAR = 7;

/** `words` on at most `count` lines, in order, the longest line as short as it can be. */
function wrapWords(words: string[], count: number): string[] {
  for (let limit = Math.max(...words.map((w) => w.length)); ; limit++) {
    const lines: string[] = [];
    for (const word of words) {
      const last = lines.length - 1;
      if (last >= 0 && lines[last].length + 1 + word.length <= limit) lines[last] += ` ${word}`;
      else lines.push(word);
    }
    if (lines.length <= count) return lines;
  }
}

/** Line height of wrapped text in the plot, in em. */
export const LINE_HEIGHT = 1.2;

/**
 * `text` wrapped and sized to sit in the middle of a circle of `radius` px, so that it stays
 * inside it: at the tick font's 12px on as few lines as fit, else at 11px, else at 10px. Widths
 * are estimated, as for tick labels. When nothing fits at 10px it is given at 10px on the lines
 * that reach least far, and runs over: any smaller would not be readable.
 */
export function fitInCircle(text: string, radius: number): { lines: string[]; fontSize: number } {
  const words = text.split(" ");
  let best: { lines: string[]; fontSize: number; reach: number } | undefined;
  for (const fontSize of [12, 11, 10]) {
    for (let count = 1; count <= words.length; count++) {
      const lines = wrapWords(words, count);
      // The corner of a line's box that is farthest from the middle of the block.
      const reach = Math.max(
        ...lines.map((line, i) =>
          Math.hypot(
            (line.length * TICK_CHAR * fontSize) / 24,
            (Math.abs(i - (lines.length - 1) / 2) * LINE_HEIGHT + 0.5) * fontSize,
          ),
        ),
      );
      if (reach <= radius) return { lines, fontSize };
      if (!best || reach < best.reach) best = { lines, fontSize, reach };
    }
  }
  return { lines: best!.lines, fontSize: best!.fontSize };
}

/** Room for a rotated value-axis title, left of the tick labels. */
const AXIS_TITLE_ROOM = 18;

/**
 * Left margin for a value axis: its widest tick label (estimated), the 8 px
 * gap to the plot and 4 px to the edge, plus room for a rotated title.
 */
export function valueAxisMargin(labels: string[], title?: string): number {
  const widest = Math.max(1, ...labels.map((l) => l.length)) * TICK_CHAR;
  return widest + 12 + (title ? AXIS_TITLE_ROOM : 0);
}

/**
 * Whether axis labels leave at least 8 px between neighbours (by estimated
 * width, honouring each anchor), and `spacing` px between ticks if given.
 */
export function ticksFit(ticks: AxisTick[], spacing?: number): boolean {
  const span = (t: AxisTick) => {
    const w = t.text.length * TICK_CHAR;
    const x0 = t.anchor === "start" ? t.x : t.anchor === "end" ? t.x - w : t.x - w / 2;
    return [x0, x0 + w];
  };
  return ticks.every(
    (t, i) =>
      !i ||
      (span(t)[0] - span(ticks[i - 1])[1] >= 8 &&
        (spacing === undefined || t.x - ticks[i - 1].x >= spacing)),
  );
}

/**
 * Labels for `count` categories, thinned to every k-th for the smallest k
 * whose labels fit. The last category is always labelled; the label before
 * it is dropped if the two would touch. When even the first and last don't
 * fit, only the first is kept.
 */
export function categoryTicks(
  count: number,
  tick: (i: number) => AxisTick,
  spacing?: number,
): AxisTick[] {
  for (let k = 1; k < count; k++) {
    const out: AxisTick[] = [];
    for (let i = 0; i < count - 1; i += k) out.push(tick(i));
    const last = tick(count - 1);
    if (out.length > 1 && !ticksFit([out.at(-1)!, last], spacing)) out.pop();
    out.push(last);
    if (ticksFit(out, spacing)) return out;
  }
  return count ? [tick(0)] : [];
}

/** `text` cut with an ellipsis to fit `px` (by estimated width). */
export function truncateLabel(text: string, px: number): string {
  const max = Math.max(1, Math.floor(px / TICK_CHAR));
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Generate an SVG arc path for a donut/pie segment.
 * Angles in radians, 0 = top (12 o'clock), clockwise.
 */
export function arcPath(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
): string {
  // Convert from "0 = top, clockwise" to standard math angles
  const toX = (angle: number, r: number) => cx + r * Math.sin(angle);
  const toY = (angle: number, r: number) => cy - r * Math.cos(angle);

  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

  const outerStart = { x: toX(startAngle, outerRadius), y: toY(startAngle, outerRadius) };
  const outerEnd = { x: toX(endAngle, outerRadius), y: toY(endAngle, outerRadius) };
  const innerStart = { x: toX(endAngle, innerRadius), y: toY(endAngle, innerRadius) };
  const innerEnd = { x: toX(startAngle, innerRadius), y: toY(startAngle, innerRadius) };

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerStart.x} ${innerStart.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerEnd.x} ${innerEnd.y}`,
    "Z",
  ].join(" ");
}

/**
 * Simple arc path along a single radius (for stroke-based donut rendering).
 * Used with a thick stroke to simulate filled arc wedges.
 */
export function strokeArcPath(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
): string {
  const toX = (angle: number) => cx + radius * Math.sin(angle);
  const toY = (angle: number) => cy - radius * Math.cos(angle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  const sx = toX(startAngle);
  const sy = toY(startAngle);
  const ex = toX(endAngle);
  const ey = toY(endAngle);
  return `M ${sx} ${sy} A ${radius} ${radius} 0 ${largeArc} 1 ${ex} ${ey}`;
}

/**
 * Convert data values to angles for a pie/donut chart.
 * Returns start and end angles in radians for each slice.
 */
export function pieAngles(values: number[]): { start: number; end: number }[] {
  const total = sum(values);
  if (total === 0) return values.map(() => ({ start: 0, end: 0 }));

  const angles: { start: number; end: number }[] = [];
  let cumulative = 0;

  for (const v of values) {
    const start = cumulative;
    const sweep = (v / total) * Math.PI * 2;
    cumulative += sweep;
    angles.push({ start, end: start + sweep });
  }

  return angles;
}

type XY = { x: number; y: number };

/** Straight-line SVG path through `points` (just a move for one point). */
export function polylinePath(points: { x: number; y: number }[]): string {
  return `M ${points.map((p) => `${p.x} ${p.y}`).join(" L ")}`;
}

/**
 * Smooth SVG path through `points`: a monotone cubic curve in x (Fritsch and
 * Carlson), so between two neighbouring points it never rises above the higher
 * or falls below the lower. Peaks and troughs sit on real data. Points run in
 * order along x, either way. One point is a move, two a straight line.
 */
export function monotonePath(points: XY[]): string {
  const n = points.length;
  if (n < 3) return polylinePath(points);
  const dx = points.slice(1).map((p, i) => p.x - points[i].x);
  // Slope of each segment (0 where two points share an x, or it isn't finite).
  const s = dx.map((d, i) => {
    const m = (points[i + 1].y - points[i].y) / d;
    return Number.isFinite(m) ? m : 0;
  });
  // Slope of the curve at each point: the mean of its two segments' slopes, or 0
  // where they differ in sign (a peak or trough), and the end segments' own at the ends.
  const t = points.map((_, i) =>
    !i ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] > 0 ? (s[i - 1] + s[i]) / 2 : 0,
  );
  // Keep each segment's two end slopes within 3 times its own, which keeps it monotone. The
  // slopes are scaled in place, so a point has one slope for both of its segments (no kink).
  for (let i = 0; i < n - 1; i++) {
    const r = s[i] ? Math.hypot(t[i], t[i + 1]) / Math.abs(s[i]) : 0;
    if (r > 3) {
      t[i] *= 3 / r;
      t[i + 1] *= 3 / r;
    }
  }
  const parts = [`M ${points[0].x} ${points[0].y}`];
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const [p, q] = [points[i], points[i + 1]];
    parts.push(`C ${p.x + h} ${p.y + t[i] * h}, ${q.x - h} ${q.y - t[i + 1] * h}, ${q.x} ${q.y}`);
  }
  return parts.join(" ");
}

/**
 * Unit outlines (x, y pairs, radius 1) for the polygon marker shapes: square,
 * triangle, diamond, inverted triangle, cross. Index 0, the circle, is an arc.
 */
const SHAPES = [
  [],
  [-0.9, -0.9, 0.9, -0.9, 0.9, 0.9, -0.9, 0.9],
  [0, -1.25, 1.25, 0.94, -1.25, 0.94],
  [0, -1.25, 1.25, 0, 0, 1.25, -1.25, 0],
  [0, 1.25, -1.25, -0.94, 1.25, -0.94],
  [
    -0.4, -1.1, 0.4, -1.1, 0.4, -0.4, 1.1, -0.4, 1.1, 0.4, 0.4, 0.4, 0.4, 1.1, -0.4, 1.1, -0.4, 0.4,
    -1.1, 0.4, -1.1, -0.4, -0.4, -0.4,
  ],
];

/** Number of distinct series marker shapes before they repeat. */
export const MARKER_SHAPES = SHAPES.length;

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * SVG path for series `index`'s marker, centred on (x, y) with nominal radius
 * `r`: circle, square, triangle, diamond, inverted triangle, cross. Shapes
 * carry series identity without colour (forced colours, colour blindness).
 */
export function markerPath(index: number, x: number, y: number, r: number): string {
  const shape = SHAPES[index % MARKER_SHAPES];
  if (!shape.length)
    return `M${r2(x - r)} ${r2(y)}a${r} ${r} 0 1 0 ${r2(2 * r)} 0a${r} ${r} 0 1 0-${r2(2 * r)} 0Z`;
  let d = "";
  for (let i = 0; i < shape.length; i += 2) {
    d += `${i ? "L" : "M"}${r2(x + shape[i] * r)} ${r2(y + shape[i + 1] * r)}`;
  }
  return `${d}Z`;
}

/**
 * Downsamples a line for drawing (M4): keeps the first, lowest, highest and
 * last point in each 1 px column, in their original order, so the line looks
 * the same at that resolution. Long series shrink to at most four points per
 * pixel.
 */
export function decimate<T extends XY>(points: T[]): T[] {
  const out: T[] = [];
  let col = NaN;
  let first = 0;
  let lo = 0;
  let hi = 0;
  const flush = (last: number) => {
    if (col !== col) return;
    for (const i of [...new Set([first, lo, hi, last])].sort((a, b) => a - b)) out.push(points[i]);
  };
  points.forEach((p, i) => {
    const c = Math.floor(p.x);
    if (c !== col) {
      flush(i - 1);
      col = c;
      first = lo = hi = i;
    } else {
      if (p.y < points[lo].y) lo = i;
      if (p.y > points[hi].y) hi = i;
    }
  });
  flush(points.length - 1);
  return out;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Straight-line path with coordinates to 0.1 px and implicit line-tos: small for long series. */
export function compactPath(points: XY[]): string {
  return `M${points.map((p) => `${r1(p.x)} ${r1(p.y)}`).join(" ")}`;
}

/** Index of the value in ascending `xs` nearest to `x` (binary search); -1 when empty. */
export function nearestIndex(xs: number[], x: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && x - xs[lo - 1] <= xs[lo] - x ? lo - 1 : hi;
}
