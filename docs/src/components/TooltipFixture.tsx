import { BarChart, DonutChart, LineChart } from "@eekodigital/raster";

/**
 * A fixture for the end-to-end tests, not an example: charts whose tooltips have little room.
 * Only `e2e/tooltip.spec.ts` uses it.
 */
const QUARTERS = ["Q1", "Q2", "Q3"];
const REGIONS = [
  { name: "North", data: [30, 45, 25] },
  { name: "South", data: [20, 15, 35] },
  { name: "East", data: [25, 30, 20] },
];
const DAYS = Array.from({ length: 20 }, (_, i) => `D${i + 1}`);

export function TooltipFixture() {
  return (
    <>
      <div style={{ width: 480 }}>
        <BarChart
          title="Three bars"
          data={[
            { label: "Low", value: 5 },
            { label: "Tallest", value: 100 },
            { label: "Mid", value: 20 },
          ]}
        />
        <BarChart
          title="Long label"
          data={[
            {
              label:
                "Applications received through the regional offices and the national helpline, including Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch",
              value: 40,
            },
            { label: "Other", value: 100 },
          ]}
        />
        <BarChart title="Stacked" categories={QUARTERS} series={REGIONS} stacked />
        <BarChart
          title="Stacked, crossing zero"
          categories={QUARTERS}
          series={[
            { name: "North", data: [30, -45, 25] },
            { name: "South", data: [-20, 15, 35] },
            { name: "East", data: [25, -30, -20] },
          ]}
          stacked
        />
        <BarChart
          title="Stacked, close together"
          categories={DAYS}
          series={REGIONS.map((r, s) => ({
            name: r.name,
            data: DAYS.map((_, i) => 20 + ((i * 7 + s * 11) % 30)),
          }))}
          stacked
        />
        <BarChart
          title="Horizontal"
          data={[
            { label: "Mon", value: 30 },
            { label: "Tue", value: 45 },
            { label: "Wed", value: 25 },
            { label: "Thu", value: 40 },
          ]}
          direction="horizontal"
        />
        <BarChart
          title="Stacked, horizontal"
          categories={QUARTERS}
          series={REGIONS}
          stacked
          direction="horizontal"
        />
      </div>
      <div style={{ width: 160 }}>
        <LineChart
          title="Narrow"
          categories={["January", "February", "March"]}
          series={[
            { name: "Visitors from search", data: [1200, 4800, 3100] },
            { name: "Visitors from links", data: [900, 1400, 2600] },
          ]}
        />
        <BarChart title="Narrow stacked" categories={QUARTERS} series={REGIONS} stacked />
      </div>
      <DonutChart
        title="Small donut"
        size={120}
        data={[
          { label: "Housing", value: 40, color: "#1d4ed8" },
          { label: "Transport", value: 35, color: "#b45309" },
          { label: "Everything else", value: 25, color: "#15803d" },
        ]}
      />
    </>
  );
}
