import { BarChart } from "@eekodigital/raster";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Stacked bars are separated by a 2px stroke in the surface colour. It must not paint over the
 * axis or zero line where the bars meet it: the baseline reads the same under a bar as between
 * the bars. Pixels, so Chromium only.
 */
test.describe("stacked bars keep the baseline", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "pixel check, Chromium only");
  test.use({ colorScheme: "light", deviceScaleFactor: 1 });

  const css = readFileSync(new URL("../../dist/styles.css", import.meta.url), "utf8");

  for (const [name, a, b] of [
    ["above zero", [30, 20, 40, 10], [10, 5, 15, 5]],
    ["crossing zero", [30, -20, 40, -10], [10, -5, 15, -5]],
  ] as const) {
    test(`the baseline reads the same under a bar as beside it (${name})`, async ({ page }) => {
      const html = renderToStaticMarkup(
        createElement(BarChart, {
          title: "Stacked",
          categories: ["a", "b", "c", "d"],
          series: [
            { name: "s", data: [...a] },
            { name: "t", data: [...b] },
          ],
          stacked: true,
          grid: "none",
        }),
      );
      await page.setContent(
        // Fills off: only the separator strokes, which are what could erase the baseline, are left.
        `<style>${css} body{margin:0} .raster-bar__bar{fill:transparent;animation:none}</style><div style="width:600px">${html}</div>`,
      );
      // The baseline: the zero line when the axis crosses zero, otherwise the axis.
      const line = page.locator("line.raster-chart__grid--zero, line.raster-chart__axis").first();
      const base = (await line.boundingBox())!;
      const bars = await page.locator("rect.raster-bar__bar").evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, width: r.width };
        }),
      );
      const y = Math.round(base.y + base.height / 2);
      const rows = [y - 3, y - 2, y - 1, y, y + 1, y + 2];
      const shot = await page.screenshot({
        clip: { x: 0, y: rows[0], width: 600, height: rows.length },
      });
      // Each of `xs`' columns of pixels, as "r,g,b" per row.
      const columns = (xs: number[]) =>
        page.evaluate(
          async ([png, at, count]) => {
            const bitmap = await createImageBitmap(
              await (await fetch(`data:image/png;base64,${png}`)).blob(),
            );
            const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
            ctx.drawImage(bitmap, 0, 0);
            return (at as number[]).map((x) =>
              Array.from({ length: count as number }, (_, row) =>
                Array.from(ctx.getImageData(Math.round(x), row, 1, 1).data.slice(0, 3)).join(","),
              ),
            );
          },
          [shot.toString("base64"), xs, rows.length] as const,
        );
      // The gap between the first two bars: only the baseline on the surface.
      const [gap] = await columns([bars[0].x + bars[0].width + 2]);
      const under = await columns(bars.map((b) => b.x + b.width / 2));
      expect(new Set(gap).size, "the baseline is visible beside the bars").toBeGreaterThan(1);
      for (const [i, column] of under.entries()) {
        expect(column, `under bar ${i}`).toEqual(gap);
      }
    });
  }
});
