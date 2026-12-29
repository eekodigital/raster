/**
 * Invariants: what must be true of any chart on any data (#219). Each check
 * reads a rendered chart and returns the violations it finds, as readable
 * strings, so a failure says what is wrong and `[]` means none:
 *
 *   expect(sound(chart)).toEqual([]);
 *
 * The numbering follows TESTING.md.
 *
 * - I1 `sound`: no attribute or text says `NaN`, `Infinity`, `∞` or `undefined`.
 * - I2 `sound`: no `rect` has a negative width or height; no circle a negative `r`.
 * - I3 `insidePlot`: every mark lies inside the plot area, to within 1 px.
 * - I4 `drawnAsNamed`: each mark is drawn where its name's value puts it on
 *   the value axis: bars from 0 (or, stacked, their length), points at their
 *   value, radar points on their own axis, all at one scale.
 * - I6 `tableAgrees`, `namesAgree`: the table and the names agree with the
 *   data. A missing value reads `labels.noData`, never `0` or `NaN`.
 * - I7 `summaryAgrees`: the summary's count and range come from the present,
 *   finite values only.
 * - I8 `oneTabStop`: one element in the tab order when there are marks, none
 *   when there are none, and every focusable element is named.
 * - I10 `ticksSound`: value-axis ticks are increasing, unique, and cover the data.
 *
 * Charts are server-rendered (`serverRender`): the HTML a reader gets before
 * any script runs, with the closed data table in it.
 */
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";

/** A point in the SVG's own coordinates (its viewBox). */
export type Pt = { x: number; y: number };
type Box = { x0: number; y0: number; x1: number; y1: number };

/** Server-render `ui` into a detached element, as a browser would parse the HTML. */
export function serverRender(ui: ReactElement): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToString(ui);
  return host;
}

const num = (el: Element, attr: string) => Number(el.getAttribute(attr) ?? 0);

/** Short description of an element for a violation message. */
function who(el: Element): string {
  const name = el.getAttribute("aria-label");
  const cls = el.getAttribute("class")?.split(" ")[0];
  return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${name ? ` "${name}"` : ""}>`;
}

/** The sum of the `translate()`s on `el` and its ancestors up to the SVG. */
function offset(el: Element): Pt {
  let x = 0;
  let y = 0;
  for (let e: Element | null = el; e && e.tagName.toLowerCase() !== "svg"; e = e.parentElement) {
    const m = /translate\(\s*([-\d.e+]+)[\s,]+([-\d.e+]+)\s*\)/.exec(
      e.getAttribute("transform") ?? "",
    );
    if (m) {
      x += Number(m[1]);
      y += Number(m[2]);
    }
  }
  return { x, y };
}

const BAD_TEXT = /NaN|Infinity|∞|undefined/;

/** I1 and I2. */
export function sound(root: Element): string[] {
  const out: string[] = [];
  for (const el of root.querySelectorAll("*")) {
    for (const { name, value } of el.attributes) {
      if (BAD_TEXT.test(value)) out.push(`I1: ${who(el)} ${name}="${value}"`);
    }
    // Text directly inside this element (not its children's).
    for (const node of el.childNodes) {
      if (node.nodeType === 3 && BAD_TEXT.test(node.textContent ?? ""))
        out.push(`I1: ${who(el)} text "${node.textContent}"`);
    }
    const tag = el.tagName.toLowerCase();
    if (tag === "rect" && (num(el, "width") < 0 || num(el, "height") < 0))
      out.push(
        `I2: ${who(el)} width=${el.getAttribute("width")} height=${el.getAttribute("height")}`,
      );
    if (tag === "circle" && num(el, "r") < 0) out.push(`I2: ${who(el)} r=${el.getAttribute("r")}`);
  }
  return out;
}

/** The points a path's `d` passes through: M, L, implicit line-tos, and cubic curves sampled. */
export function pathPoints(d: string): Pt[] {
  const tokens = d.match(/[MLCZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|NaN|-?Infinity/gi) ?? [];
  const pts: Pt[] = [];
  let cmd = "M";
  let i = 0;
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/^[MLCZ]$/i.test(tokens[i])) {
      cmd = tokens[i++].toUpperCase();
      if (cmd === "Z") continue;
    }
    if (cmd === "C") {
      const p0 = pts.at(-1) ?? { x: 0, y: 0 };
      const [c1, c2, p] = [0, 1, 2].map(() => ({ x: next(), y: next() }));
      // The curve, not its control points: those may lie outside it.
      for (let t = 0.05; t <= 1.0001; t += 0.05) {
        const u = 1 - t;
        const at = (a: number, b: number, c: number, e: number) =>
          u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * e;
        pts.push({ x: at(p0.x, c1.x, c2.x, p.x), y: at(p0.y, c1.y, c2.y, p.y) });
      }
    } else if (cmd === "M" || cmd === "L") {
      pts.push({ x: next(), y: next() });
    } else {
      i++;
    }
  }
  return pts;
}

/**
 * The point a marker drawn by `markerPath` is centred on: a circle
 * (`M{x - r} {y}a{r}…`), or a polygon. Every polygon is symmetric left to
 * right; the triangles are 2.5r wide with their apex 1.25r from the point.
 */
export function markerCentre(d: string): Pt {
  const circle = /^M(\S+) (\S+)a(\S+)/.exec(d);
  if (circle) return { x: Number(circle[1]) + Number(circle[3]), y: Number(circle[2]) };
  const pts = pathPoints(d);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const [w, h] = [right - left, bottom - top];
  const x = (left + right) / 2;
  if (Math.abs(h - w) <= 0.02 * w) return { x, y: (top + bottom) / 2 };
  // A triangle: apex up when one vertex is on top.
  const apexUp = ys.filter((y) => Math.abs(y - top) < 1e-6).length === 1;
  return { x, y: apexUp ? top + w / 2 : bottom - w / 2 };
}

const shift = (p: Pt, o: Pt): Pt => ({ x: p.x + o.x, y: p.y + o.y });

const MARKERS = ".raster-line__point, .raster-scatter__point, .raster-radar__point";
const LINES =
  ".raster-line__line, .raster-line__area, path.raster-radar__line, path.raster-radar__area";

/** The plot area in SVG coordinates: the box the axis and grid lines span, or the radar's web, or a sparkline's box. */
export function plotBox(root: Element): Box | null {
  const lines = [
    ...root.querySelectorAll("line.raster-chart__axis, line.raster-chart__grid"),
  ].filter((l) => !l.closest(".raster-radar__grid"));
  const web = [...root.querySelectorAll("polygon.raster-radar__grid")];
  const pts: Pt[] = web.length
    ? web.flatMap((p) => pointsAttr(p.getAttribute("points") ?? ""))
    : lines.flatMap((l) => {
        const o = offset(l);
        return [
          shift({ x: num(l, "x1"), y: num(l, "y1") }, o),
          shift({ x: num(l, "x2"), y: num(l, "y2") }, o),
        ];
      });
  if (!pts.length) {
    // A sparkline: its whole box.
    const svg = root.querySelector(".raster-sparkline svg");
    const vb = svg?.getAttribute("viewBox")?.split(" ").map(Number);
    return vb ? { x0: 0, y0: 0, x1: vb[2], y1: vb[3] } : null;
  }
  return {
    x0: Math.min(...pts.map((p) => p.x)),
    y0: Math.min(...pts.map((p) => p.y)),
    x1: Math.max(...pts.map((p) => p.x)),
    y1: Math.max(...pts.map((p) => p.y)),
  };
}

function pointsAttr(points: string): Pt[] {
  return points
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    });
}

/** Each bar as `{ name, x, y, width, height }` in SVG coordinates, as drawn (sizes may be negative). */
export function bars(root: Element) {
  return [...root.querySelectorAll("rect.raster-bar__bar")].map((el) => {
    const o = offset(el);
    return {
      name: el.getAttribute("aria-label") ?? "",
      x: num(el, "x") + o.x,
      y: num(el, "y") + o.y,
      width: num(el, "width"),
      height: num(el, "height"),
    };
  });
}

/** Each line, path or text in SVG coordinates: `el`'s attribute `attr` plus its translation on `axis`. */
export function at(el: Element, attr: string, axis: "x" | "y"): number {
  return num(el, attr) + offset(el)[axis];
}

/**
 * I3 for charts with no axes (donut, map): everything drawn lies inside the SVG's viewBox, to
 * within `tolerance`. Fails when there is no chart SVG to check against.
 */
export function insideViewBox(root: Element, tolerance = 1): string[] {
  const svg = root.querySelector("svg[data-raster-chart]");
  const vb = svg?.getAttribute("viewBox")?.split(" ").map(Number);
  if (!svg || !vb || vb.length !== 4 || vb.some((v) => !Number.isFinite(v)))
    return ["I3: no chart SVG with a viewBox"];
  const [w, h] = [vb[2], vb[3]];
  const out: string[] = [];
  const inside = (el: Element, p: Pt, what: string) => {
    if (!(p.x >= -tolerance && p.x <= w + tolerance && p.y >= -tolerance && p.y <= h + tolerance))
      out.push(
        `I3: ${who(el)} ${what} (${round(p.x)}, ${round(p.y)}) is outside the ${w}×${h} chart`,
      );
  };
  for (const el of svg.querySelectorAll("path.raster-geo__region")) {
    for (const p of pathPoints(el.getAttribute("d") ?? "")) inside(el, p, "passes through");
  }
  for (const el of svg.querySelectorAll("circle.raster-geo__marker")) {
    const r = num(el, "r");
    for (const [dx, dy] of [
      [-r, 0],
      [r, 0],
      [0, -r],
      [0, r],
    ])
      inside(el, { x: num(el, "cx") + dx, y: num(el, "cy") + dy }, "edge");
  }
  // A donut segment is a stroked arc "M x y A r r 0 large 1 x y": its band must fit the chart.
  for (const el of svg.querySelectorAll("path.raster-donut__segment")) {
    const arc = /^M\s*(\S+)\s+(\S+)\s*A\s*(\S+)/.exec(el.getAttribute("d") ?? "");
    if (!arc) continue;
    const reach = Number(arc[3]) + num(el, "stroke-width") / 2;
    inside(el, { x: w / 2 - reach, y: h / 2 }, "outer edge");
    inside(el, { x: w / 2 + reach, y: h / 2 }, "outer edge");
    for (const p of [{ x: Number(arc[1]), y: Number(arc[2]) }]) inside(el, p, "start");
  }
  return out;
}

/** I3: every bar, marker, line and area is inside the plot, to within 1 px. */
export function insidePlot(root: Element, tolerance = 1): string[] {
  const box = plotBox(root);
  if (!box) {
    // No plot to hold them is a failure when there is anything to hold; a chart with no marks passes.
    return root.querySelector(`rect.raster-bar__bar, ${MARKERS}, ${LINES}`)
      ? ["I3: marks are drawn but there is no plot (axis or grid lines) to check them against"]
      : [];
  }
  const out: string[] = [];
  const check = (el: Element, p: Pt, what: string) => {
    if (
      !(p.x >= box.x0 - tolerance && p.x <= box.x1 + tolerance) ||
      !(p.y >= box.y0 - tolerance && p.y <= box.y1 + tolerance)
    )
      out.push(
        `I3: ${who(el)} ${what} (${round(p.x)}, ${round(p.y)}) is outside the plot (${round(box.x0)}–${round(box.x1)}, ${round(box.y0)}–${round(box.y1)})`,
      );
  };
  for (const el of root.querySelectorAll("rect.raster-bar__bar")) {
    const o = offset(el);
    const [x, y, w, h] = ["x", "y", "width", "height"].map((a) => num(el, a));
    check(el, shift({ x, y }, o), "corner");
    check(el, shift({ x: x + w, y: y + h }, o), "corner");
  }
  for (const el of root.querySelectorAll(MARKERS)) {
    check(el, shift(markerCentre(el.getAttribute("d") ?? ""), offset(el)), "centre");
  }
  for (const el of root.querySelectorAll(LINES)) {
    const o = offset(el);
    // One violation per path is enough to read.
    const bad = pathPoints(el.getAttribute("d") ?? "")
      .map((p) => shift(p, o))
      .find(
        (p) =>
          !(p.x >= box.x0 - tolerance && p.x <= box.x1 + tolerance) ||
          !(p.y >= box.y0 - tolerance && p.y <= box.y1 + tolerance),
      );
    if (bad) check(el, bad, "passes through");
  }
  for (const el of root.querySelectorAll(
    "polygon.raster-radar__line, polyline.raster-sparkline__line",
  )) {
    const bad = pointsAttr(el.getAttribute("points") ?? "").find(
      (p) =>
        !(p.x >= box.x0 - tolerance && p.x <= box.x1 + tolerance) ||
        !(p.y >= box.y0 - tolerance && p.y <= box.y1 + tolerance),
    );
    if (bad) check(el, bad, "passes through");
  }
  return out;
}

const round = (v: number) => Math.round(v * 10) / 10;

/** A number as the default English formatter writes it, read back. `NaN` when it isn't one. */
export function parseNumber(text: string): number {
  const t = text
    .replace(/,/g, "")
    .replace(/\u2212/g, "-")
    .trim();
  return t === "" ? NaN : Number(t);
}

/** `text` with any script's decimal digits (Arabic-Indic, Persian…) as 0 to 9. */
function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (ch) => {
    // Digits come in runs of ten: count from the start of the run.
    const cp = ch.codePointAt(0)!;
    let start = cp;
    while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
    return String((cp - start) % 10);
  });
}

/** A mark's name split into its parts: "{series, }{x}: {value}, {k} of {n}" (k and n in the locale's digits). */
export function nameParts(name: string) {
  const m = /^(.*): (.*), ([\p{Nd},.\u066c\u066b\s]+) of ([\p{Nd},.\u066c\u066b\s]+)$/u.exec(name);
  return m
    ? {
        x: m[1],
        value: m[2],
        index: parseNumber(asciiDigits(m[3])) - 1,
        count: parseNumber(asciiDigits(m[4])),
      }
    : null;
}

/** Names of the chart's marks (bars, points, segments), in document order. */
export function markNames(root: Element): string[] {
  return [...root.querySelectorAll("svg [role=img], svg [role=button]")].map(
    (el) => el.getAttribute("aria-label") ?? "",
  );
}

export type ValueAxis = {
  orientation: "vertical" | "horizontal";
  ticks: { value: number; text: string; pos: number }[];
  /** Where `value` is drawn, by straight-line interpolation between the first and last tick. */
  posOf: (value: number) => number;
  /** The value drawn at `pos`: the inverse of `posOf`. */
  valueAt: (pos: number) => number;
};

/**
 * The value axis, read from its tick labels: the y axis of Line, Scatter and
 * vertical Bar charts, the x axis of horizontal bars.
 */
export function valueAxis(root: Element): ValueAxis | null {
  const vertical = [...root.querySelectorAll("svg g[transform^='translate(0,']")]
    .map((g) => ({ g, text: g.querySelector(":scope > text.raster-chart__tick") }))
    .filter(({ text }) => text)
    .map(({ g, text }) => ({
      text: text!.textContent ?? "",
      value: parseNumber(text!.textContent ?? ""),
      pos: offset(g).y,
    }));
  const horizontal = [
    ...root.querySelectorAll(
      "svg g:not([transform]) > text.raster-chart__tick:not(.raster-radar__label):not(.raster-bar__missing)",
    ),
  ]
    .filter((t) => t.parentElement?.querySelectorAll("text").length === 1)
    .map((t) => ({
      text: t.textContent ?? "",
      value: parseNumber(t.textContent ?? ""),
      pos: num(t, "x") + offset(t).x,
    }));
  const ticks = vertical.length ? vertical : horizontal;
  if (ticks.length < 2) return null;
  const [a, b] = [ticks[0], ticks[ticks.length - 1]];
  return {
    orientation: vertical.length ? "vertical" : "horizontal",
    ticks,
    posOf: (v) => a.pos + ((v - a.value) / (b.value - a.value)) * (b.pos - a.pos),
    valueAt: (p) => a.value + ((p - a.pos) / (b.pos - a.pos)) * (b.value - a.value),
  };
}

/** I10: ticks increasing, unique, and covering `[lo, hi]`. */
export function ticksSound(root: Element, cover?: [number, number]): string[] {
  const axis = valueAxis(root);
  if (!axis) return cover ? ["I10: the value axis has fewer than two ticks"] : [];
  const out: string[] = [];
  const { ticks } = axis;
  const texts = ticks.map((t) => t.text);
  if (new Set(texts).size !== texts.length)
    out.push(`I10: tick labels repeat: ${texts.join(" | ")}`);
  // Increasing in value, and moving one way along the axis.
  const sign = Math.sign(ticks[1].pos - ticks[0].pos);
  for (let i = 1; i < ticks.length; i++) {
    if (!(ticks[i].value > ticks[i - 1].value))
      out.push(`I10: ticks not increasing: ${texts.join(" | ")}`);
    if (Math.sign(ticks[i].pos - ticks[i - 1].pos) !== sign || sign === 0)
      out.push(`I10: tick positions not monotonic: ${ticks.map((t) => round(t.pos)).join(", ")}`);
  }
  const values = ticks.map((t) => t.value);
  if (cover) {
    const [lo, hi] = cover;
    if (Math.min(...values) > lo || Math.max(...values) < hi)
      out.push(`I10: ticks ${texts.join(" | ")} don't cover the data, ${lo} to ${hi}`);
  }
  return [...new Set(out)];
}

type Mark = { el: Element; series: number; index: number; value: number; x: string };

/** The marks matching `selector` whose names give a number, with their series (from `data-series`) and place. */
function numericMarks(root: Element, selector: string): Mark[] {
  return [...root.querySelectorAll(selector)].flatMap((el) => {
    const parts = nameParts(el.getAttribute("aria-label") ?? "");
    const value = parseNumber(parts?.value ?? "");
    if (!parts || !Number.isFinite(value)) return [];
    const series = Number(el.closest("[data-series]")?.getAttribute("data-series") ?? 1) - 1;
    return [{ el, series, index: parts.index, value, x: parts.x }];
  });
}

/** The x axis of a scatter chart, read from its tick labels (numbers along the bottom). */
function horizontalAxis(root: Element) {
  const ticks = [...root.querySelectorAll("svg text.raster-chart__tick[y]:not([transform])")]
    .map((t) => ({ value: parseNumber(t.textContent ?? ""), pos: num(t, "x") + offset(t).x }))
    .filter((t) => Number.isFinite(t.value));
  if (ticks.length < 2) return null;
  const [a, b] = [ticks[0], ticks[ticks.length - 1]];
  return (v: number) => a.pos + ((v - a.value) / (b.value - a.value)) * (b.pos - a.pos);
}

/**
 * I4 and I6: every mark with a numeric name is drawn where that value puts it.
 * Bars run from where the stack so far ends (0, unless `stacked`) to their value, points
 * sit at their value (a stacked line's at the running sum), scatter points are at their x,
 * marks are evenly spaced along their category axis, and radar points lie on their own axis at
 * one scale. With `marks`, at least that many marks must have been checked, so a check that
 * quietly skips everything fails.
 */
export function drawnAsNamed(
  root: Element,
  { stacked = false, marks }: { stacked?: boolean; marks?: number } = {},
): string[] {
  const out: string[] = [];
  const axis = valueAxis(root);
  const tol = 1;
  let checked = 0;

  /** Marks of one kind sit evenly along the category axis: `at` is each one's place on it. */
  const evenly = (group: Mark[], at: (m: Mark) => number) => {
    const sorted = group.toSorted((p, q) => p.index - q.index);
    const [first, last] = [sorted[0], sorted.at(-1)!];
    if (!first || last.index === first.index) return;
    const step = (at(last) - at(first)) / (last.index - first.index);
    for (const m of sorted) {
      const want = at(first) + (m.index - first.index) * step;
      if (Math.abs(at(m) - want) > tol)
        out.push(
          `I4: ${who(m.el)} is at ${round(at(m))} along its axis; evenly spaced it would be at ${round(want)}`,
        );
    }
  };
  /** The running total of the marks of the same place and sign (`bySign`) before `m`'s series. */
  const before = (m: Mark, all: Mark[], bySign: boolean) =>
    all
      .filter(
        (o) =>
          o.index === m.index &&
          o.series < m.series &&
          (!bySign || (m.value < 0 ? o.value < 0 : o.value >= 0)),
      )
      .reduce((total, o) => total + o.value, 0);

  const barMarks = numericMarks(root, "rect.raster-bar__bar");
  if (axis) {
    const vertical = axis.orientation === "vertical";
    for (const m of barMarks) {
      checked++;
      const o = offset(m.el);
      const start = vertical ? num(m.el, "y") + o.y : num(m.el, "x") + o.x;
      const end = start + num(m.el, vertical ? "height" : "width");
      const from = stacked ? before(m, barMarks, true) : 0;
      const want = [axis.posOf(from), axis.posOf(from + m.value)].sort((p, q) => p - q);
      const got = [start, end].sort((p, q) => p - q);
      if (Math.abs(want[0] - got[0]) > tol || Math.abs(want[1] - got[1]) > tol)
        out.push(
          `I4: ${who(m.el)} spans ${round(got[0])}–${round(got[1])}; ${from} to ${round(from + m.value)} is ${round(want[0])}–${round(want[1])}`,
        );
    }
    // Along the category axis: a stack's bars share a place; otherwise each series is evenly spaced.
    const along = (m: Mark) =>
      vertical ? num(m.el, "x") + offset(m.el).x : num(m.el, "y") + offset(m.el).y;
    if (stacked) evenly(barMarks, along);
    else
      for (const sn of new Set(barMarks.map((m) => m.series)))
        evenly(
          barMarks.filter((m) => m.series === sn),
          along,
        );

    const points = numericMarks(root, ".raster-line__point, .raster-scatter__point");
    for (const m of points) {
      checked++;
      const y = shift(markerCentre(m.el.getAttribute("d") ?? ""), offset(m.el)).y;
      // A stacked line's points sit at the running sum of the series up to and including theirs.
      const value = stacked ? before(m, points, false) + m.value : m.value;
      if (Math.abs(y - axis.posOf(value)) > tol)
        out.push(
          `I4: ${who(m.el)} is drawn at y=${round(y)}; ${value} is at y=${round(axis.posOf(value))}`,
        );
    }
    const centre = (m: Mark) => shift(markerCentre(m.el.getAttribute("d") ?? ""), offset(m.el)).x;
    const dots = points.filter((m) => m.el.classList.contains("raster-line__point"));
    evenly(dots, centre);
    // A scatter point is at its x (named in its mark), wherever it falls in the order.
    const across = horizontalAxis(root);
    for (const m of points.filter((p) => p.el.classList.contains("raster-scatter__point"))) {
      const x = parseNumber(m.x);
      if (!across || !Number.isFinite(x)) continue;
      if (Math.abs(centre(m) - across(x)) > tol)
        out.push(
          `I4: ${who(m.el)} is drawn at x=${round(centre(m))}; ${x} is at x=${round(across(x))}`,
        );
    }
  }

  // Radar: a point lies on its own axis (never mirrored through the centre),
  // and every point uses one scale.
  const spokes = [...root.querySelectorAll("line.raster-chart__axis")];
  const radar = root.querySelector(".raster-radar__point");
  if (radar && spokes.length) {
    const c = { x: num(spokes[0], "x1"), y: num(spokes[0], "y1") };
    let scale: number | undefined;
    for (const el of root.querySelectorAll(".raster-radar__point")) {
      const parts = nameParts(el.getAttribute("aria-label") ?? "");
      const v = parseNumber(parts?.value ?? "");
      if (!parts || !Number.isFinite(v)) continue;
      checked++;
      const p = markerCentre(el.getAttribute("d") ?? "");
      const r = Math.hypot(p.x - c.x, p.y - c.y);
      if (v <= 0) {
        // A value of 0 is drawn at the centre (a negative value has no point).
        if (r > tol)
          out.push(`I4: ${who(el)} is ${round(r)} px from the centre; ${v} belongs at the centre`);
        continue;
      }
      const spoke = spokes[parts.index];
      const dir = { x: num(spoke, "x2") - c.x, y: num(spoke, "y2") - c.y };
      const along = ((p.x - c.x) * dir.x + (p.y - c.y) * dir.y) / Math.hypot(dir.x, dir.y);
      if (Math.abs(along - r) > tol) out.push(`I4: ${who(el)} is not on its own axis`);
      scale ??= r / v;
      if (Math.abs(r - v * scale) > tol)
        out.push(
          `I4: ${who(el)} is ${round(r)} px out; at the others' scale ${v} is ${round(v * scale)} px`,
        );
    }
  }
  if (marks !== undefined && checked < marks)
    out.push(`I4: only ${checked} of ${marks} marks were checked against their names`);
  return out;
}

/**
 * I3: no "No data" label of a bar chart lies over a bar or another label. A label's box is
 * estimated at 7 px a character (the library's own estimate), 12 px high, turned with its text.
 */
export function missingLabelsClear(root: Element): string[] {
  const boxes = [...root.querySelectorAll("text.raster-bar__missing")].map((el) => {
    const w = (el.textContent ?? "").length * 7;
    const [x, y] = [at(el, "x", "x"), at(el, "y", "y")];
    const anchor = el.getAttribute("text-anchor");
    const along = anchor === "end" ? [-w, 0] : anchor === "middle" ? [-w / 2, w / 2] : [0, w];
    const rotated = /rotate\(-90/.test(el.getAttribute("transform") ?? "");
    // Without `dy` the y is the baseline: the text sits above it.
    const [above, below] = el.hasAttribute("dy") ? [6, 6] : [10, 2];
    const box: Box = rotated
      ? { x0: x - above, x1: x + below, y0: y - along[1], y1: y - along[0] }
      : { x0: x + along[0], x1: x + along[1], y0: y - above, y1: y + below };
    return { el, box };
  });
  const apart = (a: Box, b: Box) =>
    a.x1 - b.x0 <= 1 || b.x1 - a.x0 <= 1 || a.y1 - b.y0 <= 1 || b.y1 - a.y0 <= 1;
  const out: string[] = [];
  const solid = bars(root).filter((b) => b.width > 1 && b.height > 1);
  for (const [i, { el, box }] of boxes.entries()) {
    for (const b of solid) {
      if (!apart(box, { x0: b.x, x1: b.x + b.width, y0: b.y, y1: b.y + b.height }))
        out.push(`I3: ${who(el)} lies over the bar "${b.name}"`);
    }
    for (const other of boxes.slice(i + 1)) {
      if (!apart(box, other.box)) out.push(`I3: ${who(el)} lies over ${who(other.el)}`);
    }
  }
  return out;
}

/** The data table's body rows as text, first cell included. */
export function tableRows(root: Element): string[][] {
  return [...root.querySelectorAll("table tbody tr")].map((tr) =>
    [...tr.querySelectorAll("th, td")].map((c) => c.textContent ?? ""),
  );
}

/** I6: the table's body is exactly `expected`. */
export function tableAgrees(root: Element, expected: string[][]): string[] {
  const got = tableRows(root);
  const out: string[] = [];
  const rows = Math.max(got.length, expected.length);
  for (let i = 0; i < rows; i++) {
    const [g, e] = [got[i], expected[i]];
    if (JSON.stringify(g) !== JSON.stringify(e))
      out.push(`I6: table row ${i + 1} is ${JSON.stringify(g)}; expected ${JSON.stringify(e)}`);
  }
  return out;
}

/**
 * I6: the marks' names state the present values (formatted), each once, and
 * no other numbers. With `missingNamed` (decision D1, Line and Bar), each
 * missing value has a mark named with `noData`.
 */
export function namesAgree(
  root: Element,
  values: (number | null)[],
  {
    format,
    noData = "No data",
    missingNamed = false,
  }: { format: (v: number) => string; noData?: string; missingNamed?: boolean },
): string[] {
  const named = markNames(root).map((n) => nameParts(n)?.value ?? n);
  const want = values.filter((v): v is number => v !== null).map(format);
  const got = named.filter((v) => v !== noData);
  const out: string[] = [];
  const sorted = (a: string[]) => [...a].sort().join(" | ");
  if (sorted(got) !== sorted(want))
    out.push(
      `I6: names give values ${sorted(got) || "(none)"}; the data has ${sorted(want) || "(none)"}`,
    );
  if (missingNamed) {
    const missing = values.filter((v) => v === null).length;
    const said = named.length - got.length;
    if (said !== missing)
      out.push(`I6: ${said} marks say "${noData}"; ${missing} values are missing`);
  }
  return out;
}

/** The chart's summary: the figure's description, or a sparkline's hidden text. */
export function summaryText(root: Element): string {
  const figure = root.querySelector("[role=figure]");
  const id = figure?.getAttribute("aria-describedby");
  if (id) return root.querySelector(`[id="${id}"]`)?.textContent ?? "";
  return root.querySelector(".raster-sparkline .raster-sr-only")?.textContent ?? "";
}

/**
 * I7: the summary counts only the present values, gives their range and says
 * how many are missing. Decision D6: with no present value, it says `noData`,
 * and so does the plot.
 */
export function summaryAgrees(
  root: Element,
  values: (number | null)[],
  {
    format,
    noData = "No data",
    cannotDraw = 0,
  }: { format: (v: number) => string; noData?: string; cannotDraw?: number },
): string[] {
  const summary = summaryText(root);
  const present = values.filter((v): v is number => v !== null);
  const out: string[] = [];
  if (!present.length) {
    // Points that exist but cannot be drawn are not "no data": only a chart with nothing at all says it.
    const cannotDrawSaid = `${cannotDraw} ${cannotDraw === 1 ? "point" : "points"} cannot be drawn`;
    if (cannotDraw) {
      if (!summary.includes(`${cannotDrawSaid}.`))
        out.push(`I7: summary "${summary}" doesn't say "${cannotDrawSaid}"`);
      if (summary.includes(`${noData}.`))
        out.push(`I7: summary "${summary}" says "${noData}" for points that exist`);
    } else if (!summary.includes(noData))
      out.push(`I7: with no data the summary "${summary}" doesn't say "${noData}"`);
    // A sparkline has no plot of its own: its summary is what says it.
    const said = cannotDraw ? cannotDrawSaid : noData;
    const plot = root.querySelector(".raster-chart__plot")?.textContent ?? said;
    if (!plot.includes(said)) out.push(`I7: with nothing drawn the plot doesn't say "${said}"`);
    return out;
  }
  const count = `${present.length} ${present.length === 1 ? "point" : "points"}`;
  if (!summary.includes(count)) out.push(`I7: summary "${summary}" doesn't say "${count}"`);
  const range = `Values from ${format(Math.min(...present))} to ${format(Math.max(...present))}.`;
  if (!summary.includes(range)) out.push(`I7: summary "${summary}" doesn't say "${range}"`);
  const missing = values.length - present.length - cannotDraw;
  if (cannotDraw) {
    const said = `${cannotDraw} ${cannotDraw === 1 ? "point" : "points"} cannot be drawn`;
    if (!summary.includes(said)) out.push(`I7: summary "${summary}" doesn't say "${said}"`);
  }
  if (missing) {
    const said = `No data for ${missing} ${missing === 1 ? "point" : "points"}`;
    if (!summary.includes(said)) out.push(`I7: summary "${summary}" doesn't say "${said}"`);
  }
  return out;
}

/**
 * I8: no two marks share a name, however alike their labels (two "North"s are told apart by
 * their place, "1 of 3" and "2 of 3"), so a screen reader user can tell them apart.
 */
export function namesDistinct(root: Element): string[] {
  const names = markNames(root);
  return [...new Set(names.filter((n, i) => names.indexOf(n) !== i))].map(
    (n) => `I8: more than one mark is named "${n}"`,
  );
}

/** I8: one tab stop when the chart has marks, none when it has none; every focusable element named. */
export function oneTabStop(root: Element): string[] {
  const svg = root.querySelector("[role=figure]") ?? root;
  // A dense line's slider is in the tab order by itself.
  const sliders = svg.querySelectorAll("input[type=range]").length;
  const stops = svg.querySelectorAll("[tabindex='0']").length + sliders;
  const marks = markNames(root).length + sliders;
  const out: string[] = [];
  if (stops !== (marks ? 1 : 0)) out.push(`I8: ${stops} tab stops for ${marks} marks`);
  for (const el of svg.querySelectorAll("[tabindex]")) {
    if (!el.getAttribute("aria-label")?.trim() && !el.getAttribute("aria-labelledby"))
      out.push(`I8: ${who(el)} is focusable but has no name`);
  }
  return out;
}
