import { LineChart, RadarChart } from "@eekodigital/raster";
import type { LinePointIndex, RadarPointIndex } from "@eekodigital/raster";
import { useState } from "react";

/**
 * A fixture for the end-to-end tests, not an example: two series where the later one has a value
 * the chart cannot draw (a gap in the line, a negative on the radar), so its guide runs over the
 * earlier series' points. Only `e2e/missing-guides.spec.ts` uses it.
 */
const names = ["Jan", "Feb", "Mar", "Apr"];
const A = [10, 20, 30, 40];

export function MissingGuidesFixture() {
  const [line, setLine] = useState<LinePointIndex | null>(null);
  const [radar, setRadar] = useState<RadarPointIndex | null>(null);
  return (
    <div style={{ width: 480 }}>
      <LineChart
        title="Line with a gap"
        categories={names}
        series={[
          { name: "A", data: A },
          { name: "B", data: [15, null, 25, 35] },
        ]}
        selectedIndex={line}
        onSelect={setLine}
      />
      <p data-testid="line-selected">{line ? `${line.series}:${line.point}` : "none"}</p>
      <RadarChart
        title="Radar with a value that cannot be drawn"
        axes={names}
        series={[
          { name: "A", data: A },
          { name: "B", data: [15, -5, 25, 35] },
        ]}
        selectedIndex={radar}
        onSelect={setRadar}
      />
      <p data-testid="radar-selected">{radar ? `${radar.series}:${radar.point}` : "none"}</p>
    </div>
  );
}
