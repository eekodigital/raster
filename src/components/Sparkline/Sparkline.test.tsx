import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { Sparkline } from "./Sparkline.js";
import { serverRender, sound, summaryText } from "../../test-utils/invariants.js";
import { eachMissing } from "../../test-utils/known.js";

const DATA = [5, 3, 1200, 9, 7];

describe("Sparkline", () => {
  it("hides the drawing and gives a text summary instead", () => {
    const { container } = render(<Sparkline data={DATA} title="Weekly views" />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText(/^Weekly views:/).textContent).toBe(
      "Weekly views: Sparkline, 5 points. Values from 3 to 1,200. First 5, last 7.",
    );
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("formats values and localises the summary", () => {
    render(
      <Sparkline
        data={DATA}
        title="Views"
        formatValue={(v) => `${v}!`}
        labels={{ summary: (p) => `${p.points} Werte, zuletzt ${p.last}` }}
      />,
    );
    expect(screen.getByText(/^Views:/).textContent).toBe("Views: 5 Werte, zuletzt 7!");
  });

  it("fills its container's width unless given one", () => {
    const { container, rerender } = render(<Sparkline data={DATA} title="V" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.width).toBe("100%");
    expect(root.style.height).toBe("24px");
    expect(container.querySelector("svg")?.getAttribute("preserveAspectRatio")).toBe("none");
    rerender(<Sparkline data={DATA} title="V" width={80} height={20} />);
    expect(root.style.width).toBe("80px");
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 80 20");
  });

  it("renders an area when fill is set", () => {
    const { container } = render(<Sparkline data={DATA} title="V" fill color="red" />);
    expect(container.querySelector(".raster-sparkline__area")?.getAttribute("fill")).toBe("red");
    expect(container.querySelector("polyline")?.getAttribute("stroke")).toBe("red");
  });

  it("draws a single value as a point, with no line", () => {
    const { container } = render(<Sparkline data={[1]} title="V" />);
    expect(container.querySelector("polyline")).toBeNull();
    expect(container.querySelectorAll("line.raster-sparkline__line")).toHaveLength(1);
    expect(screen.getByText(/^V:/).textContent).toBe(
      "V: Sparkline, 1 point. Values from 1 to 1. First 1, last 1.",
    );
  });

  it("has no axe violations", async () => {
    const { container } = render(<Sparkline data={DATA} title="V" className="x" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Sparkline missing values (#186)", () => {
  const draw = (m: number) => serverRender(<Sparkline title="T" data={[1, m, 3, 4]} fill />);

  eachMissing("is sound", undefined, (m) => {
    expect(sound(draw(m))).toEqual([]);
  });

  eachMissing("counts and ranges only the present values", undefined, (m) => {
    const summary = summaryText(draw(m));
    expect(summary).toContain("3 points");
    expect(summary).toContain("Values from 1 to 4.");
    expect(summary).toContain("First 1, last 4.");
    expect(summary).toContain("No data for 1 point.");
  });

  eachMissing("breaks the line at it, and draws a point left on its own", undefined, (m) => {
    const root = draw(m);
    // 1 | 3 4: a dot, then a line.
    expect(root.querySelectorAll("polyline")).toHaveLength(1);
    expect(root.querySelectorAll("line.raster-sparkline__line")).toHaveLength(1);
    expect(
      root.querySelector(".raster-sparkline__area")?.getAttribute("d")?.match(/Z/g),
    ).toHaveLength(1);
  });

  it("means the first and last present values by first and last", () => {
    const root = serverRender(<Sparkline title="T" data={[null, 2, 5, NaN]} />);
    expect(summaryText(root)).toContain("First 2, last 5.");
  });

  it("says No data, and draws nothing, when no value is present", () => {
    for (const data of [[], [null, NaN, undefined] as (number | null)[]]) {
      const root = serverRender(<Sparkline title="T" data={data} fill />);
      expect(summaryText(root)).toBe("T: Sparkline. No data.");
      expect(root.querySelector("polyline, line, .raster-sparkline__area")).toBeNull();
      expect(sound(root)).toEqual([]);
    }
  });
});

describe("Sparkline with no values, or one", () => {
  const dot = (root: Element) => root.querySelector("line.raster-sparkline__line")!;
  const at = (el: Element, name: string) => Number(el.getAttribute(name));

  it("is still there with no values: its box at the size given, and its summary", () => {
    for (const data of [[], [null]]) {
      const root = serverRender(<Sparkline title="Views" data={data} width={80} height={20} />);
      const box = root.querySelector<HTMLElement>(".raster-sparkline")!;
      expect(box.style.width).toBe("80px");
      expect(box.style.height).toBe("20px");
      expect(box.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 80 20");
      expect(summaryText(root)).toBe("Views: Sparkline. No data.");
    }
  });

  it("draws one value as a round dot in the middle of the box, whatever the value", () => {
    for (const value of [7, 0, -3, 1e12, 0.001]) {
      const root = serverRender(<Sparkline title="V" data={[value]} width={80} height={20} />);
      expect(sound(root), `${value}`).toEqual([]);
      const el = dot(root);
      // A line of no length: its round caps (the stylesheet's) make it a dot.
      expect([at(el, "x1"), at(el, "y1")]).toEqual([at(el, "x2"), at(el, "y2")]);
      expect(at(el, "x1")).toBe(40);
      expect(at(el, "y1")).toBeGreaterThanOrEqual(2);
      expect(at(el, "y1")).toBeLessThanOrEqual(18);
      // Thicker than the line, so that it can be seen.
      expect(el.getAttribute("style")).toContain("stroke-width:4");
      expect(root.querySelector("polyline, .raster-sparkline__area")).toBeNull();
    }
  });

  it("draws a lone value among missing ones where it falls along the line", () => {
    const root = serverRender(
      <Sparkline title="V" data={[null, null, 7, null]} width={100} fill />,
    );
    // The third of four places, within the 2px padding: 2 + 2/3 of 96.
    expect(at(dot(root), "x1")).toBe(66);
    expect(root.querySelectorAll("line.raster-sparkline__line")).toHaveLength(1);
    // One point has no area under it.
    expect(root.querySelector(".raster-sparkline__area")).toBeNull();
    expect(summaryText(root)).toBe(
      "V: Sparkline, 1 point. No data for 3 points. Values from 7 to 7. First 7, last 7.",
    );
  });
});
