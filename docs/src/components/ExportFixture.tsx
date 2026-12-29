import { BarChart, Gauge } from "@eekodigital/raster";
import { exportPNG, exportSVG } from "@eekodigital/raster/export";
import { GeoChart } from "@eekodigital/raster/geo";
import { useRef } from "react";
// @ts-ignore — world-atlas JSON doesn't match Topology type exactly
import world from "world-atlas/countries-110m.json";

/**
 * A fixture for the end-to-end tests, not an example: charts whose title or legend wraps, and a
 * map, each with buttons that export it. Only `e2e/export.spec.ts` uses it.
 */
const TEAMS = [
  "Customer support, north region",
  "Customer support, south region",
  "Field engineering",
  "Research and development",
  "Finance and procurement",
];

function Exported({ name, children }: { name: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section>
      <div ref={ref}>{children}</div>
      <button type="button" onClick={() => exportSVG(ref.current, `${name}.svg`)}>
        {name} as SVG
      </button>
      <button type="button" onClick={() => void exportPNG(ref.current, `${name}.png`, 2)}>
        {name} as PNG
      </button>
    </section>
  );
}

export function ExportFixture() {
  return (
    <>
      <Exported name="gauge">
        <Gauge
          value={62}
          max={100}
          size={100}
          title="Share of applications decided within the target time"
        />
      </Exported>
      <div style={{ width: 300 }}>
        <Exported name="legend">
          <BarChart
            title="Tickets closed by each team in the first three quarters of the year"
            categories={["Q1", "Q2", "Q3"]}
            series={TEAMS.map((name, s) => ({ name, data: [12 + s, 18 - s, 9 + 2 * s] }))}
          />
        </Exported>
      </div>
      <div style={{ width: 420 }}>
        <Exported name="map">
          <GeoChart
            topology={world as any}
            data={[
              { id: "352", value: 86, label: "Iceland" },
              { id: "076", value: 47, label: "Brazil" },
              { id: "643", value: 4, label: "Russia" },
            ]}
            colorScale={["#fde68a", "#f59e0b", "#7c2d12"]}
            legendLabel="Renewable energy"
            formatValue={(v) => `${v}%`}
            title="Renewable energy by country"
          />
        </Exported>
      </div>
    </>
  );
}
