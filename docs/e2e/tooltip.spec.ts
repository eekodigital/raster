import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Where a tooltip is drawn, and whether the pointer can get to it, on charts with little room.
 * Real layout, so nothing is measured for the chart: the fixture page (`/e2e/tooltips`) is laid
 * out by the browser. WCAG 1.4.13 (content on hover or focus): the tooltip is visible in full,
 * and hoverable.
 */

const figure = (page: Page, name: string) => page.getByRole("figure", { name, exact: true });
const tooltip = (chart: Locator) => chart.locator(".raster-tooltip");
const plot = (chart: Locator) => chart.locator("[data-chart-container]");

/** A point on the mark: the middle of a bar, or halfway along a donut segment's arc. */
const pointOn = (mark: Locator) =>
  mark.evaluate((el) => {
    // A donut segment is a stroked arc with no fill: its box's middle is in the donut's hole.
    if (el instanceof SVGPathElement && getComputedStyle(el).fill === "none") {
      const p = el.getPointAtLength(el.getTotalLength() / 2).matrixTransform(el.getScreenCTM()!);
      return { x: p.x, y: p.y };
    }
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });

/** Points at `mark` and waits for its tooltip. */
async function point(page: Page, chart: Locator, mark: Locator) {
  // From somewhere with no chart under it, so the last mark's tooltip has gone.
  await page.mouse.move(0, 0);
  await expect(tooltip(chart)).not.toHaveAttribute("data-visible");
  await mark.scrollIntoViewIfNeeded();
  const at = await pointOn(mark);
  await page.mouse.move(at.x, at.y);
  await expect(tooltip(chart)).toHaveAttribute("data-visible", "true");
  await expect(tooltip(chart)).toHaveText((await mark.getAttribute("aria-label"))!);
  return at;
}

/** The tooltip's whole box is inside the chart's plot. */
async function expectInside(chart: Locator) {
  await expect(async () => {
    const box = (await plot(chart).boundingBox())!;
    const tip = (await tooltip(chart).boundingBox())!;
    // Half a pixel for the browser's own rounding of the two boxes.
    expect(tip.x, "left").toBeGreaterThanOrEqual(box.x - 0.5);
    expect(tip.y, "top").toBeGreaterThanOrEqual(box.y - 0.5);
    expect(tip.x + tip.width, "right").toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(tip.y + tip.height, "bottom").toBeLessThanOrEqual(box.y + box.height + 0.5);
  }).toPass({ timeout: 2000 });
}

test.beforeEach(async ({ page }) => {
  // Bars grow in; with reduced motion they are at full size at once.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/e2e/tooltips");
  // The charts answer the pointer once the island has hydrated.
  await page.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
});

test.describe("the tooltip stays inside the chart", () => {
  test("for the tallest bar, which has no room above it", async ({ page }) => {
    const chart = figure(page, "Three bars");
    const bar = chart.getByRole("img", { name: /^Tallest/ });
    await point(page, chart, bar);
    await expectInside(chart);
    // Not under the bar, over its category label.
    const tip = (await tooltip(chart).boundingBox())!;
    const b = (await bar.boundingBox())!;
    expect(tip.y + tip.height).toBeLessThanOrEqual(b.y + b.height);

    // The same when it is shown by focus.
    await page.mouse.move(0, 0);
    await bar.focus();
    await expect(tooltip(chart)).toHaveAttribute("data-visible", "true");
    await expectInside(chart);
  });

  test("for every bar of a three-bar chart", async ({ page }) => {
    const chart = figure(page, "Three bars");
    for (const bar of await chart.locator(".raster-bar__bar").all()) {
      await point(page, chart, bar);
      await expectInside(chart);
    }
  });

  test("in a container 160px wide, narrower than the text", async ({ page }) => {
    const chart = figure(page, "Narrow");
    expect((await plot(chart).boundingBox())!.width).toBe(160);
    for (const mark of await chart.locator(".raster-line__point").all()) {
      await point(page, chart, mark);
      await expectInside(chart);
      // As wide as the chart, not wider: the text has wrapped.
      expect((await tooltip(chart).boundingBox())!.height).toBeGreaterThan(30);
    }
  });

  test("on a donut 120px across", async ({ page }) => {
    const chart = figure(page, "Small donut");
    const segments = await chart.locator(".raster-donut__segment").all();
    expect(segments).toHaveLength(3);
    for (const segment of segments) {
      await point(page, chart, segment);
      await expectInside(chart);
    }
  });

  test("with a long label, which wraps inside it", async ({ page }) => {
    const chart = figure(page, "Long label");
    await point(page, chart, chart.getByRole("img", { name: /^Applications/ }));
    await expectInside(chart);
    const tip = tooltip(chart);
    const { lines, spills } = await tip.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      return { lines: tops.size, spills: el.scrollWidth > el.clientWidth };
    });
    expect(lines).toBeGreaterThan(1);
    // The one long word is broken, not left to run out of the box.
    expect(spills).toBe(false);
  });
});

test.describe("the pointer can move from a bar onto its tooltip (WCAG 1.4.13, hoverable)", () => {
  for (const name of [
    "Stacked",
    "Stacked, crossing zero",
    "Stacked, close together",
    "Narrow stacked",
    "Stacked, horizontal",
    "Horizontal",
  ]) {
    test(`${name}: from each bar, the tooltip keeps that bar's text`, async ({ page }) => {
      const chart = figure(page, name);
      const bars = await chart.locator(".raster-bar__bar").all();
      expect(bars.length).toBeGreaterThan(3);
      // Every bar of a small chart; of a large one, a spread including both ends.
      const step = Math.ceil(bars.length / 12);
      for (const [i, bar] of bars.entries()) {
        if (i % step !== 0 && i !== bars.length - 1) continue;
        const from = await point(page, chart, bar);
        const label = (await bar.getAttribute("aria-label"))!;
        await expectInside(chart);
        const tip = (await tooltip(chart).boundingBox())!;
        const to = { x: tip.x + tip.width / 2, y: tip.y + tip.height / 2 };
        // In steps a few pixels apart, as a hand moves it: over whatever lies between.
        const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 3);
        await page.mouse.move(to.x, to.y, { steps });
        // Longer than the delay before a tooltip the pointer has left is hidden.
        await page.waitForTimeout(300);
        await expect(tooltip(chart), label).toHaveAttribute("data-visible", "true");
        await expect(tooltip(chart)).toHaveText(label);
      }
    });
  }

  test("a vertical stack's tooltip is beside the stack, not over it", async ({ page }) => {
    const chart = figure(page, "Stacked");
    for (const bar of await chart.locator(".raster-bar__bar").all()) {
      await point(page, chart, bar);
      const tip = (await tooltip(chart).boundingBox())!;
      const b = (await bar.boundingBox())!;
      const beside = tip.x >= b.x + b.width || tip.x + tip.width <= b.x;
      expect(beside, await bar.getAttribute("aria-label")).toBe(true);
      // Level with the bar it describes.
      expect(tip.y).toBeLessThan(b.y + b.height);
      expect(tip.y + tip.height).toBeGreaterThan(b.y);
    }
  });
});

test.describe("pixels", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "pixel check, Chromium only");
  test.use({ colorScheme: "light", deviceScaleFactor: 1 });

  test("a bar under the pointer looks different from the bar at rest", async ({ page }) => {
    const chart = figure(page, "Three bars");
    const bar = chart.getByRole("img", { name: /^Mid/ });
    await bar.scrollIntoViewIfNeeded();
    const b = (await bar.boundingBox())!;
    // The bar and 3px around it; the tooltip is above this, clear of it.
    const clip = { x: b.x - 3, y: b.y - 3, width: b.width + 6, height: b.height + 6 };
    await page.mouse.move(0, 0);
    const rest = await page.screenshot({ clip });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await expect(tooltip(chart)).toHaveAttribute("data-visible", "true");
    // The outline's transition (0.15s) is off under reduced motion, which this page is in.
    const hovered = await page.screenshot({ clip });
    const changed = await page.evaluate(
      async ([a, c]) => {
        const pixels = async (png: string) => {
          const bitmap = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${png}`)).blob(),
          );
          const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
          ctx.drawImage(bitmap, 0, 0);
          return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
        };
        const [p, q] = [await pixels(a), await pixels(c)];
        let count = 0;
        let most = 0;
        for (let i = 0; i < p.length; i += 4) {
          const d = Math.max(
            Math.abs(p[i] - q[i]),
            Math.abs(p[i + 1] - q[i + 1]),
            Math.abs(p[i + 2] - q[i + 2]),
          );
          if (d > 0) count++;
          most = Math.max(most, d);
        }
        return { count, most };
      },
      [rest.toString("base64"), hovered.toString("base64")],
    );
    console.log(`hover outline: ${JSON.stringify(changed)} of ${clip.width * clip.height} px`);
    // An outline all the way round: at least the bar's perimeter in pixels, and not a faint one.
    expect(changed.count).toBeGreaterThanOrEqual(2 * (b.width + b.height) - 4);
    expect(changed.most).toBeGreaterThan(64);
  });
});
