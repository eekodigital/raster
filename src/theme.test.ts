/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { rasterVars } from "./theme.js";
import { DEFAULT_SERIES_COLORS } from "./utils/palette.js";

const SRC = import.meta.dirname;

const CONTRACT = [
  "--raster-text",
  "--raster-text-subtle",
  "--raster-reference",
  "--raster-surface",
  "--raster-grid",
  "--raster-axis",
  "--raster-focus",
  "--raster-selected",
  "--raster-tooltip-bg",
  "--raster-tooltip-text",
  "--raster-series-1",
  "--raster-series-2",
  "--raster-series-3",
  "--raster-series-4",
  "--raster-series-5",
  "--raster-series-6",
  "--raster-series-7",
  "--raster-series-8",
];

const css = readFileSync(join(SRC, "styles.css"), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|css)$/.test(d.name) && !/\.test\.tsx?$/.test(d.name) ? [path] : [];
  });
}
const sources = [
  ...sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") })),
  // The palette builds its var() strings from a template; check the output.
  { path: "DEFAULT_SERIES_COLORS", text: DEFAULT_SERIES_COLORS.join("\n") },
];

/** Custom properties read via var(), with comments stripped. */
function varReads(text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return [...code.matchAll(/var\(\s*(--[\w-]*\w)\b/g)]
    .map((m) => m[1])
    .filter((name) => !code.includes(`var(${name}-\${`));
}

describe("/theme contract", () => {
  it("exports exactly the documented variables, as var() references", () => {
    expect(rasterVars).toMatchInlineSnapshot(`
      {
        "axis": "var(--raster-axis)",
        "focus": "var(--raster-focus)",
        "grid": "var(--raster-grid)",
        "reference": "var(--raster-reference)",
        "selected": "var(--raster-selected)",
        "series1": "var(--raster-series-1)",
        "series2": "var(--raster-series-2)",
        "series3": "var(--raster-series-3)",
        "series4": "var(--raster-series-4)",
        "series5": "var(--raster-series-5)",
        "series6": "var(--raster-series-6)",
        "series7": "var(--raster-series-7)",
        "series8": "var(--raster-series-8)",
        "surface": "var(--raster-surface)",
        "text": "var(--raster-text)",
        "textSubtle": "var(--raster-text-subtle)",
        "tooltipBg": "var(--raster-tooltip-bg)",
        "tooltipText": "var(--raster-tooltip-text)",
      }
    `);
    expect(Object.values(rasterVars).map((v) => v.slice(4, -1))).toEqual(CONTRACT);
  });

  it("is a plain object with no runtime imports", () => {
    const theme = readFileSync(join(SRC, "theme.ts"), "utf8");
    expect(theme).not.toMatch(/^import /m);
  });

  it("charts read no custom properties outside the contract", () => {
    const internal = new Set([
      "--line-length",
      "--gauge-pct",
      "--gauge-value-size",
      "--gauge-label-size",
      "--donut-duration",
      "--donut-delay",
    ]);
    for (const { path, text } of sources) {
      for (const name of varReads(text)) {
        if (internal.has(name)) continue;
        expect(CONTRACT, `${path} reads ${name}`).toContain(name);
      }
    }
  });

  it("no source reads app tokens (--color-*, --font-*, --spacing-*)", () => {
    for (const { path, text } of sources) {
      expect(
        varReads(text).filter((n) => /^--(color|font|spacing)-/.test(n)),
        path,
      ).toEqual([]);
    }
  });

  it("every contract variable is read by the stylesheet or the default palette", () => {
    const read = new Set(sources.flatMap(({ text }) => varReads(text)));
    for (const name of CONTRACT) expect(read, name).toContain(name);
  });

  it("declares nothing at :root", () => {
    const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/:root/);
    expect(code).not.toMatch(/^\s*--raster-[\w-]+\s*:/m);
  });

  it("falls back to currentColor for text, axis, focus and selection", () => {
    for (const name of ["--raster-text", "--raster-axis", "--raster-focus", "--raster-selected"]) {
      const reads = [...css.matchAll(new RegExp(`var\\(${name},\\s*([^)]+)\\)`, "g"))];
      expect(reads.length, name).toBeGreaterThan(0);
      for (const [, fallback] of reads) expect(fallback.trim(), name).toBe("currentColor");
    }
  });

  it("falls back to a 25% currentColor mix for the grid", () => {
    const reads = [...css.matchAll(/var\(--raster-grid,\s*(.+?)\);/g)];
    expect(reads.length).toBeGreaterThan(0);
    for (const [, fallback] of reads) {
      expect(fallback).toBe("color-mix(in srgb, currentColor 25%, transparent)");
    }
  });

  it("ships forced-colours rules using system colours", () => {
    const block = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(block).toContain("CanvasText");
    expect(block).toContain("Highlight");
    expect(block).toMatch(/stroke-dasharray/);
  });

  it("gives each forced-colours bar series its legend line's dash pattern", () => {
    const block = css.slice(css.indexOf("@media (forced-colors: active)"));
    const rules = [...block.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => ({
      sel,
      body,
    }));
    for (let n = 2; n <= 8; n++) {
      const rule = rules.find((r) => r.sel.includes(`[data-series="${n}"] > .raster-bar__bar`));
      expect(rule?.body, `bar series ${n}`).toMatch(/stroke-dasharray/);
      expect(rule?.sel, `bar series ${n}`).toContain(
        `.raster-legend__swatch[data-series="${n}"] line`,
      );
    }
    // Bars are no longer told apart only by CanvasText/GrayText alternation.
    expect(block).not.toMatch(/raster-bar__bar[^{}]*\{\s*fill: GrayText/);
  });

  describe("dash patterns", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    const normal = css.slice(0, css.indexOf("@media (forced-colors: active)"));
    const rules = (text: string) =>
      [...text.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)].map(
        ([, sel, body]) => ({ sel: sel.trim(), body }),
      );
    const dash = (body: string) => /stroke-dasharray:\s*([^;!]+)/.exec(body)?.[1].trim();
    const pattern = (text: string, selector: string) =>
      dash(rules(text).find((r) => r.sel.split(/,\s*/).includes(selector))?.body ?? "");

    it("draws each lineStyle the same on the line, the radar outline and the swatch", () => {
      for (const style of ["dashed", "dotted"]) {
        const line = pattern(normal, `.raster-line__line--${style}`);
        expect(line, style).toBeTruthy();
        expect(pattern(normal, `.raster-radar__line--${style}`), style).toBe(line);
        expect(pattern(normal, `.raster-legend__line--${style}`), style).toBe(line);
      }
      // dashed is 8 px dashes only, dotted 2 px dots only.
      const marks = (p: string | undefined) => new Set(p!.split(" ").filter((_, i) => i % 2 === 0));
      expect(marks(pattern(normal, ".raster-line__line--dashed"))).toEqual(new Set(["8"]));
      expect(marks(pattern(normal, ".raster-line__line--dotted"))).toEqual(new Set(["2"]));
      // Neither is a gridline's or reference line's pattern.
      for (const other of [".raster-chart__grid", ".raster-chart__reference-line"])
        expect([
          pattern(normal, ".raster-line__line--dashed"),
          pattern(normal, ".raster-line__line--dotted"),
        ]).not.toContain(pattern(normal, other));
    });

    it("lets a dashed or dotted lineStyle replace the automatic pattern on any series", () => {
      const all = rules(forced);
      const lastAuto = all.findLastIndex((r) => /\[data-series="\d"\]/.test(r.sel));
      for (const style of ["dashed", "dotted"]) {
        const i = all.findIndex((r) =>
          r.sel.split(/,\s*/).includes(`[data-series] > .raster-line__line--${style}`),
        );
        // Later than every per-series rule, at least as specific, and !important.
        expect(i, style).toBeGreaterThan(lastAuto);
        expect(all[i].sel.split(/,\s*/), style).toEqual([
          `[data-series] > .raster-line__line--${style}`,
          `[data-series] > .raster-radar__line--${style}`,
          `.raster-legend__swatch[data-series] .raster-legend__line--${style}`,
        ]);
        expect(all[i].body, style).toMatch(/!important/);
        // The same pattern as outside forced colours.
        expect(dash(all[i].body), style).toBe(pattern(normal, `.raster-line__line--${style}`));
      }
      // "solid" is the same as unset: no modifier, so no rule.
      expect(css).not.toMatch(/--solid/);
    });

    /**
     * How a stretch of line reads: its marks and gaps in order, each a class
     * (D a dot up to 3 px, S a short dash up to 6, L a long one up to 11, V
     * longer; g a gap up to 3 px, G longer). A mark cut by the window's end is
     * marked "~", and a sliver under 2 px there is left out.
     */
    function reads(dasharray: string | undefined, offset: number, width: number): string {
      const p = !dasharray || dasharray === "none" ? [] : dasharray.split(/[\s,]+/).map(Number);
      // An odd count repeats, as in SVG.
      const pat = p.length % 2 ? [...p, ...p] : p;
      const period = pat.reduce((a, b) => a + b, 0);
      const ink = (x: number) => {
        if (!period) return true;
        let s = (((x + offset) % period) + period) % period;
        for (const [i, v] of pat.entries()) {
          if (s < v) return i % 2 === 0;
          s -= v;
        }
        return false;
      };
      const runs: { ink: boolean; len: number }[] = [];
      for (let x = 0.25; x < width; x += 0.5) {
        const on = ink(x);
        if (runs.at(-1)?.ink === on) runs.at(-1)!.len += 0.5;
        else runs.push({ ink: on, len: 0.5 });
      }
      return runs
        .flatMap(({ ink: on, len }, i) => {
          const edge = i === 0 || i === runs.length - 1;
          if (edge && (!on || len < 2)) return [];
          const c = on
            ? len <= 3
              ? "D"
              : len <= 6
                ? "S"
                : len <= 11
                  ? "L"
                  : "V"
            : len <= 3
              ? "g"
              : "G";
          return [c + (edge && on ? "~" : "")];
        })
        .join(" ");
    }

    /**
     * A pattern's rhythm on a long line, whatever the phase: its marks and gaps
     * classed as in `reads`, one period, from the turn that sorts first.
     */
    const rhythm = (dasharray: string | undefined) => {
      if (!dasharray || dasharray === "none") return "solid";
      let c = dasharray
        .split(/[\s,]+/)
        .map(Number)
        .map((v, i) =>
          i % 2 ? (v <= 3 ? "g" : "G") : v <= 3 ? "D" : v <= 6 ? "S" : v <= 11 ? "L" : "V",
        );
      // "D g D g" is "D g".
      for (let k = 2; k < c.length; k += 2)
        if (c.length % k === 0 && c.every((x, i) => x === c[i % k])) {
          c = c.slice(0, k);
          break;
        }
      const turns = c.flatMap((_, i) =>
        i % 2 ? [] : [[...c.slice(i), ...c.slice(0, i)].join(" ")],
      );
      return turns.toSorted()[0];
    };

    it("keeps every series distinct in a 12 px bar swatch, a 32 px line swatch and on the line", () => {
      const series = [1, 2, 3, 4, 5, 6, 7, 8];
      // Bars: the swatch's 12 px line (series 1 is solid).
      const bar = series.map((n) =>
        reads(
          n === 1 ? "none" : pattern(forced, `.raster-legend__swatch[data-series="${n}"] line`),
          0,
          12,
        ),
      );
      expect(new Set(bar).size, bar.join(" | ")).toBe(8);
      // Each bar swatch shows at least two whole marks, so none passes for a short solid line.
      for (const r of bar.slice(1))
        expect(r.split(" ").filter((c) => /^[DSLV]~?$/.test(c)).length, r).toBeGreaterThanOrEqual(
          2,
        );
      // A marker swatch matches both its line's rule and its bar's, equally
      // specific: the line's rule must come later.
      const all = rules(forced);
      for (const n of series.slice(1)) {
        const at = (sel: string) => all.findIndex((r) => r.sel.split(/,\s*/).includes(sel));
        expect(
          at(`.raster-legend__swatch--marker[data-series="${n}"] line`),
          `${n}`,
        ).toBeGreaterThan(at(`.raster-legend__swatch[data-series="${n}"] line`));
      }
      // Each bar outline has its swatch's pattern.
      for (const n of series.slice(1))
        expect(pattern(forced, `[data-series="${n}"] > .raster-bar__bar`)).toBe(
          pattern(forced, `.raster-legend__swatch[data-series="${n}"] line`),
        );

      // Lines: the automatic patterns, the same on radar outlines and marker swatches.
      const auto = series.map((n) =>
        n === 1 ? "none" : pattern(forced, `[data-series="${n}"] > .raster-line__line`),
      );
      for (const [i, p] of auto.entries()) {
        const n = i + 1;
        expect(
          pattern(forced, `[data-series="${n}"] > .raster-radar__line`) ?? "none",
          `${n}`,
        ).toBe(n === 1 ? "none" : p);
        if (n > 1)
          expect(pattern(forced, `.raster-legend__swatch--marker[data-series="${n}"] line`)).toBe(
            p,
          );
      }
      // Then dashed and dotted lineStyles, which keep their patterns there.
      const lines = [
        ...auto,
        pattern(normal, ".raster-line__line--dashed"),
        pattern(normal, ".raster-line__line--dotted"),
      ];
      // The wide swatch's 23 px of line after its marker, from the pattern's start.
      const swatch = lines.map((p) => reads(p, 0, 23));
      expect(new Set(swatch).size, swatch.join(" | ")).toBe(10);
      // On the line, one period's rhythm, whatever the phase; reference lines
      // keep their dash in forced colours, so they count too.
      const line = [...lines, pattern(normal, ".raster-chart__reference-line")].map(rhythm);
      expect(new Set(line).size, line.join(" | ")).toBe(11);
    });

    it("draws forced-colours gridlines solid in GrayText, and the 0 baseline in CanvasText", () => {
      const grid = rules(forced).find((r) => r.sel.split(/,\s*/).includes(".raster-chart__grid"));
      expect(grid?.body).toMatch(/stroke: GrayText/);
      expect(dash(grid!.body)).toBe("none");
      const zero = rules(forced).find((r) =>
        r.sel.split(/,\s*/).includes(".raster-chart__grid--zero"),
      );
      expect(zero?.body).toMatch(/stroke: CanvasText/);
    });
  });

  it("fades marks in without pinning their opacity, so dimming and area opacity apply", () => {
    const keyframes = /@keyframes raster-fade-in \{([^]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(keyframes).toContain("from");
    expect(keyframes).not.toMatch(/\bto\b/);
    const uses = [...css.matchAll(/animation: raster-fade-in ([^;]+);/g)].map((m) => m[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const use of uses) expect(use).not.toMatch(/\b(both|forwards)\b/);
  });

  it("gives focused points a surface halo inside a focus-coloured ring", () => {
    const rule = /\.raster-radar__point:focus-visible \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/stroke: var\(--raster-surface,/);
    expect(rule).toMatch(/outline: 2px solid var\(--raster-focus, currentColor\)/);
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(forced).toMatch(/\.raster-line__point:focus-visible,[^{]*\{\s*outline-color: Highlight/);
  });
});
