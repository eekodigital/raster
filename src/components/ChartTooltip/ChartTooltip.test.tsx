import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ChartTooltip, useChartTooltip } from "./ChartTooltip.js";

describe("ChartTooltip", () => {
  it('renders with role="tooltip" and content', () => {
    render(<ChartTooltip id="tip-1" visible={true} x={100} y={50} content="Hello" />);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.textContent).toBe("Hello");
  });

  it("sets data-visible when visible is true", () => {
    render(<ChartTooltip id="tip-1" visible={true} x={100} y={50} content="Visible" />);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.getAttribute("data-visible")).toBeDefined();
  });

  it("drops role=tooltip and sets aria-hidden when not visible", () => {
    const { container } = render(
      <ChartTooltip id="tip-1" visible={false} x={0} y={0} content="Hidden" />,
    );
    const el = container.querySelector("#tip-1") as HTMLElement;
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("data-visible")).toBeNull();
  });

  it("drops role=tooltip when visible but content is empty", () => {
    const { container } = render(<ChartTooltip id="tip-1" visible={true} x={0} y={0} content="" />);
    const el = container.querySelector("#tip-1") as HTMLElement;
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
  });

  it("positions with left and top styles", () => {
    render(<ChartTooltip id="tip-2" visible={true} x={120} y={80} content="Positioned" />);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.style.left).toBe("120px");
    expect(tooltip.style.top).toBe("80px");
  });

  it("stays aria-hidden when decorative", () => {
    const { container } = render(
      <ChartTooltip id="tip-3" visible x={0} y={0} content="Shown" decorative />,
    );
    const el = container.querySelector("#tip-3") as HTMLElement;
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.hasAttribute("data-visible")).toBe(true);
  });

  // Where it goes once it has a size is `placeTooltip`'s (place.test.ts), and what that looks like
  // in a browser is e2e/tooltip.spec.ts: happy-dom lays nothing out, so there is no size to place.
  it("is centred above its point until it has been measured", () => {
    render(<ChartTooltip id="t" visible x={150} y={10} yBelow={40} content="Visitors: 1,234" />);
    const style = screen.getByRole("tooltip").style;
    expect(style.left).toBe("150px");
    expect(style.top).toBe("10px");
    expect(style.transform).toBe("translate(-50%, -100%)");
  });

  describe("once measured", () => {
    afterEach(() => vi.restoreAllMocks());

    /** A tooltip 80 by 30 px in a container 300 by 200 px. */
    function measured(props: Partial<React.ComponentProps<typeof ChartTooltip>>) {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.id === "t" ? new DOMRect(0, 0, 80, 30) : new DOMRect(0, 0, 300, 200);
      });
      render(
        <div>
          <ChartTooltip id="t" visible x={150} y={100} yBelow={130} content="A" {...props} />
        </div>,
      );
      return screen.getByRole("tooltip");
    }

    it("is placed by its own size and its container's", () => {
      const tip = measured({ x: 290 });
      // 80 px wide, centred on 290, it would end at 330: it ends at 300.
      expect(tip.style.left).toBe("220px");
      expect(tip.style.top).toBe("70px");
      expect(tip.style.transform).toBe("");
      expect(tip.hasAttribute("data-gap")).toBe(false);
    });

    it("says which of its edges faces a mark it sits beside, for the bridge across the gap", () => {
      const tip = measured({ beside: { left: 92, right: 148, y: 100 }, bridge: true });
      expect(tip.style.left).toBe("148px");
      expect(tip.getAttribute("data-gap")).toBe("left");
    });
  });
});

describe("useChartTooltip", () => {
  const rect = (left: number, top: number, width = 10, height = 10) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

  function shown() {
    const hook = renderHook(() => useChartTooltip());
    act(() => hook.result.current.show("Pass, Jan: 5", rect(50, 60), rect(0, 0, 300, 200)));
    return hook;
  }

  afterEach(() => vi.useRealTimers());

  it("records where to put the tooltip above and below the mark", () => {
    const { result } = shown();
    expect(result.current.tooltipProps).toMatchObject({ x: 55, y: 46, yBelow: 84 });
  });

  it("records where to put the tooltip beside the mark, when asked", () => {
    const hook = renderHook(() => useChartTooltip());
    const at = [rect(50, 60, 10, 20), rect(0, 0, 300, 200)] as const;
    act(() => hook.result.current.show("x", ...at, "beside"));
    expect(hook.result.current.tooltipProps).toMatchObject({
      beside: { left: 42, right: 68, y: 70 },
      bridge: true,
    });
    act(() => hook.result.current.show("x", ...at, "bridged"));
    expect(hook.result.current.tooltipProps).toMatchObject({ beside: undefined, bridge: true });
    // A point's tooltip: above it, and the gap is not the tooltip's.
    act(() => hook.result.current.show("x", ...at));
    expect(hook.result.current.tooltipProps).toMatchObject({ beside: undefined, bridge: false });
  });

  it("is dismissed by Escape pressed anywhere, as when only hovering", () => {
    const { result } = shown();
    expect(result.current.tooltipProps.visible).toBe(true);
    act(() => {
      fireEvent.keyDown(document.body, { key: "Escape" });
    });
    expect(result.current.tooltipProps.visible).toBe(false);
  });

  it("ignores other keys", () => {
    const { result } = shown();
    act(() => {
      fireEvent.keyDown(document.body, { key: "a" });
    });
    expect(result.current.tooltipProps.visible).toBe(true);
  });

  it("stops listening for Escape once it is hidden", () => {
    const spy = vi.spyOn(document, "removeEventListener");
    const { result } = shown();
    act(() => result.current.hide());
    expect(spy).toHaveBeenCalledWith("keydown", expect.any(Function));
  });

  it("waits a moment after the pointer leaves the mark, so it can reach the tooltip", () => {
    vi.useFakeTimers();
    const { result } = shown();
    const handlers = result.current.handlers("x");
    act(() => handlers.onMouseLeave());
    expect(result.current.tooltipProps.visible).toBe(true);
    act(() => {
      result.current.tooltipProps.onMouseEnter();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.tooltipProps.visible).toBe(true);
  });

  it("hides when the pointer leaves for good, or leaves the tooltip", () => {
    vi.useFakeTimers();
    const { result } = shown();
    act(() => {
      result.current.handlers("x").onMouseLeave();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.tooltipProps.visible).toBe(false);

    act(() => result.current.show("again", rect(50, 60), rect(0, 0, 300, 200)));
    act(() => {
      result.current.tooltipProps.onMouseEnter();
      result.current.tooltipProps.onMouseLeave();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.tooltipProps.visible).toBe(false);
  });

  it("hides at once on blur", () => {
    const { result } = shown();
    act(() => result.current.handlers("x").onBlur());
    expect(result.current.tooltipProps.visible).toBe(false);
  });
});
