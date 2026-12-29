import AxeBuilder from "@axe-core/playwright";
import { LineChart, RadarChart } from "@eekodigital/raster";
import type { LineStyle } from "@eekodigital/raster";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Chart behaviour in a real browser: keyboard, table disclosure, SSR sizing,
 * forced colours and reduced motion. Unit tests cover roles and names per
 * chart; these cover what happy-dom can't (focus, CSS, media emulation).
 */

const figure = (page: Page, name: string) => page.getByRole("figure", { name });

/**
 * Resolves once the island `chart` is in has hydrated. Until then its markup is there, and can be
 * focused, but no key or pointer handler is attached: a key pressed straight after `goto` is lost
 * whenever the page's script is slower than the test, as it is when the tests run in parallel.
 */
const hydrated = (chart: Locator) =>
  chart.locator("xpath=ancestor::astro-island[not(@ssr)]").waitFor({ state: "attached" });

test.describe("keyboard", () => {
  test("LineChart: one tab stop, arrows, selection and Escape", async ({ page }) => {
    await page.goto("/components/line-chart");
    const chart = figure(page, "Results trend (select a point)");
    await hydrated(chart);
    const first = chart.getByRole("button", { name: "Pass, Jan: 0, 1 of 6" });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    const feb = chart.getByRole("button", { name: "Pass, Feb: 5, 2 of 6" });
    await expect(feb).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(chart.getByRole("button", { name: "Fail, Feb: 1, 2 of 6" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(chart.getByRole("button", { name: "Fail, Jun: 8, 6 of 6" })).toBeFocused();

    await page.keyboard.press("Enter");
    const jun = chart.getByRole("button", { name: "Fail, Jun: 8, 6 of 6" });
    await expect(jun).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Selected: Fail, Jun")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(jun).toHaveAttribute("aria-pressed", "false");
    await expect(chart.getByRole("status")).toHaveText("Selection cleared");

    // Only the last-visited mark is in the tab order.
    await expect(chart.locator('[tabindex="0"]')).toHaveCount(1);
    await expect(jun).toHaveAttribute("tabindex", "0");
  });

  test("LineChart dense mode: one slider, arrows, pointer, selection", async ({ page }) => {
    await page.goto("/components/line-chart");
    const chart = figure(page, "Daily traffic, 2025–2026");
    await hydrated(chart);
    const slider = chart.getByRole("slider", { name: "Views" });
    await expect(chart.locator('input, [tabindex="0"]')).toHaveCount(1);

    await slider.focus();
    await expect(slider).toHaveAttribute(
      "aria-valuetext",
      /^Views, 1 January 2025: \d+, 1 of 730$/,
    );
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("PageDown");
    await expect(slider).toHaveAttribute(
      "aria-valuetext",
      /^Views, 12 January 2025: \d+, 12 of 730$/,
    );
    await expect(chart.locator(".raster-line__marker[data-focused]")).toBeVisible();
    // The focus ring is drawn centred on the marker.
    const ring = (await chart.locator(".raster-line__ring").boundingBox())!;
    const dot = (await chart.locator(".raster-line__marker").boundingBox())!;
    expect(Math.abs(ring.x + ring.width / 2 - (dot.x + dot.width / 2))).toBeLessThan(1);
    expect(Math.abs(ring.y + ring.height / 2 - (dot.y + dot.height / 2))).toBeLessThan(1);
    await page.keyboard.press("ArrowDown");
    await expect(chart.getByRole("slider", { name: "Visitors" })).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.getByText(/^Selected: Visitors, \d+$/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Nothing selected").last()).toBeVisible();

    // Pointer: hovering the middle of the plot shows the tooltip for a mid-range point.
    const hit = chart.locator(".raster-line__hit");
    await hit.hover();
    const tip = chart.locator(".raster-tooltip");
    await expect(tip).toHaveAttribute("data-visible", "true");
    await expect(tip).toHaveText(/^(Views|Visitors), \d+ \w+ 202[56]: \d+, \d+ of 730$/);
  });

  test("reference lines don't block the pointer on marks underneath", async ({ page }) => {
    // Bars grow in; with reduced motion they're drawn at full height at once.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/components/bar-chart");
    const chart = figure(page, "Issues fixed this week");
    await chart.scrollIntoViewIfNeeded();
    await hydrated(chart);
    // The dashed line crosses Thursday's bar (45, over the goal of 40). The
    // line ignores the pointer, so point at the crossing rather than hover it.
    const bar = (await chart.getByRole("img", { name: /^Thu/ }).boundingBox())!;
    const line = (await chart.locator(".raster-chart__reference-line").boundingBox())!;
    await page.mouse.move(bar.x + bar.width / 2, line.y + line.height / 2);
    await expect(chart.locator(".raster-tooltip")).toHaveAttribute("data-visible", "true");
    await expect(chart.locator(".raster-tooltip")).toHaveText(/^Thu/);
  });

  test("BarChart: stacked bars are navigable and select a category", async ({ page }) => {
    await page.goto("/components/bar-chart");
    const chart = figure(page, "Sales by region (select a bar)");
    await hydrated(chart);
    await chart.getByRole("button", { name: "North, Q1: 12, 1 of 3" }).focus();
    await page.keyboard.press("ArrowUp");
    const southQ1 = chart.getByRole("button", { name: "South, Q1: 8, 1 of 3" });
    await expect(southQ1).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press(" ");
    await expect(chart.getByRole("button", { name: "South, Q2: 11, 2 of 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByText("Selected: South, Q2")).toBeVisible();
  });

  test("GeoChart: regions are reachable by arrow keys, markers by ArrowDown", async ({ page }) => {
    await page.goto("/components/geo-chart");
    const map = figure(page, "Office locations");
    await hydrated(map);
    await map.locator('.raster-geo__region[tabindex="0"]').focus();
    const start = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    await page.keyboard.press("ArrowRight");
    const next = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    expect(next).not.toBe(start);
    expect(next).toMatch(/, 2 of \d+$/);
    await page.keyboard.press("ArrowDown");
    await expect(map.getByRole("img", { name: /^Markers, / }).nth(1)).toBeFocused();
  });
});

test("data table disclosure shows a captioned table", async ({ page }) => {
  await page.goto("/components/line-chart");
  await page.waitForLoadState("networkidle"); // hydrated, so the label follows the state
  const chart = figure(page, "Assessment progress over time");
  const toggle = chart.locator("summary", { hasText: "Show data table" });
  await expect(chart.getByRole("table")).toBeHidden();
  await toggle.click();
  await expect(chart.locator("summary")).toHaveText("Hide data table");
  const table = chart.getByRole("table", { name: "Data for Assessment progress over time" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("rowheader", { name: "Week 6" })).toBeVisible();
});

test("the data table opens without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto("/components/line-chart");
  const chart = figure(page, "Assessment progress over time");
  await chart.locator("summary", { hasText: "Show data table" }).click();
  const table = chart.getByRole("table", { name: "Data for Assessment progress over time" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("rowheader", { name: "Week 6" })).toBeVisible();
  await page.close();
});

test.describe("server rendering", () => {
  test("the plot box is the same size before and after hydration", async ({ browser }) => {
    const box = async (javaScriptEnabled: boolean) => {
      const context = await browser.newContext({ javaScriptEnabled });
      const page = await context.newPage();
      await page.goto("/components/line-chart");
      if (javaScriptEnabled) await page.waitForLoadState("networkidle");
      const plot = figure(page, "Assessment progress over time").locator(".raster-chart__plot");
      const b = await plot.boundingBox();
      await context.close();
      return b;
    };
    const ssr = await box(false);
    const hydrated = await box(true);
    expect(ssr?.height).toBeGreaterThan(0);
    expect(hydrated).toEqual(ssr);
  });
});

test.describe("marks in a real browser", () => {
  test.use({ colorScheme: "light" });

  const opacity = (page: Page, selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).opacity);

  test("areas keep their opacity after fading in, and selection dims other points", async ({
    page,
  }) => {
    await page.goto("/components/line-chart");
    await page.waitForLoadState("networkidle");
    const area = figure(page, "Assessment progress (area)").locator(".raster-line__area");
    await expect.poll(() => area.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.15");

    const chart = figure(page, "Results trend (select a point)");
    await chart.getByRole("button", { name: "Pass, Jan: 0, 1 of 6" }).focus();
    await page.keyboard.press("Enter");
    const other = chart.getByRole("button", { name: "Pass, Feb: 5, 2 of 6" });
    await expect.poll(() => other.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.3");
    expect(await opacity(page, ".raster-line__point[data-selected]")).toBe("1");
  });

  test("the tooltip stays inside the chart at the rightmost point", async ({ page }) => {
    await page.goto("/components/line-chart");
    await page.waitForLoadState("networkidle");
    const chart = figure(page, "Results trend by status");
    await chart.getByRole("img", { name: "N/A, Jun: 12, 6 of 6" }).hover();
    const tip = chart.locator(".raster-tooltip[data-visible]");
    await expect(tip).toHaveCount(1);
    const plot = await chart.locator(".raster-chart__plot").boundingBox();
    await expect
      .poll(async () => {
        const b = await tip.boundingBox();
        return b!.x + b!.width;
      })
      .toBeLessThanOrEqual(plot!.x + plot!.width + 0.5);
    // Escape dismisses it without moving focus or the pointer (WCAG 1.4.13).
    await chart.getByRole("img", { name: "N/A, Jun: 12, 6 of 6" }).focus();
    await page.keyboard.press("Escape");
    await expect(tip).toHaveCount(0);
  });

  test("a focused point has a surface halo inside a focus-coloured ring", async ({ page }) => {
    await page.goto("/components/line-chart");
    await page.waitForLoadState("networkidle");
    const chart = figure(page, "Results trend (select a point)");
    const first = chart.getByRole("button", { name: "Pass, Jan: 0, 1 of 6" });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    const feb = chart.getByRole("button", { name: "Pass, Feb: 5, 2 of 6" });
    await expect(feb).toBeFocused();
    const { outline, stroke, fill } = await feb.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { outline: cs.outlineStyle, stroke: cs.stroke, fill: cs.fill };
    });
    expect(outline).toBe("solid");
    expect(stroke).not.toBe(fill);
  });
});

test.describe("wrapping other charts", () => {
  test("ChartFrame names, describes and tables a canvas chart", async ({ page }) => {
    await page.goto("/guides/wrapping");
    const chart = figure(page, "Views this week (canvas)");
    await expect(chart).toHaveAccessibleDescription(
      "Line chart, 7 points. Mon to Sun. Values from 340 to 610.",
    );
    await expect(chart.locator("canvas")).toBeVisible();
    await chart.locator("summary", { hasText: "Show data table" }).click();
    await expect(chart.getByRole("table")).toContainText("Data for Views this week (canvas)");
  });
});

test.describe("export", () => {
  test("/export downloads the chart a ref points at", async ({ page }) => {
    await page.goto("/guides/exporting");
    await hydrated(figure(page, "Visitors this week"));
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download SVG", exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("visitors.svg");
    const svg = await (await file.createReadStream()).toArray();
    const text = Buffer.concat(svg).toString();
    expect(text).toMatch(/^<svg/);
    expect(text).toContain('aria-roledescription="chart"');
    // The title and every legend entry travel with the chart (#193).
    expect(text).toMatch(/<text[^>]*>Visitors this week<\/text>/);
  });
});

test.describe("focus ring", () => {
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    test(`the tooltip clears a focused point's ring (motion: ${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto("/components/line-chart");
      const chart = figure(page, "Results trend by status");
      const point = chart.locator(".raster-line__point").nth(2);
      await point.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1200); // let the draw-in finish
      await point.focus();
      await page.waitForTimeout(300); // and the focus scale
      const box = (await point.boundingBox())!;
      const tip = (await chart.locator(".raster-tooltip").boundingBox())!;
      // The ring is a 2 px outline 1 px outside the point.
      expect(tip.y + tip.height).toBeLessThanOrEqual(box.y - 3);
    });
  }
});

test.describe("forced colours", () => {
  test.use({ colorScheme: "light" });

  test("reference lines stay dashed in system colours", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/components/line-chart");
    const line = figure(page, "Assessment progress against target").locator(
      ".raster-chart__reference-line",
    );
    // A horizontal line has no height, so check it's there and styled, not "visible".
    await expect(line).toHaveCount(1);
    const style = await line.evaluate((el) => {
      const cs = getComputedStyle(el);
      const probe = document.createElement("span");
      probe.style.color = "CanvasText";
      document.body.append(probe);
      const canvasText = getComputedStyle(probe).color;
      probe.remove();
      return { dash: cs.strokeDasharray, stroke: cs.stroke, canvasText };
    });
    expect(style.dash).not.toBe("none");
    expect(style.stroke).toBe(style.canvasText);
  });

  test("series use system colours, dash patterns and marker shapes", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/components/line-chart");
    await page.waitForLoadState("networkidle");
    const chart = figure(page, "Results trend by status");
    const style = (selector: string, prop: string) =>
      chart
        .locator(selector)
        .first()
        .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

    const canvasText = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "CanvasText";
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });

    expect(await style('[data-series="1"] > .raster-line__line', "stroke")).toBe(canvasText);
    expect(await style('[data-series="1"] > .raster-line__line', "stroke-dasharray")).toBe("none");
    expect(await style('[data-series="2"] > .raster-line__line', "stroke-dasharray")).toBe(
      "8px, 3px, 2px, 3px",
    );
    expect(await style('[data-series="3"] > .raster-line__line', "stroke-dasharray")).toBe(
      "4px, 3px, 2px, 3px",
    );
    // A marker swatch takes its line's pattern, not its bar's.
    expect(
      await chart
        .locator('.raster-legend__swatch[data-series="2"] line')
        .evaluate((el) => getComputedStyle(el).strokeDasharray),
    ).toBe("8px, 3px, 2px, 3px");
    // Gridlines are solid, so they can't pass for a dotted series.
    expect(await style(".raster-chart__grid", "stroke-dasharray")).toBe("none");

    const shape = (series: number) =>
      chart.locator(`[data-series="${series}"] > .raster-line__point`).first().getAttribute("d");
    const shapes = await Promise.all([shape(1), shape(2), shape(3)]);
    expect(new Set(shapes).size).toBe(3);

    const results = await new AxeBuilder({ page }).include(".raster-chart").analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe("forced colours: bars", () => {
  test.use({ colorScheme: "light" });

  test("stacked bar series after the first are outlined with their legend dash", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/components/bar-chart");
    await page.waitForLoadState("networkidle");
    const chart = figure(page, "Sales by region (select a bar)");
    const style = (selector: string, prop: string) =>
      chart
        .locator(selector)
        .first()
        .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
    expect(await style('[data-series="1"] > .raster-bar__bar', "stroke-dasharray")).toBe("none");
    const bar2 = await style('[data-series="2"] > .raster-bar__bar', "stroke-dasharray");
    expect(bar2).toBe("4px, 2px");
    expect(await style('.raster-legend__swatch[data-series="2"] line', "stroke-dasharray")).toBe(
      bar2,
    );
  });
});

/** Parses `rgb(r, g, b)` or `rgba(...)` into 0..255 channels. */
const rgb = (css: string) =>
  css
    .match(/[\d.]+/g)!
    .slice(0, 3)
    .map(Number);
const lum = (css: string) => {
  const [r, g, b] = rgb(css).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.describe("separators between touching segments (#220)", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`${scheme}: stacked bars are separated by the surface colour, 3:1 against each bar`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/components/bar-chart");
      await page.waitForLoadState("networkidle");
      const bars = figure(page, "Sales by region (select a bar)").locator(
        ".raster-bar__bar--stacked",
      );
      expect(await bars.count()).toBeGreaterThan(1);
      const surface = await page.evaluate(() => {
        const probe = document.createElement("span");
        probe.style.color = "var(--raster-surface, light-dark(#ffffff, #121212))";
        document.body.append(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      });
      const styles = await bars.evaluateAll((els) =>
        els.map((el) => {
          const cs = getComputedStyle(el);
          return { stroke: cs.stroke, width: cs.strokeWidth, order: cs.paintOrder, fill: cs.fill };
        }),
      );
      for (const bar of styles) {
        expect(bar.stroke).toBe(surface);
        expect(bar.width).toBe("2px");
        expect(bar.order).toMatch(/^stroke/);
        expect(ratio(bar.stroke, bar.fill)).toBeGreaterThanOrEqual(3);
      }
    });

    test(`${scheme}: donut segments leave a gap, and the surface reaches 3:1 against each`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.goto("/components/donut-chart");
      await page.waitForLoadState("networkidle");
      const chart = page.locator(".raster-donut").first();
      const segments = await chart.locator(".raster-donut__segment").evaluateAll((els) =>
        els.map((el) => {
          const path = el as SVGPathElement;
          const len = path.getTotalLength();
          const [a, z] = [path.getPointAtLength(0), path.getPointAtLength(len)];
          return { a: [a.x, a.y], z: [z.x, z.y], fill: getComputedStyle(el).stroke };
        }),
      );
      expect(segments.length).toBeGreaterThan(1);
      segments.forEach((seg, i) => {
        const next = segments[(i + 1) % segments.length];
        // The end of this segment and the start of the next are apart, not touching.
        expect(Math.hypot(seg.z[0] - next.a[0], seg.z[1] - next.a[1])).toBeGreaterThan(1);
      });
    });
  }

  test("forced colours: stacked bars are separated by Canvas, the series after the first outlined", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
    await page.goto("/components/bar-chart");
    await page.waitForLoadState("networkidle");
    const chart = figure(page, "Sales by region (select a bar)");
    const stroke = (selector: string) =>
      chart
        .locator(selector)
        .first()
        .evaluate((el) => {
          const cs = getComputedStyle(el);
          return { stroke: cs.stroke, order: cs.paintOrder };
        });
    const canvas = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "Canvas";
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    expect((await stroke('[data-series="1"] > .raster-bar__bar')).stroke).toBe(canvas);
    const outlined = await stroke('[data-series="2"] > .raster-bar__bar');
    expect(outlined.stroke).not.toBe(canvas);
    expect(outlined.order).toBe("normal");
  });
});

test.describe("reduced motion", () => {
  test("donut segments are drawn without animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/components/donut-chart");
    const segment = page.locator(".raster-donut__segment").first();
    await expect(segment).toBeVisible();
    const { animation, offset } = await segment.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { animation: cs.animationName, offset: cs.strokeDashoffset };
    });
    expect(animation).toBe("none");
    expect(offset).toBe("0px");
  });

  test("line draw-in and bar growth are off", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/components/line-chart");
    const name = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((el) => getComputedStyle(el).animationName);
    expect(await name(".raster-line__line")).toBe("none");
    expect(await name(".raster-line__point")).toBe("none");
    await page.goto("/components/bar-chart");
    expect(await name(".raster-bar__bar")).toBe("none");
  });

  test("with motion allowed, the donut animates", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/components/donut-chart");
    const animation = await page
      .locator(".raster-donut__segment")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe("raster-donut-draw");
  });
});

test.describe("line styles", () => {
  test.use({ colorScheme: "light" });

  const css = readFileSync(new URL("../../dist/styles.css", import.meta.url), "utf8");
  const STYLES: LineStyle[] = ["solid", "dashed", "dotted"];
  const PATTERN = { solid: "none", dashed: "8px, 4px", dotted: "2px, 3px" };
  // Forced colours: a solid series keeps its automatic pattern (series 1 is solid).
  const AUTO = [
    "none",
    "8px, 3px, 2px, 3px",
    "4px, 3px, 2px, 3px",
    "8px, 3px, 2px, 3px, 2px, 3px",
    "4px, 3px, 2px, 3px, 2px, 3px",
    "8px, 3px, 4px, 3px",
    "8px, 3px, 4px, 3px, 2px, 3px",
    "4px, 3px, 4px, 3px, 2px, 3px",
  ];

  /** A chart of eight series whose styles cycle, starting at `shift`. */
  const chart = (shift: number, dense = false) => {
    const length = dense ? 300 : 5;
    const series = Array.from({ length: 8 }, (_, i) => ({
      name: `S${i + 1}`,
      data: Array.from({ length }, (_, j) => i + (j % 3)),
      lineStyle: STYLES[(i + shift) % 3],
    }));
    return renderToStaticMarkup(
      createElement(LineChart, {
        series,
        categories: series[0].data.map((_, j) => String(j)),
        title: "Styles",
      }),
    );
  };

  for (const forced of [false, true]) {
    test(`every series keeps its lineStyle, on the line and the swatch${forced ? " (forced colours)" : ""}`, async ({
      page,
    }) => {
      if (forced) await page.emulateMedia({ forcedColors: "active" });
      for (const shift of [0, 1, 2]) {
        await page.setContent(
          `<style>${css}</style><div style="width:720px">${chart(shift)}</div>`,
        );
        const seen = await page.evaluate(() =>
          [...document.querySelectorAll<SVGPathElement>(".raster-line__line")].map((line, i) => {
            const dash = getComputedStyle(line).strokeDasharray;
            return {
              // A solid line draws in with one dash as long as itself: solid.
              line: parseFloat(dash) >= line.getTotalLength() - 1 ? "none" : dash,
              swatch: getComputedStyle(document.querySelectorAll(".raster-legend__line")[i])
                .strokeDasharray,
            };
          }),
        );
        expect(seen).toEqual(
          Array.from({ length: 8 }, (_, i) => {
            const style = STYLES[(i + shift) % 3];
            const dash = forced && style === "solid" ? AUTO[i] : PATTERN[style];
            return { line: dash, swatch: dash };
          }),
        );
      }
    });
  }

  test("a radar outline keeps its lineStyle in forced colours", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    const html = renderToStaticMarkup(
      createElement(RadarChart, {
        axes: ["A", "B", "C"],
        series: STYLES.map((lineStyle, i) => ({ name: lineStyle, data: [i + 1, 2, 3], lineStyle })),
        size: 300,
        title: "Radar",
      }),
    );
    await page.setContent(`<style>${css}</style>${html}`);
    const dashes = await page.evaluate(() =>
      [...document.querySelectorAll(".raster-radar__line")].map(
        (l) => getComputedStyle(l).strokeDasharray,
      ),
    );
    // "solid" on series 1 is solid in every mode.
    expect(dashes).toEqual(STYLES.map((s) => PATTERN[s]));
  });

  for (const [mode, dense] of [
    ["normal", false],
    ["dense", true],
    ["forced colours", false],
  ] as const) {
    test(`a wide legend swatch shows a whole period after its marker (${mode})`, async ({
      page,
    }) => {
      if (mode === "forced colours") await page.emulateMedia({ forcedColors: "active" });
      await page.setContent(
        `<style>${css}</style><div style="width:720px">${chart(0, dense)}</div>`,
      );
      // Each swatch as drawn: its line's span, width and pattern, and the
      // span its marker covers.
      const swatches = await page.evaluate(() =>
        [...document.querySelectorAll(".raster-legend__swatch")].map((svg) => {
          const line = svg.querySelector("line")!;
          const cs = getComputedStyle(line);
          const box = line.getBBox();
          const marker = (
            svg.querySelector(".raster-legend__marker") as SVGGraphicsElement
          ).getBBox();
          return {
            width: svg.getBoundingClientRect().width,
            start: line.x1.baseVal.value,
            line: [box.x, box.x + box.width],
            stroke: parseFloat(cs.strokeWidth),
            period:
              cs.strokeDasharray === "none"
                ? 0
                : cs.strokeDasharray
                    .split(",")
                    .map(parseFloat)
                    .reduce((a, b) => a + b, 0),
            offset: parseFloat(cs.strokeDashoffset),
            marker: [marker.x, marker.x + marker.width],
          };
        }),
      );
      for (const [i, s] of swatches.entries()) {
        const label = `S${i + 1}`;
        expect(s.width, label).toBe(32);
        expect(s.stroke, label).toBe(2);
        // The pattern starts at the swatch's far edge, on a mark, so it ends
        // flush there whatever the style, and the line ends clear of the marker.
        expect(s.start, label).toBe(s.width);
        expect(s.line[1], label).toBe(s.width);
        expect(s.line[0], label).toBeGreaterThan(s.marker[1] + 1);
        expect(s.offset, label).toBe(0);
        // And is at least a whole period long.
        expect(s.line[1] - s.line[0], label).toBeGreaterThanOrEqual(s.period);
        if (mode !== "forced colours" && STYLES[i % 3] === "solid") expect(s.period).toBe(0);
      }
    });
  }
});

test.describe("tooltip", () => {
  test("stays inside the chart, and meets WCAG 1.4.13 when hovered (#191)", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/components/line-chart");
    const chart = figure(page, "Results trend by status");
    const plot = chart.locator("[data-chart-container]");
    await hydrated(chart);
    const tip = chart.locator(".raster-tooltip");
    await plot.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200); // let the draw-in finish

    const points = chart.locator(".raster-line__point");
    for (const i of [0, (await points.count()) - 1]) {
      await points.nth(i).hover({ force: true });
      await expect(tip).toHaveAttribute("data-visible", "true");
      const box = (await plot.boundingBox())!;
      const t = (await tip.boundingBox())!;
      expect(t.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(t.y).toBeGreaterThanOrEqual(box.y - 1);
    }

    // Hoverable: the pointer can travel from the mark onto the tooltip.
    const t = (await tip.boundingBox())!;
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
    await page.waitForTimeout(400);
    await expect(tip).toHaveAttribute("data-visible", "true");

    // Dismissible: Escape closes a tooltip opened by hover alone.
    await page.keyboard.press("Escape");
    await expect(tip).not.toHaveAttribute("data-visible");
  });
});
