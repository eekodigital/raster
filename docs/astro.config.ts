import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://raster.eeko.digital",
  integrations: [
    starlight({
      title: "Raster",
      customCss: [
        // The one stylesheet raster ships.
        "@eekodigital/raster/styles.css",
        // Docs-owned mapping of Starlight tokens onto the --raster-* contract.
        "./src/styles/chart-theme.css",
        "./src/styles/custom.css",
      ],
      components: {
        ThemeProvider: "./src/components/ThemeProvider.astro",
        ThemeSelect: "./src/components/ThemeSelect.astro",
      },
      sidebar: [
        {
          label: "Guides",
          items: [
            { label: "Getting started", slug: "guides/getting-started" },
            { label: "Accessibility", slug: "guides/accessibility" },
            { label: "Theming charts", slug: "guides/theming" },
            { label: "Exporting charts", slug: "guides/exporting" },
            { label: "Wrapping other charts", slug: "guides/wrapping" },
            { label: "Migrating", slug: "guides/migrating" },
          ],
        },
        {
          label: "Charts",
          items: [
            { label: "BarChart", slug: "components/bar-chart" },
            { label: "DonutChart", slug: "components/donut-chart" },
            { label: "Gauge", slug: "components/gauge" },
            { label: "GeoChart", slug: "components/geo-chart" },
            { label: "LineChart", slug: "components/line-chart" },
            { label: "LinearGauge", slug: "components/linear-gauge" },
            { label: "RadarChart", slug: "components/radar-chart" },
            { label: "ScatterChart", slug: "components/scatter-chart" },
            { label: "Sparkline", slug: "components/sparkline" },
            { label: "ChartTooltip", slug: "components/chart-tooltip" },
          ],
        },
      ],
    }),
    react(),
    // Starlight adds its own sitemap unless one is registered; this one leaves out the end-to-end
    // fixture pages (src/pages/e2e), which are not docs.
    sitemap({ filter: (page) => !new URL(page).pathname.startsWith("/e2e/") }),
  ],
});
