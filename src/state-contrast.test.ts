/**
 * Contrast inside a chart, for each state a mark can be in, computed from the palette and
 * the shipped stylesheet (#224). happy-dom can't see colour, and axe can't judge SVG fills,
 * so these numbers are the only check on WCAG 1.4.11 (non-text contrast) for states other than rest.
 *
 * A state that fails today is `it.fails` with its issue, so it flips when the fix lands (TESTING.md).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_COLOR_SCALE } from "./components/GeoChart/GeoChart.js";
import { PALETTE_SURFACES, SERIES_PALETTE_DARK, SERIES_PALETTE_LIGHT } from "./utils/palette.js";
import { contrast } from "./test-utils/contrast.js";

const css = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");

/** Every `selector { declarations }` outside a media query's own rule list, flattened. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
  selectors: sel
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(",")
    .map((s) => s.trim()),
  body,
}));

/** The value a stylesheet gives `property` to `selector`, from the last matching rule. */
function declared(selector: string, property: string): string | undefined {
  let value: string | undefined;
  for (const r of rules)
    if (r.selectors.includes(selector))
      value = new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+)`).exec(r.body)?.[1].trim() ?? value;
  return value;
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
/** `colour` laid over `surface` at `alpha`, composited in sRGB as a browser does. */
const over = (colour: string, surface: string, alpha: number) =>
  hex(channels(colour).map((v, i) => alpha * v + (1 - alpha) * channels(surface)[i]));

const SCHEMES = [
  ["light", SERIES_PALETTE_LIGHT],
  ["dark", SERIES_PALETTE_DARK],
] as const;

/** The lowest contrast against its surface of any palette colour drawn at `alpha`. */
function worst(palette: readonly string[], surface: string, alpha: number) {
  return Math.min(...palette.map((c) => contrast(over(c, surface, alpha), surface)));
}

describe("dimmed marks (#197, WCAG 1.4.11)", () => {
  const alphas = rules
    .filter((r) => r.selectors.some((s) => s.includes("[data-dimmed]")))
    .map((r) => Number(/opacity:\s*([\d.]+)/.exec(r.body)?.[1]))
    .filter(Number.isFinite);

  it("finds the dimmed rules", () => {
    expect(alphas.length).toBeGreaterThan(3);
  });

  for (const [scheme, palette] of SCHEMES)
    for (const surface of PALETTE_SURFACES[scheme])
      // Known bug: #197 (5.0). Dimmed marks reach 1.4 to 1.6:1.
      it.fails(`${scheme}: a dimmed mark reaches 3:1 on ${surface}`, () => {
        for (const alpha of new Set(alphas))
          expect(worst(palette, surface, alpha), `opacity ${alpha}`).toBeGreaterThanOrEqual(3);
      });
});

describe("hovered marks (#224, WCAG 1.4.11)", () => {
  const hovered = [
    ["BarChart bar", ".raster-bar__bar:hover", "opacity"],
    ["DonutChart segment", ".raster-donut__segment:hover", "opacity"],
    ["GeoChart region", ".raster-geo__region:hover", "fill-opacity"],
    ["GeoChart marker", ".raster-geo__marker:hover", "fill-opacity"],
  ] as const;

  for (const [name, selector, property] of hovered)
    for (const [scheme, palette] of SCHEMES)
      for (const surface of PALETTE_SURFACES[scheme])
        it(`${name}, ${scheme}: hovering keeps every palette colour at 3:1 on ${surface}`, () => {
          const alpha = Number(declared(selector, property) ?? 1);
          expect(worst(palette, surface, alpha), `${property} ${alpha}`).toBeGreaterThanOrEqual(3);
        });

  it("shows hover with an outline in the text colour, not by fading the mark", () => {
    for (const [, selector] of hovered)
      expect(declared(selector, "filter"), selector).toMatch(
        /drop-shadow\(.*var\(--raster-text, currentColor\)/,
      );
  });
});

describe("GeoChart colours (#196, WCAG 1.4.11)", () => {
  /** Each default step is the series colour mixed with the surface: `color-mix(..., colour N%, surface)`. */
  const share = (step: string) => Number(/ (\d+)%,/.exec(step)?.[1] ?? 100) / 100;

  for (const [scheme, palette] of SCHEMES)
    for (const surface of PALETTE_SURFACES[scheme])
      DEFAULT_COLOR_SCALE.forEach((step, i) => {
        const test = i === DEFAULT_COLOR_SCALE.length - 1 ? it : it.fails;
        // Known bug: #196 (5.0). The lowest two steps fade into the surface.
        test(`${scheme}: colour step ${i + 1} reaches 3:1 on ${surface}`, () => {
          const colour = over(palette[0], surface, share(step));
          expect(contrast(colour, surface)).toBeGreaterThanOrEqual(3);
        });
      });

  const surfaceOf = (value: string | undefined) => /light-dark\((#\w+), (#\w+)\)/.exec(value ?? "");

  for (const [scheme, , column] of [
    ["light", 0, 1],
    ["dark", 1, 2],
  ] as const)
    // Known bug: #196 (5.0). Region borders are the surface colour: 1:1 against it.
    it.fails(`${scheme}: a region's border reaches 3:1 on the surface`, () => {
      const stroke = surfaceOf(declared(".raster-geo__region", "stroke"));
      const surface = PALETTE_SURFACES[scheme][0];
      expect(stroke, "the border is a light-dark() pair").not.toBeNull();
      expect(contrast(stroke![column], surface)).toBeGreaterThanOrEqual(3);
    });
});

describe("The zero line (a solid baseline, WCAG 1.4.11)", () => {
  // The line is the text colour (`currentColor`) by default; black and white are the strongest case.
  const SCHEMES_TEXT = [
    ["light", "#000000", "#ffffff"],
    ["dark", "#ffffff", "#121212"],
  ] as const;

  for (const selector of [".raster-chart__grid--zero", ".raster-chart__axis"])
    it(`${selector} snaps to whole device pixels`, () => {
      // Without this a 1px line centred between pixels is two pixels at partial strength.
      expect(declared(selector, "shape-rendering")).toBe("crispEdges");
    });

  for (const [scheme, text, surface] of SCHEMES_TEXT)
    it(`${scheme}: the line reaches 3:1 whole, and even at 70% of a pixel`, () => {
      // 70% is a line centred at x.8 (a pixel gets 0.7, its neighbour 0.3): what a horizontal
      // chart's zero line gets at some container widths, and a vertical chart's does not.
      expect(contrast(text, surface)).toBeGreaterThan(15);
      expect(contrast(over(text, surface, 0.7), surface)).toBeGreaterThanOrEqual(3);
      // A line centred on a pixel boundary is two pixels at 50%: below the whole line by far.
      expect(contrast(over(text, surface, 0.5), surface)).toBeLessThan(contrast(text, surface) / 2);
    });
});
