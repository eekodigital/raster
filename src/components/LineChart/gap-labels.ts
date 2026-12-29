import { TICK_CHAR } from "../../utils/chart-math.js";

type Pt = { x: number; y: number };
type Box = [number, number, number, number];

/** A "No data" label for a gap: where its text sits, and whether it's turned to read upwards. */
export type GapLabel = { x: number; y: number; rotated: boolean };

/** Space kept between the label and the points either side of its gap. */
const PAD = 6;
const ROTATED_WIDTH = 12;
/** Text height above, and below, its baseline. */
const ABOVE = 9;
const BELOW = 3;
const STEP = 14;
/** Clearance around a line or point the label keeps. */
const CLEAR = 4;

/**
 * "No data" labels, one for each gap in the lines (consecutive missing values;
 * the same gap in several series gets one). Each is centred in its gap, between
 * the points either side, or over the missing categories at the start or end.
 * A gap too narrow for the words turns the label to read upwards, as a bar's
 * does, and one narrower still gets none. Labels move up from the baseline to
 * keep clear of any line, point or label already there.
 *
 * `values` has one row per series, each over the same categories; `pos` is
 * where each present point is drawn.
 */
export function gapLabels(
  text: string,
  values: (number | null)[][],
  pos: (Pt | null)[][],
  xAt: (index: number) => number,
  joined: (index: number) => boolean,
  plotWidth: number,
  plotHeight: number,
): { labels: GapLabel[]; boxes: Box[] } {
  const w = text.length * TICK_CHAR;
  // Lines and points to keep clear of.
  const obstacles: Box[] = [];
  const segments: [Pt, Pt][] = [];
  for (const row of pos)
    row.forEach((p, i) => {
      if (!p) return;
      obstacles.push([p.x - CLEAR, p.y - CLEAR, p.x + CLEAR, p.y + CLEAR]);
      const q = row[i + 1];
      if (q && joined(i + 1)) segments.push([p, q]);
    });
  const hits = ([x0, y0, x1, y1]: Box) =>
    obstacles.some((o) => x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1]) ||
    segments.some(([p, q]) => {
      const [a, b] = p.x <= q.x ? [p, q] : [q, p];
      const lo = Math.max(x0, a.x);
      const hi = Math.min(x1, b.x);
      if (lo > hi) return false;
      const at = (x: number) => (b.x === a.x ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
      const [ya, yb] = [at(lo), at(hi)];
      return Math.min(ya, yb) <= y1 + 1 && Math.max(ya, yb) >= y0 - 1;
    });

  // Each distinct gap: the first and last missing category.
  const gaps = new Map<string, [number, number]>();
  values.forEach((row) => {
    // A series with nothing at all has no gap to speak of; the table and keyboard say so.
    if (row.every((v) => v === null)) return;
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== null) continue;
      let j = i;
      while (j + 1 < row.length && row[j + 1] === null) j++;
      gaps.set(`${i}:${j}`, [i, j]);
      i = j;
    }
  });

  const labels: GapLabel[] = [];
  const boxes: Box[] = [];
  const count = values[0]?.length ?? 0;
  for (const [from, to] of [...gaps.values()].sort((p, q) => p[0] - q[0])) {
    const [before, after] = [from > 0, to < count - 1];
    // The room between the points either side (or the plot's edge), and the middle of the gap.
    const [left, right] = [before ? xAt(from - 1) : 0, after ? xAt(to + 1) : plotWidth];
    const middle = before && after ? (left + right) / 2 : (xAt(from) + xAt(to)) / 2;
    const rotated = w > right - left - 2 * PAD;
    if (rotated && right - left < ROTATED_WIDTH + 2 * CLEAR) continue;
    const half = (rotated ? ROTATED_WIDTH : w) / 2;
    const edge = rotated ? CLEAR : PAD;
    const x = Math.min(Math.max(middle, left + edge + half), right - edge - half);
    // Rotated, the text runs up from its baseline; otherwise it sits on it.
    const boxAt = (y: number): Box =>
      rotated ? [x - half, y - w, x + half, y] : [x - half, y - ABOVE, x + half, y + BELOW];
    for (let y = plotHeight - (rotated ? 5 : 6); boxAt(y)[1] >= 0; y -= STEP) {
      const box = boxAt(y);
      if (hits(box)) continue;
      labels.push({ x, y, rotated });
      boxes.push(box);
      obstacles.push(box);
      break;
    }
  }
  return { labels, boxes };
}
