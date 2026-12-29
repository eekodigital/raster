import { expect, test } from "@playwright/test";

/**
 * A missing (or undrawable) value has a guide along its category or axis, which sits in a later
 * series' group. It must not take the pointer from an earlier series' point under it.
 * Needs a browser: hit-testing is CSS (`pointer-events`), which happy-dom doesn't do.
 */
test.describe("missing value guides leave the pointer to the marks below", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/e2e/missing-guides");
    // The charts are interactive once the island has hydrated.
    await page.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
  });

  for (const [chart, selected, label, point] of [
    ["Line with a gap", "line-selected", "A, Feb: 20, 2 of 4", "0:1"],
    ["Radar with a value that cannot be drawn", "radar-selected", "A, Feb: 20, 2 of 4", "0:1"],
  ] as const) {
    test(`${chart}: the earlier series' point is hit, shows its tooltip and is selected`, async ({
      page,
    }) => {
      const figure = page.getByRole("figure", { name: chart });
      const mark = figure.getByRole("button", { name: label });
      // The guide is there, drawn after the point.
      await expect(figure.locator(".raster-missing")).toHaveCount(1);
      const box = (await mark.boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const hit = await page.evaluate(
        ([px, py]) => document.elementFromPoint(px, py)?.getAttribute("aria-label"),
        [x, y],
      );
      expect(hit).toBe(label);

      await page.mouse.move(x, y);
      const tip = figure.locator(".raster-tooltip");
      await expect(tip).toHaveAttribute("data-visible", "true");
      await expect(tip).toHaveText(label);

      await page.mouse.click(x, y);
      await expect(page.getByTestId(selected)).toHaveText(point);
    });

    test(`${chart}: the guide is still a keyboard stop, named`, async ({ page }) => {
      const figure = page.getByRole("figure", { name: chart });
      const guide = figure.locator(".raster-missing");
      await expect(guide).toHaveAttribute(
        "aria-label",
        /^B, Feb: (No data|-5|\u22125, cannot be drawn), 2 of 4$/,
      );
      await figure.getByRole("button", { name: label }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(guide).toBeFocused();
    });
  }
});
