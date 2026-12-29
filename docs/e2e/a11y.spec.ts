import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Accessibility checks for the docs: every guide and chart page, in light and dark mode. Axe runs after JS hydration so React-rendered demos
 * are included in the scan.
 */
const PAGES = [
  // Site shell and guides
  { label: "Homepage", path: "/" },
  { label: "Getting started", path: "/guides/getting-started" },
  { label: "Accessibility", path: "/guides/accessibility" },
  { label: "Theming charts", path: "/guides/theming" },
  { label: "Exporting charts", path: "/guides/exporting" },
  { label: "Wrapping other charts", path: "/guides/wrapping" },
  { label: "Migrating", path: "/guides/migrating" },

  // Charts
  { label: "BarChart", path: "/components/bar-chart" },
  { label: "ChartTooltip", path: "/components/chart-tooltip" },
  { label: "DonutChart", path: "/components/donut-chart" },
  { label: "Gauge", path: "/components/gauge" },
  { label: "GeoChart", path: "/components/geo-chart" },
  { label: "LineChart", path: "/components/line-chart" },
  { label: "LinearGauge", path: "/components/linear-gauge" },
  { label: "RadarChart", path: "/components/radar-chart" },
  { label: "ScatterChart", path: "/components/scatter-chart" },
  { label: "Sparkline", path: "/components/sparkline" },
];

/**
 * The rules axe could not decide on each page, reviewed by hand (#224). Axe cannot judge the contrast of
 * SVG fills or text, so `color-contrast` stays here, and `src/state-contrast.test.ts` computes it instead.
 * A new name means axe has stopped being able to check something: review it, then add it. Whether axe
 * reports `color-contrast` as undecided depends on the page and the platform's fonts (CI's Linux Chromium
 * decides it on some pages where macOS can't), so the check is that nothing outside this list appears.
 */
const REVIEWED_INCOMPLETE = ["color-contrast"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    // Starlight follows prefers-color-scheme when no theme is stored, and raster's charts follow it too.
    test.use({ colorScheme });

    for (const { label, path } of PAGES) {
      test(`${label} page is accessible`, async ({ page }) => {
        await page.goto(path);
        // Wait for React hydration so demos are fully rendered before axe scans
        await page.waitForLoadState("networkidle");
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);

        const results = await new AxeBuilder({ page })
          // Exclude the Astro dev toolbar if present
          .exclude("astro-dev-toolbar")
          .analyze();

        expect(results.violations).toEqual([]);
        const unreviewed = results.incomplete
          .map((r) => r.id)
          .filter((id) => !REVIEWED_INCOMPLETE.includes(id));
        expect(unreviewed).toEqual([]);
      });
    }
  });
}
