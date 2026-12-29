import { describe, expect, it } from "vite-plus/test";
import {
  arcPath,
  fitInCircle,
  categoryTicks,
  ticksFit,
  truncateLabel,
  valueAxisMargin,
  compactPath,
  decimate,
  nearestIndex,
  polylinePath,
  bandScale,
  clamp,
  fraction,
  labelSkip,
  niceExtent,
  MARKER_SHAPES,
  markerPath,
  monotonePath,
  strokeArcPath,
  extent,
  fitExtent,
  linearScale,
  pieAngles,
  sum,
  ticks,
} from "./chart-math.js";

describe("fraction", () => {
  it("maps the range to 0–1 and clamps", () => {
    expect(fraction(25, 0, 100)).toBe(0.25);
    expect(fraction(-5, 0, 10)).toBe(0);
    expect(fraction(50, 10, 20)).toBe(1);
  });
  it("is 0 for an empty range", () => expect(fraction(5, 10, 10)).toBe(0));
});

describe("clamp", () => {
  it("clamps below min", () => expect(clamp(-5, 0, 10)).toBe(0));
  it("clamps above max", () => expect(clamp(15, 0, 10)).toBe(10));
  it("passes through values in range", () => expect(clamp(5, 0, 10)).toBe(5));
});

describe("extent", () => {
  it("returns min and max", () => expect(extent([3, 1, 4, 1, 5])).toEqual([1, 5]));
  it("handles single value", () => expect(extent([7])).toEqual([7, 7]));
});

describe("sum", () => {
  it("sums values", () => expect(sum([1, 2, 3, 4])).toBe(10));
  it("returns 0 for empty array", () => expect(sum([])).toBe(0));
});

describe("linearScale", () => {
  it("maps domain to range", () => {
    const scale = linearScale([0, 100], [0, 200]);
    expect(scale(0)).toBe(0);
    expect(scale(50)).toBe(100);
    expect(scale(100)).toBe(200);
  });

  it("handles inverted range", () => {
    const scale = linearScale([0, 100], [200, 0]);
    expect(scale(0)).toBe(200);
    expect(scale(100)).toBe(0);
  });

  it("handles zero-width domain", () => {
    const scale = linearScale([5, 5], [0, 100]);
    expect(scale(5)).toBe(50);
  });
});

describe("bandScale", () => {
  it("returns evenly spaced bands", () => {
    const { offset, bandwidth } = bandScale(3, [0, 300], 0);
    expect(offset(0)).toBeCloseTo(0);
    expect(offset(1)).toBeCloseTo(100);
    expect(offset(2)).toBeCloseTo(200);
    expect(bandwidth).toBeCloseTo(100);
  });

  it("applies padding", () => {
    const { bandwidth } = bandScale(3, [0, 300], 0.2);
    expect(bandwidth).toBeLessThan(100);
    expect(bandwidth).toBeGreaterThan(0);
  });
});

describe("ticks", () => {
  it("generates tick values", () => {
    const t = ticks(0, 100, 5);
    expect(t.length).toBeGreaterThanOrEqual(3);
    expect(t[0]).toBeGreaterThanOrEqual(0);
    expect(t[t.length - 1]).toBeLessThanOrEqual(100);
  });

  it("handles equal min and max", () => {
    expect(ticks(5, 5, 5)).toEqual([5]);
  });

  it("handles zero count", () => {
    expect(ticks(0, 100, 0)).toEqual([]);
  });

  it("generates nice round numbers", () => {
    const t = ticks(0, 97, 5);
    for (const v of t) {
      expect(v % 10 === 0 || v % 20 === 0 || v % 5 === 0).toBe(true);
    }
  });
});

describe("pieAngles", () => {
  it("returns angles that sum to 2π", () => {
    const angles = pieAngles([25, 25, 50]);
    const lastEnd = angles[angles.length - 1].end;
    expect(lastEnd).toBeCloseTo(Math.PI * 2);
  });

  it("first slice starts at 0", () => {
    const angles = pieAngles([10, 20, 30]);
    expect(angles[0].start).toBe(0);
  });

  it("handles all zeros", () => {
    const angles = pieAngles([0, 0, 0]);
    for (const a of angles) {
      expect(a.start).toBe(0);
      expect(a.end).toBe(0);
    }
  });

  it("slices are proportional", () => {
    const angles = pieAngles([50, 50]);
    const sweep0 = angles[0].end - angles[0].start;
    const sweep1 = angles[1].end - angles[1].start;
    expect(sweep0).toBeCloseTo(Math.PI);
    expect(sweep1).toBeCloseTo(Math.PI);
  });
});

describe("arcPath", () => {
  it("returns a valid SVG path string", () => {
    const path = arcPath(50, 50, 40, 20, 0, Math.PI / 2);
    expect(path).toContain("M");
    expect(path).toContain("A");
    expect(path).toContain("Z");
  });

  it("starts at 12 o'clock for angle 0", () => {
    const path = arcPath(100, 100, 50, 25, 0, 0.01);
    // At angle 0, outer start should be near (100, 50) — top of circle
    expect(path).toMatch(/^M 100/);
  });
});

describe("strokeArcPath", () => {
  it("returns a valid SVG arc path (M + A)", () => {
    const path = strokeArcPath(50, 50, 30, 0, Math.PI / 2);
    expect(path).toContain("M");
    expect(path).toContain("A");
    expect(path).not.toContain("Z");
  });

  it("starts at 12 o'clock for angle 0", () => {
    const path = strokeArcPath(100, 100, 50, 0, 0.01);
    expect(path).toMatch(/^M 100/);
  });

  it("uses large arc flag for angles > PI", () => {
    const path = strokeArcPath(50, 50, 30, 0, Math.PI * 1.5);
    // large arc flag should be 1
    expect(path).toMatch(/A 30 30 0 1 1/);
  });

  it("uses small arc flag for angles < PI", () => {
    const path = strokeArcPath(50, 50, 30, 0, Math.PI / 2);
    expect(path).toMatch(/A 30 30 0 0 1/);
  });
});

describe("labelSkip", () => {
  it("returns 1 when labels have enough space", () => {
    expect(labelSkip(5, 300)).toBe(1);
  });

  it("skips labels when too dense", () => {
    expect(labelSkip(20, 300)).toBe(2);
  });

  it("skips more labels when very dense", () => {
    expect(labelSkip(30, 150)).toBe(6);
  });

  it("returns 1 for single label", () => {
    expect(labelSkip(1, 100)).toBe(1);
  });
});

describe("markerPath", () => {
  it("draws a distinct closed shape per series, cycling", () => {
    const shapes = Array.from({ length: MARKER_SHAPES }, (_, i) => markerPath(i, 10, 10, 3));
    expect(new Set(shapes).size).toBe(MARKER_SHAPES);
    for (const d of shapes) expect(d).toMatch(/^M.*Z$/);
    expect(markerPath(MARKER_SHAPES, 10, 10, 3)).toBe(shapes[0]);
  });

  it("centres the shape on the point", () => {
    // Square: corners at ±0.9r.
    expect(markerPath(1, 10, 20, 5)).toBe("M5.5 15.5L14.5 15.5L14.5 24.5L5.5 24.5Z");
    // Circle: two arcs through (x-r, y) and (x+r, y).
    expect(markerPath(0, 10, 20, 5)).toBe("M5 20a5 5 0 1 0 10 0a5 5 0 1 0-10 0Z");
  });
});

describe("polylinePath and monotonePath", () => {
  it("draws straight segments, and a move for a single point", () => {
    expect(polylinePath([{ x: 0, y: 1 }])).toBe("M 0 1");
    expect(
      polylinePath([
        { x: 0, y: 1 },
        { x: 2, y: 3 },
      ]),
    ).toBe("M 0 1 L 2 3");
  });

  it("draws a single point as a move and two as a straight line", () => {
    expect(monotonePath([{ x: 0, y: 1 }])).toBe("M 0 1");
    expect(
      monotonePath([
        { x: 0, y: 1 },
        { x: 2, y: 3 },
      ]),
    ).toBe("M 0 1 L 2 3");
  });

  it("peaks and troughs sit on the data, with level control points", () => {
    expect(
      monotonePath([
        { x: 0, y: 0 },
        { x: 3, y: 9 },
        { x: 6, y: 0 },
      ]),
    ).toBe("M 0 0 C 1 3, 2 9, 3 9 C 4 9, 5 3, 6 0");
  });

  it("holds a flat run flat, and a step to its level", () => {
    expect(
      monotonePath([
        { x: 0, y: 5 },
        { x: 3, y: 5 },
        { x: 6, y: 5 },
      ]),
    ).toBe("M 0 5 C 1 5, 2 5, 3 5 C 4 5, 5 5, 6 5");
  });

  it("copes with points that share an x, and with x running backwards", () => {
    expect(
      monotonePath([
        { x: 0, y: 0 },
        { x: 0, y: 4 },
        { x: 3, y: 4 },
      ]),
    ).not.toMatch(/NaN|Infinity/);
    expect(
      monotonePath([
        { x: 6, y: 0 },
        { x: 3, y: 9 },
        { x: 0, y: 0 },
      ]),
    ).toBe("M 6 0 C 5 3, 4 9, 3 9 C 2 9, 1 3, 0 0");
  });
});

describe("dense series helpers", () => {
  it("keeps each pixel column's first, lowest, highest and last point, in order", () => {
    const pts = [
      { x: 0.1, y: 5 },
      { x: 0.2, y: 6 },
      { x: 0.4, y: 1 },
      { x: 0.6, y: 9 },
      { x: 0.7, y: 7 },
      { x: 0.9, y: 4 },
      { x: 1.2, y: 3 },
    ];
    expect(decimate(pts)).toEqual([pts[0], pts[2], pts[3], pts[5], pts[6]]);
  });

  it("keeps a spike's fall inside its column", () => {
    const pts = [
      { x: 0.1, y: 0 },
      { x: 0.5, y: 100 },
      { x: 0.9, y: 0 },
      { x: 1.1, y: 0 },
    ];
    expect(decimate(pts)).toEqual(pts);
  });

  it("bounds the output at four points per column", () => {
    const pts = Array.from({ length: 5000 }, (_, i) => ({ x: i / 10, y: Math.sin(i) }));
    expect(decimate(pts).length).toBeLessThanOrEqual(2000);
  });

  it("draws a compact path: one decimal place, implicit line-tos", () => {
    expect(
      compactPath([
        { x: 0, y: 1.234 },
        { x: 2.05, y: 3 },
        { x: 4, y: 5.96 },
      ]),
    ).toBe("M0 1.2 2.1 3 4 6");
  });

  it("finds the nearest x by binary search", () => {
    const xs = [0, 10, 20, 30];
    expect([-5, 4, 6, 15, 26, 99].map((x) => nearestIndex(xs, x))).toEqual([0, 0, 1, 1, 3, 3]);
    expect(nearestIndex([], 3)).toBe(-1);
  });
});

describe("axis labels", () => {
  const tick = (x: number, text: string, anchor: "start" | "middle" | "end" = "middle") => ({
    x,
    text,
    anchor,
  });

  it("ticksFit measures labels by their anchors", () => {
    // "Week 1" is 42 px: from 0 when anchored at the start, so it reaches 42.
    expect(ticksFit([tick(0, "Week 1", "start"), tick(80, "Week 2")])).toBe(true);
    expect(ticksFit([tick(0, "Week 1", "start"), tick(50, "Week 2")])).toBe(false);
    // Centred labels 50 px apart leave an 8 px gap; a spacing can ask for more.
    expect(ticksFit([tick(0, "Week 1"), tick(50, "Week 2")])).toBe(true);
    expect(ticksFit([tick(0, "Week 1"), tick(50, "Week 2")], 60)).toBe(false);
  });

  it("categoryTicks thins to the smallest step that fits, keeping the last", () => {
    const names = ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5", "Week 6"];
    const at = (width: number) => (i: number) =>
      tick((i / 5) * width, names[i], i === 0 ? "start" : i === 5 ? "end" : "middle");
    expect(categoryTicks(6, at(600)).map((t) => t.text)).toEqual(names);
    // At 252 px every label would touch; every other one still crowds Week 6,
    // so Week 5 makes way for it.
    expect(categoryTicks(6, at(252)).map((t) => t.text)).toEqual(["Week 1", "Week 3", "Week 6"]);
    expect(categoryTicks(6, at(60)).map((t) => t.text)).toEqual(["Week 1"]);
    expect(categoryTicks(0, at(60))).toEqual([]);
  });

  it("truncateLabel cuts to fit with an ellipsis", () => {
    expect(truncateLabel("Robust", 100)).toBe("Robust");
    expect(truncateLabel("Understandable", 70)).toBe("Understan…");
  });

  it("valueAxisMargin fits the widest value label, and a rotated title", () => {
    // "100" is 21 px, plus the 8 px gap and 4 px to the edge.
    expect(valueAxisMargin(["0", "50", "100"])).toBe(33);
    expect(valueAxisMargin(["0", "50", "100"], "Score")).toBe(51);
    expect(valueAxisMargin([])).toBe(19);
  });
});

describe("niceExtent", () => {
  it("widens a range out to whole ticks", () => {
    expect(niceExtent(8, 45, 5)).toEqual([0, 50]);
    expect(niceExtent(1, 12, 5)).toEqual([0, 12]);
    expect(niceExtent(0, 86, 4)).toEqual([0, 100]);
    expect(niceExtent(-3.2, 7.9, 5)).toEqual([-4, 8]);
    // The ends are ticks.
    const [lo, hi] = niceExtent(0, 86, 4);
    expect([ticks(lo, hi, 4)[0], ticks(lo, hi, 4).at(-1)]).toEqual([lo, hi]);
  });

  it("leaves empty and single-value ranges alone", () => {
    expect(niceExtent(5, 5, 4)).toEqual([5, 5]);
    expect(niceExtent(0, 10, 0)).toEqual([0, 10]);
    // Too small to round to whole steps: never NaN.
    for (const [lo, hi] of [
      [1e-12, 3e-12],
      [0, 3e-11],
    ]) {
      expect(niceExtent(lo, hi, 4).every(Number.isFinite)).toBe(true);
    }
  });
});

describe("niceExtent and ticks at any scale", () => {
  it("rounds to the step, not to a fixed number of decimals", () => {
    // A fixed 10 decimals gave these ticks 0.018992545 three times, then 0.0189925451 three times.
    expect(niceExtent(0.01899254498, 0.01899254512, 4)).toEqual([0.01899254498, 0.01899254512]);
    expect(ticks(0.01899254498, 0.01899254512, 4)).toEqual([
      0.01899254498, 0.018992545, 0.01899254502, 0.01899254504, 0.01899254506, 0.01899254508,
      0.0189925451, 0.01899254512,
    ]);
    expect(ticks(0.00001, 0.000035, 4)[0]).toBe(0.00001);
    expect(niceExtent(0.1 + 0.2, 0.7, 4)).toEqual([0.3, 0.7]);
  });
  // Containment, ends and unique ticks at any scale: chart-math.property.test.ts.
});

describe("fitExtent", () => {
  it("rounds out to ticks and leaves room at an end a value would touch", () => {
    // 10,000 and 12,500 are ticks: each end gets more room, and the wider
    // axis takes a larger step.
    expect(fitExtent([10_000, 10_500, 11_200, 12_500], 4, 0.04)).toEqual([9_000, 13_000]);
    // 10,010 sits 10 above the 10,000 tick: too close.
    expect(fitExtent([10_010, 12_300], 4, 0.04)).toEqual([9_500, 12_500]);
    expect(fitExtent([-300, 200], 4, 0.04)).toEqual([-400, 400]);
    // Far enough from both ends: no extra step.
    expect(fitExtent([10_200, 12_300], 4, 0.04)).toEqual([10_000, 12_500]);
  });

  it("stops at 0 rather than crossing it", () => {
    expect(fitExtent([0, 40, 86], 4, 0.04)).toEqual([0, 100]);
    expect(fitExtent([-86, -40, 0], 4, 0.04)).toEqual([-100, 0]);
  });

  it("puts equal values on the middle of five gridlines, a tenth of their size apart", () => {
    expect(fitExtent([5_000, 5_000], 4, 0.04)).toEqual([4_000, 6_000]);
    expect(fitExtent([100], 4, 0.04)).toEqual([80, 120]);
    expect(fitExtent([1.1], 4, 0.04)).toEqual([0.9, 1.3]);
    expect(fitExtent([-50], 4, 0.04)).toEqual([-60, -40]);
    expect(fitExtent([0, 0], 4, 0.04)).toEqual([-1, 1]);
    // A value that isn't round sits on the nearest step to the middle.
    expect(fitExtent([7_342], 4, 0.04)).toEqual([6_500, 8_500]);
  });

  it("treats a span too small to show (under a billionth of the values) as flat", () => {
    expect(fitExtent([1e15, 1e15 + 3], 4, 0.04)).toEqual([0.8e15, 1.2e15]);
    expect(fitExtent([1, 1 + 1e-12], 4, 0.04)).toEqual([0.8, 1.2]);
  });

  it("ignores values that aren't finite", () => {
    expect(fitExtent([], 4, 0.04)).toEqual([0, 1]);
    expect(fitExtent([NaN, NaN], 4, 0.04)).toEqual([0, 1]);
    expect(fitExtent([1, Infinity, -Infinity, NaN], 4, 0.04)).toEqual([0.8, 1.2]);
    expect(fitExtent([100, 104, NaN, 115], 4, 0.04)).toEqual(fitExtent([100, 104, 115], 4, 0.04));
  });

  // Every value inside and off the ends, at any scale: chart-math.property.test.ts.
});

describe("fitInCircle", () => {
  const TEXTS = ["No data", "All values are 0", "2 points cannot be drawn", "Alle Werte sind 0"];
  const RADII = [0, 10, 22, 34, 46, 60, 80, 120, 400];

  it("keeps every word, in order, at any size", () => {
    for (const text of TEXTS)
      for (const r of RADII) expect(fitInCircle(text, r).lines.join(" "), `${r}`).toBe(text);
  });

  it("is on one line at the tick font's size when the circle is roomy", () => {
    for (const text of TEXTS)
      expect(fitInCircle(text, 400)).toEqual({ lines: [text], fontSize: 12 });
  });

  it("wraps before it shrinks, and never shrinks below 10px", () => {
    for (const text of TEXTS) {
      let last = { lines: 1, fontSize: 12 };
      // From a roomy circle down to none: lines are only added, size only lost.
      for (const r of [...RADII].reverse()) {
        const { lines, fontSize } = fitInCircle(text, r);
        expect(fontSize, `${text} in ${r}`).toBeGreaterThanOrEqual(10);
        expect(fontSize).toBeLessThanOrEqual(last.fontSize);
        if (fontSize === last.fontSize) expect(lines.length).toBeGreaterThanOrEqual(last.lines);
        // It shrinks only once it is on more than one line (when it has more than one word).
        if (fontSize < 12 && text.includes(" ")) expect(lines.length).toBeGreaterThan(1);
        last = { lines: lines.length, fontSize };
      }
    }
  });

  it("splits a sentence where the lines come out even, not one word a line", () => {
    // Three lines are needed in a 46px circle; five would be one word each.
    expect(fitInCircle("2 points cannot be drawn", 46).lines).toHaveLength(3);
  });

  it("leaves a single word whole, however small the circle", () => {
    expect(fitInCircle("Donnerwetter", 5)).toEqual({ lines: ["Donnerwetter"], fontSize: 10 });
  });
});
