import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_SERIES_COLORS,
  PALETTE_SURFACES,
  SERIES_PALETTE_DARK,
  SERIES_PALETTE_LIGHT,
  seriesColor,
} from "./palette.js";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("contrast()", () => {
  it("matches known WCAG values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});

describe("default series palette", () => {
  it("has eight distinct slots per scheme", () => {
    expect(SERIES_PALETTE_LIGHT).toHaveLength(8);
    expect(SERIES_PALETTE_DARK).toHaveLength(8);
    expect(new Set(SERIES_PALETTE_LIGHT).size).toBe(8);
    expect(new Set(SERIES_PALETTE_DARK).size).toBe(8);
  });

  for (const [scheme, palette] of [
    ["light", SERIES_PALETTE_LIGHT],
    ["dark", SERIES_PALETTE_DARK],
  ] as const) {
    for (const surface of PALETTE_SURFACES[scheme]) {
      it(`every ${scheme} series has ≥3:1 contrast on ${surface} (WCAG 1.4.11)`, () => {
        for (const color of palette) {
          expect(contrast(color, surface), `${color} on ${surface}`).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }

  it("reads --raster-series-N with a light-dark() fallback", () => {
    expect(DEFAULT_SERIES_COLORS[0]).toBe("var(--raster-series-1, light-dark(#0072b2, #308dcf))");
    DEFAULT_SERIES_COLORS.forEach((c, i) => {
      expect(c).toBe(
        `var(--raster-series-${i + 1}, light-dark(${SERIES_PALETTE_LIGHT[i]}, ${SERIES_PALETTE_DARK[i]}))`,
      );
    });
  });

  it("cycles after eight series", () => {
    expect(seriesColor(8)).toBe(seriesColor(0));
    expect(seriesColor(9)).toBe(seriesColor(1));
  });
});

/** The surface colour a separator is drawn in: `--raster-surface`, falling back to the first surface. */
const separatorFallback = `light-dark(${PALETTE_SURFACES.light[0]}, ${PALETTE_SURFACES.dark[0]})`;

describe("separators between touching marks (WCAG 1.4.11, #220)", () => {
  for (const [scheme, palette] of [
    ["light", SERIES_PALETTE_LIGHT],
    ["dark", SERIES_PALETTE_DARK],
  ] as const) {
    for (const surface of PALETTE_SURFACES[scheme]) {
      it(`a ${scheme} separator in ${surface} reaches 3:1 against both neighbours, for every pair that can touch`, () => {
        for (const [i, a] of palette.entries())
          for (const [j, b] of palette.entries()) {
            if (i === j) continue;
            // Any two colours can touch: the palette cycles and series can be reordered.
            expect(
              Math.min(contrast(surface, a), contrast(surface, b)),
              `${a} | ${b}`,
            ).toBeGreaterThanOrEqual(3);
          }
      });
    }

    it(`no two ${scheme} colours differ enough in lightness to tell touching marks apart`, () => {
      // So a separator is needed, and a future change cannot rely on greyscale as a cue (#195).
      for (const [i, a] of palette.entries())
        for (const b of palette.slice(i + 1)) expect(contrast(a, b), `${a} | ${b}`).toBeLessThan(3);
    });
  }

  const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");

  it("draws stacked bars' separator in the surface colour, over the same fallback as the palette's", () => {
    const rule = /\.raster-bar__bar--stacked\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain(`stroke: var(--raster-surface, ${separatorFallback})`);
    expect(rule).toMatch(/paint-order:\s*stroke/);
  });

  it("uses the same surface variable and fallback elsewhere in the stylesheet", () => {
    expect(css).toContain(`var(--raster-surface, ${separatorFallback})`);
  });
});
