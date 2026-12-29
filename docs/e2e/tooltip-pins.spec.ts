import { expect, test } from "@playwright/test";

/**
 * A tooltip kept up by a selection is not the page's Escape, and a tooltip over its mark does not
 * swallow the click meant for the mark. Real browsers: the fixture is `/e2e/tooltip-pins`.
 */

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/e2e/tooltip-pins");
  await page.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
});

const chart = (page: import("@playwright/test").Page) =>
  page.getByRole("figure", { name: "Selectable", exact: true });

test("a dialog elsewhere closes on the first Escape while a selected mark's tooltip is up", async ({
  page,
}) => {
  const bar = chart(page).getByRole("button", { name: /^Low/ });
  await bar.click();
  await expect(bar).toHaveAttribute("aria-pressed", "true");
  const tip = chart(page).locator(".raster-tooltip");
  await expect(tip).toHaveAttribute("data-visible", "true");

  // Away from the chart, focus and pointer both: only the selection keeps the tooltip up.
  await page.getByRole("button", { name: "Open dialog" }).click();
  await page.mouse.move(0, 0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(tip).toHaveAttribute("data-visible", "true");

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByTestId("closed")).toHaveText("1");
});

test("a click on the part of the tallest bar the tooltip covers reaches the bar", async ({
  page,
}) => {
  const bar = chart(page).getByRole("button", { name: /^Tallest/ });
  await bar.scrollIntoViewIfNeeded();
  const b = (await bar.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const tip = chart(page).locator(".raster-tooltip");
  await expect(tip).toHaveAttribute("data-visible", "true");
  // No room above the tallest bar: the tooltip lies over it, so the click lands on the tooltip.
  const t = (await tip.boundingBox())!;
  const at = { x: t.x + t.width / 2, y: t.y + t.height / 2 };
  expect(at.x).toBeGreaterThan(b.x);
  expect(at.x).toBeLessThan(b.x + b.width);
  expect(at.y).toBeGreaterThan(b.y);
  expect(at.y).toBeLessThan(b.y + b.height);
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, at)).toBe(
    "raster-tooltip",
  );

  await page.mouse.click(at.x, at.y);

  await expect(page.getByTestId("clicked")).toHaveText("Tallest");
  await expect(bar).toHaveAttribute("aria-pressed", "true");
  // The tooltip is still there to read.
  await expect(tip).toHaveAttribute("data-visible", "true");
});
