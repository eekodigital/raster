import { expect, test, type Page } from "@playwright/test";

/**
 * What an exported file holds, opened by itself: text that wrapped on the page (a gauge's title,
 * a legend) and a map's legend. Needs a browser: where text wraps is layout, which happy-dom
 * doesn't do. The fixture page is `/e2e/export`.
 */

/** Clicks the fixture's button and gives back the downloaded file. */
async function exported(page: Page, button: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: button, exact: true }).click();
  const chunks = await (await (await download).createReadStream()).toArray();
  return Buffer.concat(chunks);
}

/** Opens the SVG file by itself and measures what it draws. */
async function measure(page: Page, svg: string) {
  // As a file: no stylesheet of the page's reaches it.
  await page.goto(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`);
  return page.evaluate(() => {
    const root = document.documentElement as unknown as SVGSVGElement;
    const frame = root.getBoundingClientRect();
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left - frame.left,
        top: r.top - frame.top,
        right: r.right - frame.left,
        bottom: r.bottom - frame.top,
      };
    };
    // A text's box, from where its first letter starts and how far its letters run: Firefox
    // pads the box it reports for SVG text by 3px each side. Turned text keeps its reported box.
    const textBox = (el: Element) => {
      const text = el as SVGTextElement;
      const all = box(text);
      const m = text.getScreenCTM()!;
      if (!text.getNumberOfChars() || m.b !== 0) return all;
      const start = text.getStartPositionOfChar(0).matrixTransform(m).x - frame.left;
      return { ...all, left: start, right: start + text.getComputedTextLength() * m.a };
    };
    // What the export adds around the chart, which is the nested <svg> it marks.
    const outside = (selector: string) =>
      [...root.querySelectorAll(selector)].filter((el) => !el.closest("svg[data-raster-chart]"));
    return {
      width: frame.width,
      height: frame.height,
      texts: outside("text").map((el) => ({ text: el.textContent ?? "", ...textBox(el) })),
      // The chart's own text: tick labels and the like.
      inChart: [...root.querySelectorAll("svg[data-raster-chart] text")].map((el) => ({
        text: el.textContent ?? "",
        ...textBox(el),
      })),
      // Legend swatches (and a map's colour scale): nested SVGs that are not the chart.
      swatches: outside("svg svg").map((el) => {
        const shape = el.querySelector("line, circle, path, rect")!;
        const paint = getComputedStyle(shape);
        return { ...box(el), paint: `${paint.fill} ${paint.stroke}` };
      }),
    };
  });
}

type Measured = Awaited<ReturnType<typeof measure>>;

/** Every text and swatch lies inside the file's own width and height. */
function expectAllInside(m: Measured) {
  for (const item of [...m.texts, ...m.inChart, ...m.swatches]) {
    const what = "text" in item ? `"${item.text}"` : "a swatch";
    // Half a pixel for the browser's rounding of text boxes.
    expect(item.left, `${what} left`).toBeGreaterThanOrEqual(-0.5);
    // Up and down, Firefox reports an SVG text's box a pixel taller than its line at each end.
    expect(item.top, `${what} top`).toBeGreaterThanOrEqual(-1.5);
    expect(item.right, `${what} right`).toBeLessThanOrEqual(m.width + 0.5);
    expect(item.bottom, `${what} bottom`).toBeLessThanOrEqual(m.height + 1.5);
    expect(item.right - item.left, `${what} width`).toBeGreaterThan(0);
  }
}

const words = (m: Measured) =>
  m.texts
    .map((t) => t.text)
    .join(" ")
    .replace(/\s+/g, " ");

/** For each box, how many of the PNG's pixels in it are painted (not transparent). */
const inkIn = (
  page: Page,
  png: Buffer,
  boxes: { left: number; top: number; right: number; bottom: number }[],
  width: number,
) =>
  page.evaluate(
    async ([data, at, svgWidth]) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / svgWidth;
      return at.map((b) => {
        const { data: px } = ctx.getImageData(
          Math.floor(b.left * scale),
          Math.floor(b.top * scale),
          Math.max(1, Math.floor((b.right - b.left) * scale)),
          Math.max(1, Math.floor((b.bottom - b.top) * scale)),
        );
        let count = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 32) count++;
        return count;
      });
    },
    [png.toString("base64"), boxes, width] as const,
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/e2e/export");
  // The buttons work once the island has hydrated.
  await page.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
});

test("a gauge's title that wraps is exported line by line, inside the file", async ({ page }) => {
  const title = "Share of applications decided within the target time";
  // On the page the title is wider than the 100px gauge, so it wraps.
  const lines = await page.locator(".raster-gauge__label").evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines).toBeGreaterThanOrEqual(3);

  const m = await measure(page, (await exported(page, "gauge as SVG")).toString());
  expectAllInside(m);
  // The gauge's value, then its title.
  expect(m.texts[0].text).toBe("62");
  const titleLines = m.texts.slice(1);
  expect(titleLines).toHaveLength(lines);
  expect(titleLines.map((t) => t.text).join(" ")).toBe(title);
  // One under another, a line's height apart (the title is 10px text): none over the next.
  const middle = (t: { top: number; bottom: number }) => (t.top + t.bottom) / 2;
  for (const [i, line] of titleLines.entries()) {
    if (i > 0) expect(middle(line) - middle(titleLines[i - 1])).toBeGreaterThanOrEqual(10);
  }
});

test("a legend that wraps is exported with every entry inside the file", async ({ page }) => {
  const entries = await page.locator(".raster-legend__item").allTextContents();
  expect(entries).toHaveLength(5);
  const m = await measure(page, (await exported(page, "legend as SVG")).toString());
  expectAllInside(m);
  expect(m.swatches).toHaveLength(entries.length);
  for (const entry of entries) expect(words(m)).toContain(entry);
  expect(words(m)).toContain("Tickets closed by each team in the first three quarters of the year");
  // The legend took more than one row on the page: its entries are at more than one height.
  expect(new Set(m.swatches.map((s) => Math.round(s.top))).size).toBeGreaterThan(1);
});

test("a map is exported with its legend: label, lowest and highest value, colour scale", async ({
  page,
}) => {
  const m = await measure(page, (await exported(page, "map as SVG")).toString());
  expectAllInside(m);
  expect(m.texts.map((t) => t.text)).toEqual(
    expect.arrayContaining(["Renewable energy by country", "Renewable energy", "4%", "86%"]),
  );
  // The colour scale, between the two values, painted with a gradient.
  expect(m.swatches).toHaveLength(1);
  const [scale] = m.swatches;
  expect(scale.paint).toContain("url(");
  const at = (text: string) => m.texts.find((t) => t.text === text)!;
  expect(scale.left).toBeGreaterThanOrEqual(at("4%").right);
  expect(scale.right).toBeLessThanOrEqual(at("86%").left);
  expect(scale.right - scale.left).toBeGreaterThanOrEqual(40);
});

test("a PNG export has every line of a wrapped title in it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "pixel check, Chromium only");
  // Where the title's lines are in the file: from the SVG, which the PNG is drawn from.
  const title = "Tickets closed by each team in the first three quarters of the year";
  const m = await measure(page, (await exported(page, "legend as SVG")).toString());
  const lines = m.texts.filter((t) => title.includes(t.text));
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.map((l) => l.text).join(" ")).toBe(title);

  await page.goto("/e2e/export");
  await page.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
  const png = await exported(page, "legend as PNG");
  const inked = await inkIn(page, png, lines, m.width);
  for (const [i, count] of inked.entries()) expect(count, `line ${i + 1}`).toBeGreaterThan(50);
});

test("a gauge is exported as a PNG, with its value and its title", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "pixel check, Chromium only");
  // The value is HTML on the page. A canvas that has drawn HTML cannot be saved, so it is
  // exported as SVG text, which also keeps its font and size in a file opened by itself.
  const svg = (await exported(page, "gauge as SVG")).toString();
  expect(svg).not.toContain("foreignObject");
  const m = await measure(page, svg);
  const value = m.texts.find((t) => t.text === "62")!;
  // Inside the ring: the gauge is 100px across, with a ring 10px thick.
  expect(Math.hypot(value.left - 50, value.top - 50)).toBeLessThan(40);
  expect(Math.hypot(value.right - 50, value.bottom - 50)).toBeLessThan(40);

  await page.goto("/e2e/export");
  await page.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
  const png = await exported(page, "gauge as PNG");
  const inked = await inkIn(page, png, m.texts, m.width);
  expect(inked.length).toBeGreaterThanOrEqual(4);
  for (const [i, count] of inked.entries()) expect(count, m.texts[i].text).toBeGreaterThan(20);
});
