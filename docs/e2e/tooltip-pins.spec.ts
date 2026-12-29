import { expect, test } from "@playwright/test";

/**
 * A tooltip kept up by a selection is not the page's Escape. Real browsers: the fixture is `/e2e/tooltip-pins`.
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
