import { DonutChart, Gauge, Sparkline } from "@eekodigital/raster";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Text and marks drawn at small sizes: a donut's state text, a gauge's value and a sparkline's
 * single point. Real geometry (where text ends, what is painted), so a browser; the charts are
 * server-rendered at a fixed size, so nothing has to hydrate.
 */

const css = readFileSync(new URL("../../dist/styles.css", import.meta.url), "utf8");

const show = (page: Page, chart: ReactElement) =>
  page.setContent(
    `<style>${css} body{margin:20px;font-family:sans-serif} *{animation:none!important}</style>${renderToStaticMarkup(chart)}`,
  );

/** The boxes of each line of text in `selector`, and of the chart's SVG, in page px. */
const textBoxes = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const box = (r: DOMRect) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    const lines: (ReturnType<typeof box> & { text: string })[] = [];
    for (const el of document.querySelectorAll(sel)) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        // A text node that wraps has a box per line.
        for (const r of range.getClientRects())
          if (r.width > 0) lines.push({ text: node.textContent ?? "", ...box(r) });
      }
    }
    const svg = document.querySelector("svg[data-raster-chart]")!.getBoundingClientRect();
    return { lines, svg: box(svg) };
  }, selector);

type Box = { left: number; top: number; right: number; bottom: number };
const corners = (b: Box) => [
  [b.left, b.top],
  [b.right, b.top],
  [b.left, b.bottom],
  [b.right, b.bottom],
];
/** How far the box's farthest corner is from the middle of `svg`. */
const reach = (b: Box, svg: Box) =>
  Math.max(
    ...corners(b).map(([x, y]) =>
      Math.hypot(x - (svg.left + svg.right) / 2, y - (svg.top + svg.bottom) / 2),
    ),
  );
const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const ZEROS = [
  { label: "Rent", value: 0, color: "#1d4ed8" },
  { label: "Fees", value: 0, color: "#b45309" },
];
const NEGATIVE = ZEROS.map((d) => ({ ...d, value: -5 }));
const MISSING = ZEROS.map((d) => ({ ...d, value: null }));

test.describe("a donut's state text", () => {
  for (const [state, data, words] of [
    ["all zero", ZEROS, "All values are 0"],
    ["cannot be drawn", NEGATIVE, "2 points cannot be drawn"],
    ["no data", MISSING, "No data"],
  ] as const) {
    for (const size of [96, 120, 160, 240]) {
      test(`${state}, at ${size}px: stays inside the chart`, async ({ page }) => {
        await show(page, createElement(DonutChart, { title: "T", size, data: [...data] }));
        const { lines, svg } = await textBoxes(page, ".raster-chart__no-data");
        expect(
          lines
            .map((l) => l.text)
            .join("")
            .replace(/\s+/g, " ")
            .trim(),
        ).toBe(words);
        for (const line of lines) {
          expect(line.left, line.text).toBeGreaterThanOrEqual(svg.left);
          expect(line.right, line.text).toBeLessThanOrEqual(svg.right);
          expect(line.top, line.text).toBeGreaterThanOrEqual(svg.top);
          expect(line.bottom, line.text).toBeLessThanOrEqual(svg.bottom);
        }
      });
    }
  }

  // The empty ring is drawn only when every value is 0: that is when text could run over it. At
  // 96px the hole is 44px across, too small for the words at a readable size (see the test above).
  for (const size of [120, 140, 160, 200, 240]) {
    test(`all zero, at ${size}px: does not run over the empty ring`, async ({ page }) => {
      await show(page, createElement(DonutChart, { title: "T", size, data: ZEROS }));
      const { lines, svg } = await textBoxes(page, ".raster-chart__no-data");
      const track = await page.locator(".raster-donut__track").evaluate((el) => ({
        r: +el.getAttribute("r")!,
        width: +el.getAttribute("stroke-width")!,
      }));
      const hole = track.r - track.width / 2;
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) expect(reach(line, svg), line.text).toBeLessThanOrEqual(hole);
    });
  }

  for (const [state, data, words] of [
    ["all zero", ZEROS, "All values are 0"],
    ["cannot be drawn", NEGATIVE, "2 points cannot be drawn"],
    ["no data", MISSING, "No data"],
  ] as const) {
    test(`${state}, with the author's centre content: both are shown, neither over the other`, async ({
      page,
    }) => {
      await show(
        page,
        createElement(
          DonutChart,
          { title: "T", size: 200, data: [...data] },
          createElement("strong", { className: "total" }, "Total spend"),
        ),
      );
      const own = await textBoxes(page, ".total");
      const state = await textBoxes(page, ".raster-chart__no-data");
      expect(own.lines.map((l) => l.text)).toEqual(["Total spend"]);
      // One text node, on as many lines as it wraps to.
      expect([...new Set(state.lines.map((l) => l.text))]).toEqual([words]);
      for (const a of own.lines)
        for (const b of state.lines) expect(overlap(a, b), `${a.text} / ${b.text}`).toBe(false);
      // Said once, not twice.
      await expect(page.locator(".raster-chart__no-data")).toHaveCount(1);
    });
  }
});

test.describe("a gauge's value", () => {
  for (const size of [60, 80, 100, 120, 160, 200]) {
    for (const [name, props] of [
      ["60", { value: 60, max: 100 }],
      ["100%", { value: 100, max: 100, formatValue: (v: number) => `${v}%` }],
      ["1,234", { value: 1234, max: 2000 }],
    ] as const) {
      test(`"${name}" at ${size}px is inside the ring`, async ({ page }) => {
        await show(page, createElement(Gauge, { title: "Score", size, ...props }));
        const { lines, svg } = await textBoxes(page, ".raster-gauge__value");
        expect(lines.map((l) => l.text)).toEqual([name]);
        // The ring's inside edge: the default thickness is 10.
        expect(reach(lines[0], svg)).toBeLessThanOrEqual(size / 2 - 10);
      });
    }
  }
  // "No data" is seven letters and is not shrunk below 11px, so that it can be read: under 80px
  // across it runs over the ring (by 9px at 60px), as the stylesheet says it may.
  for (const size of [80, 100, 120, 160, 200]) {
    test(`"No data" at ${size}px is inside the ring`, async ({ page }) => {
      await show(page, createElement(Gauge, { title: "Score", size, value: NaN, max: 100 }));
      const { lines, svg } = await textBoxes(page, ".raster-gauge__value");
      expect(lines.map((l) => l.text)).toEqual(["No data"]);
      expect(reach(lines[0], svg)).toBeLessThanOrEqual(size / 2 - 10);
    });
  }
});

test.describe("a sparkline with one value", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "pixel check, Chromium only");
  test.use({ colorScheme: "light", deviceScaleFactor: 1 });

  for (const [name, data] of [
    ["the only value", [7]],
    ["one present value among missing ones", [null, null, 7, null]],
  ] as const) {
    test(`${name} is painted as a dot`, async ({ page }) => {
      await show(
        page,
        createElement(Sparkline, { title: "Views", data: [...data], width: 100, color: "#c00" }),
      );
      const box = (await page.locator(".raster-sparkline").boundingBox())!;
      expect(box.width).toBe(100);
      const shot = await page.screenshot({ clip: box });
      const dot = await page.evaluate(async (png) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${png}`)).blob(),
        );
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
        ctx.drawImage(bitmap, 0, 0);
        const { data: px, width } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        // Pixels that are the line's red, not the white page.
        const xs: number[] = [];
        const ys: number[] = [];
        for (let i = 0; i < px.length; i += 4)
          if (px[i] > 150 && px[i + 1] < 100 && px[i + 2] < 100) {
            xs.push((i / 4) % width);
            ys.push(Math.floor(i / 4 / width));
          }
        return {
          count: xs.length,
          width: xs.length ? Math.max(...xs) - Math.min(...xs) + 1 : 0,
          height: ys.length ? Math.max(...ys) - Math.min(...ys) + 1 : 0,
        };
      }, shot.toString("base64"));
      // A round dot about 4px across, not a line and not nothing.
      expect(dot.count).toBeGreaterThanOrEqual(6);
      expect(dot.width).toBeGreaterThanOrEqual(3);
      expect(dot.width).toBeLessThanOrEqual(6);
      expect(dot.height).toBeGreaterThanOrEqual(3);
      expect(dot.height).toBeLessThanOrEqual(6);
    });
  }
});
