/**
 * Properties of the chart maths, checked with fast-check on generated inputs
 * (#219). Examples a reader needs to see stay in chart-math.test.ts.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import { RUNS } from "../test-utils/property.js";
import {
  bandScale,
  decimate,
  fitExtent,
  linearScale,
  markerPath,
  monotonePath,
  nearestIndex,
  niceExtent,
  pieAngles,
  polylinePath,
  ticks,
  truncateLabel,
  TICK_CHAR,
} from "./chart-math.js";
import { markerCentre, pathPoints } from "../test-utils/invariants.js";

/** The extent properties are cheap and guard a lot of arithmetic: twenty times the runs. */
const MANY: typeof RUNS = { ...RUNS, numRuns: RUNS.numRuns! * 20 };

/**
 * A data range at any scale: a magnitude from 1e-12 to 1e15, either sign, and
 * a span from a billionth of it to ten times it, sometimes straddling it.
 */
const range = fc
  .record({
    exponent: fc.double({ min: -12, max: 15, noNaN: true }),
    negative: fc.boolean(),
    spanExponent: fc.double({ min: -9, max: 1, noNaN: true }),
    straddle: fc.boolean(),
  })
  .map(({ exponent, negative, spanExponent, straddle }): [number, number] => {
    const magnitude = 10 ** exponent * (negative ? -1 : 1);
    const span = Math.abs(magnitude) * 10 ** spanExponent;
    const lo = magnitude - (straddle ? span / 2 : 0);
    return [lo, lo + span];
  });

const finite = (min = -1e6, max = 1e6) => fc.double({ min, max, noNaN: true });

describe("niceExtent and ticks", () => {
  it("contain the range, end on ticks and never repeat a tick", async () => {
    await fc.assert(
      fc.property(range, ([min, max]) => {
        const [lo, hi] = niceExtent(min, max, 4);
        const t = ticks(lo, hi, 4);
        return (
          lo <= min &&
          hi >= max &&
          t[0] === lo &&
          t.at(-1) === hi &&
          new Set(t).size === t.length &&
          t.length >= 3
        );
      }),
      MANY,
    );
  });

  it("ticks are increasing and inside min–max", async () => {
    await fc.assert(
      fc.property(range, fc.integer({ min: 1, max: 10 }), ([min, max], count) => {
        const t = ticks(min, max, count);
        // Within a millionth of a step counts as on it (floating-point drift).
        const slack = (max - min) * 1e-6;
        return (
          t.every((v, i) => !i || v > t[i - 1]) &&
          t.every((v) => v >= min - slack && v <= max + slack)
        );
      }),
      RUNS,
    );
  });
});

describe("fitExtent", () => {
  it("keeps every value inside and off the ends, with unique ticks ending on the axis ends", async () => {
    await fc.assert(
      fc.property(
        range,
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.integer({ min: 0, max: 1000 }).map((n) => n / 10_000),
        ([min, max], at, room) => {
          const values = [min, max, min + (max - min) * at];
          const [lo, hi] = fitExtent(values, 4, room);
          expect(Number.isFinite(lo) && Number.isFinite(hi) && hi > lo).toBe(true);
          for (const v of values) {
            expect(v).toBeGreaterThanOrEqual(lo);
            expect(v).toBeLessThanOrEqual(hi);
          }
          // Off both ends by `room` of the axis, except where the axis stops at 0.
          if (lo !== 0) expect(min - lo).toBeGreaterThanOrEqual(room * (hi - lo) * (1 - 1e-9));
          if (hi !== 0) expect(hi - max).toBeGreaterThanOrEqual(room * (hi - lo) * (1 - 1e-9));
          // Never crosses 0 unless the values do.
          if (min >= 0) expect(lo).toBeGreaterThanOrEqual(0);
          if (max <= 0) expect(hi).toBeLessThanOrEqual(0);
          const t = ticks(lo, hi, 4);
          expect(t[0]).toBe(lo);
          expect(t.at(-1)).toBe(hi);
          expect(new Set(t).size).toBe(t.length);
        },
      ),
      MANY,
    );
  });
});

describe("linearScale", () => {
  it("maps the domain's ends to the range's ends, and keeps order", async () => {
    await fc.assert(
      fc.property(
        range,
        finite(),
        finite(),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        ([d0, d1], r0, r1, a, b) => {
          const scale = linearScale([d0, d1], [r0, r1]);
          const tol = Math.abs(r1 - r0) * 1e-9 + 1e-9;
          expect(Math.abs(scale(d0) - r0)).toBeLessThanOrEqual(tol);
          expect(Math.abs(scale(d1) - r1)).toBeLessThanOrEqual(tol);
          // A larger value is never placed on the other side of a smaller one.
          const [x, y] = [d0 + (d1 - d0) * Math.min(a, b), d0 + (d1 - d0) * Math.max(a, b)];
          expect((scale(y) - scale(x)) * Math.sign(r1 - r0)).toBeGreaterThanOrEqual(-tol);
        },
      ),
      RUNS,
    );
  });
});

describe("bandScale", () => {
  it("gives bands of positive width, in order, inside the range and not overlapping", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500 }),
        fc.double({ min: 1, max: 10_000, noNaN: true }),
        fc.double({ min: 0, max: 0.5, noNaN: true }),
        (count, width, padding) => {
          const { offset, bandwidth } = bandScale(count, [0, width], padding);
          const tol = width * 1e-9;
          // Plain comparisons, not an `expect` per band: up to 1,500 assertions a case made this
          // the slowest test after the smooth-path one, and it timed out under parallel load.
          for (let i = 0; i < count; i++) {
            const ok =
              offset(i) >= -tol &&
              offset(i) + bandwidth <= width + tol &&
              (!i || offset(i) >= offset(i - 1) + bandwidth - tol);
            if (!ok) throw new Error(`band ${i} of ${count} in 0 to ${width}, padding ${padding}`);
          }
          return bandwidth > 0;
        },
      ),
      RUNS,
    );
  });
});

describe("pieAngles", () => {
  it("gives each value a sweep in proportion, in order, summing to a full turn", async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 1e6, noNaN: true }), { minLength: 1, maxLength: 30 }),
        (values) => {
          const angles = pieAngles(values);
          const total = values.reduce((a, b) => a + b, 0);
          if (total === 0) return angles.every((a) => a.start === 0 && a.end === 0);
          expect(angles[0].start).toBe(0);
          for (const [i, a] of angles.entries()) {
            expect(a.end - a.start).toBeGreaterThanOrEqual(0);
            expect(a.end - a.start).toBeCloseTo((values[i] / total) * 2 * Math.PI, 9);
            if (i) expect(a.start).toBe(angles[i - 1].end);
          }
          expect(angles.at(-1)!.end).toBeCloseTo(2 * Math.PI, 9);
        },
      ),
      RUNS,
    );
  });
});

describe("paths", () => {
  const points = fc.array(fc.record({ x: finite(0, 1000), y: finite(0, 1000) }), {
    minLength: 1,
    maxLength: 30,
  });

  it("straight and smooth paths pass through every point, in order", async () => {
    await fc.assert(
      fc.property(points, (pts) => {
        for (const d of [polylinePath(pts), monotonePath(pts)]) {
          const drawn = pathPoints(d);
          let from = 0;
          for (const p of pts) {
            const at = drawn.findIndex(
              (q, i) => i >= from && Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6,
            );
            expect(at, `${p.x},${p.y} in ${d}`).toBeGreaterThanOrEqual(0);
            from = at;
          }
        }
      }),
      RUNS,
    );
  });

  it("a smooth path never leaves the range of its two neighbouring points", async () => {
    // Points in order along x, either way (areas close back along a reversed baseline).
    const sorted = fc
      .array(fc.record({ x: finite(0, 1000), y: finite(-1000, 1000) }), {
        minLength: 1,
        maxLength: 30,
      })
      .chain((pts) =>
        fc.boolean().map((rev) => pts.toSorted((a, b) => (rev ? b.x - a.x : a.x - b.x))),
      );
    await fc.assert(
      fc.property(sorted, (pts) => {
        if (pts.length < 3) return; // straight lines
        const d = monotonePath(pts);
        const nums = d.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
        for (let i = 0; i < pts.length - 1; i++) {
          const [, c1y, , c2y, , ey] = nums.slice(2 + i * 6, 8 + i * 6);
          const p = pts[i];
          const lo = Math.min(p.y, ey) - 1e-6;
          const hi = Math.max(p.y, ey) + 1e-6;
          // Sample the cubic Bezier's y analytically. Only the extremes are
          // asserted, once per segment: asserting (with a message built from
          // the path) at every sample made this the slowest test by far.
          let min = Infinity;
          let max = -Infinity;
          for (let k = 0; k <= 20; k++) {
            const u = k / 20;
            const v = 1 - u;
            const y = v ** 3 * p.y + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u ** 3 * ey;
            min = Math.min(min, y);
            max = Math.max(max, y);
          }
          if (min < lo || max > hi) {
            throw new Error(`${d} segment ${i}: y runs ${min} to ${max}, outside ${lo} to ${hi}`);
          }
        }
      }),
      MANY,
    );
  });

  it("a smooth path has one slope at each point, whichever side it is read from", async () => {
    const distinct = fc
      .uniqueArray(finite(0, 1000), {
        minLength: 3,
        maxLength: 20,
        comparator: (a, b) => Math.abs(a - b) < 1e-3,
      })
      .chain((xs) =>
        fc
          .array(finite(-1000, 1000), { minLength: xs.length, maxLength: xs.length })
          .map((ys) => xs.toSorted((a, b) => a - b).map((x, i) => ({ x, y: ys[i] }))),
      );
    await fc.assert(
      fc.property(distinct, (pts) => {
        const nums = monotonePath(pts)
          .match(/-?[\d.]+(?:e-?\d+)?/g)!
          .map(Number);
        for (let i = 1; i < pts.length - 1; i++) {
          // Segment i-1 ends at point i; segment i starts there.
          const [, , c2x, c2y, ex, ey] = nums.slice(2 + (i - 1) * 6, 8 + (i - 1) * 6);
          const [c1x, c1y] = nums.slice(2 + i * 6, 8 + i * 6);
          const left = (ey - c2y) / (ex - c2x);
          const right = (c1y - pts[i].y) / (c1x - pts[i].x);
          expect(Math.abs(left - right)).toBeLessThanOrEqual(1e-6 * (1 + Math.abs(left)));
        }
      }),
      MANY,
    );
  });

  it("markers are centred on their point, for every shape", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 20 }),
        finite(0, 1000),
        finite(0, 1000),
        fc.double({ min: 1, max: 10, noNaN: true }),
        (index, x, y, r) => {
          const c = markerCentre(markerPath(index, x, y, r));
          // Coordinates are written to 0.01 px.
          expect(Math.abs(c.x - x)).toBeLessThanOrEqual(0.02);
          expect(Math.abs(c.y - y)).toBeLessThanOrEqual(0.02);
        },
      ),
      RUNS,
    );
  });
});

describe("dense series helpers", () => {
  const series = fc
    .array(fc.record({ dx: finite(0, 3), y: finite(-100, 100) }), { minLength: 1, maxLength: 200 })
    .map((steps) => {
      let x = 0;
      return steps.map(({ dx, y }) => ({ x: (x += dx), y }));
    });

  it("decimate keeps the first and last point and each column's lowest and highest, in order", async () => {
    await fc.assert(
      fc.property(series, (pts) => {
        const out = decimate(pts);
        expect(out[0]).toBe(pts[0]);
        expect(out.at(-1)).toBe(pts.at(-1));
        // In the original order: a subsequence.
        const indexes = out.map((p) => pts.indexOf(p));
        expect(indexes.every((v, i) => !i || v > indexes[i - 1])).toBe(true);
        const columns = new Map<number, number[]>();
        for (const p of pts) {
          const col = Math.floor(p.x);
          columns.set(col, [...(columns.get(col) ?? []), p.y]);
        }
        for (const [col, ys] of columns) {
          const kept = out.filter((p) => Math.floor(p.x) === col).map((p) => p.y);
          expect(kept).toContain(Math.min(...ys));
          expect(kept).toContain(Math.max(...ys));
          expect(kept.length).toBeLessThanOrEqual(4);
        }
      }),
      RUNS,
    );
  });

  it("nearestIndex agrees with a linear search", async () => {
    await fc.assert(
      fc.property(
        fc.array(finite(-1000, 1000), { minLength: 1, maxLength: 100 }),
        finite(-1200, 1200),
        (raw, x) => {
          const xs = [...raw].sort((a, b) => a - b);
          const best = Math.min(...xs.map((v) => Math.abs(v - x)));
          expect(Math.abs(xs[nearestIndex(xs, x)] - x)).toBe(best);
        },
      ),
      RUNS,
    );
  });
});

describe("truncateLabel", () => {
  it("never returns more characters than fit, and leaves a label that fits alone", async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 60 }), fc.integer({ min: 0, max: 400 }), (text, px) => {
        const room = Math.max(1, Math.floor(px / TICK_CHAR));
        const out = truncateLabel(text, px);
        expect(out.length).toBeLessThanOrEqual(room);
        if (text.length <= room) expect(out).toBe(text);
        else expect(out.endsWith("…")).toBe(true);
      }),
      RUNS,
    );
  });
});
