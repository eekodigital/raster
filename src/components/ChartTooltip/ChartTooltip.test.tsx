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

    describe("a click on it", () => {
      /** A button under the tooltip's middle, as a mark would be, and what the click reaches. */
      function over(props: Partial<React.ComponentProps<typeof ChartTooltip>>) {
        const onClick = vi.fn();
        const tip = measured(props);
        const mark = document.createElement("button");
        tip.parentElement!.append(mark);
        mark.addEventListener("click", onClick);
        // Under the pointer wherever the tooltip does not take it.
        document.elementFromPoint = vi.fn(() => (tip.style.pointerEvents === "none" ? mark : tip));
        return { tip, onClick };
      }

      it("reaches the mark beneath it when it lies over the mark", () => {
        // No room above or below: at the top of the chart, over the mark.
        const { tip, onClick } = over({ y: 10, yBelow: undefined });
        expect(tip.hasAttribute("data-gap")).toBe(false);
        fireEvent.click(tip, { clientX: 5, clientY: 7 });
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(onClick.mock.calls[0][0]).toMatchObject({ clientX: 5, clientY: 7 });
        // It takes the pointer again afterwards, for hover.
        expect(tip.style.pointerEvents).toBe("");
      });

      it("is its own when it sits clear of its mark", () => {
        const { tip, onClick } = over({});
        fireEvent.click(tip);
        expect(onClick).not.toHaveBeenCalled();
      });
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

  describe("Escape", () => {
    /** A chart with one mark and its tooltip, as a custom chart would write it. */
    function Probe({ pinned = false }: { pinned?: boolean }) {
      const tip = useChartTooltip();
      const mark = tip.handlers("Pass: 42");
      return (
        <figure className="raster-chart">
          <div data-chart-container>
            <svg width={20} height={20}>
              <circle
                {...mark}
                onBlur={pinned ? undefined : mark.onBlur}
                role="img"
                aria-label="mark"
                tabIndex={0}
                r={5}
              />
            </svg>
            <ChartTooltip id={tip.tooltipId} {...tip.tooltipProps} />
          </div>
        </figure>
      );
    }

    /** Presses `key` on the body, with a listener on the document, as a dialog library has. */
    function press(key: string) {
      const heard = vi.fn();
      document.addEventListener("keydown", heard);
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      act(() => {
        document.body.dispatchEvent(event);
      });
      document.removeEventListener("keydown", heard);
      return { heard: heard.mock.calls.length > 0, cancelled: event.defaultPrevented };
    }

    const tooltipVisible = () =>
      document.querySelector(".raster-tooltip")!.hasAttribute("data-visible");

    afterEach(() => vi.restoreAllMocks());

    it("dismisses a tooltip the focus is showing, wherever it is pressed, and does nothing else", () => {
      render(<Probe />);
      act(() => screen.getByRole("img", { name: "mark" }).focus());
      expect(tooltipVisible()).toBe(true);
      // Not heard by the page (a dialog's own listener), and cancelled (a native dialog's close).
      expect(press("Escape")).toEqual({ heard: false, cancelled: true });
      expect(tooltipVisible()).toBe(false);
    });

    it("dismisses a tooltip the pointer is showing, while the pointer is on the chart", () => {
      const matches = Element.prototype.matches;
      vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, q) {
        // happy-dom has no pointer: the chart is the one thing "hovered".
        return q === ":hover" ? this.classList.contains("raster-chart") : matches.call(this, q);
      });
      render(<Probe />);
      fireEvent.mouseEnter(screen.getByRole("img", { name: "mark" }));
      expect(tooltipVisible()).toBe(true);
      expect(press("Escape")).toEqual({ heard: false, cancelled: true });
      expect(tooltipVisible()).toBe(false);
    });

    it("is beaten by nothing on the document, not even a capturing listener added first", () => {
      const heard = vi.fn();
      document.addEventListener("keydown", heard, true);
      render(<Probe />);
      act(() => screen.getByRole("img", { name: "mark" }).focus());
      act(() => {
        fireEvent.keyDown(document.body, { key: "Escape" });
      });
      document.removeEventListener("keydown", heard, true);
      expect(heard).not.toHaveBeenCalled();
    });

    it("leaves the key to the page when the tooltip is only pinned: no focus, no pointer", () => {
      // A selected mark keeps its tooltip after blur and mouse-leave; Escape belongs to whatever
      // else is open (a menu, a dialog), so it is neither cancelled nor stopped.
      render(<Probe pinned />);
      act(() => screen.getByRole("img", { name: "mark" }).focus());
      act(() => screen.getByRole("img", { name: "mark" }).blur());
      expect(tooltipVisible()).toBe(true);
      expect(press("Escape")).toEqual({ heard: true, cancelled: false });
    });

    it("is left alone when no tooltip is showing", () => {
      render(<Probe />);
      act(() => screen.getByRole("img", { name: "mark" }).focus());
      act(() => screen.getByRole("img", { name: "mark" }).blur());
      expect(tooltipVisible()).toBe(false);
      expect(press("Escape")).toEqual({ heard: true, cancelled: false });
      // And before one has ever been shown.
      renderHook(() => useChartTooltip());
      expect(press("Escape")).toEqual({ heard: true, cancelled: false });
    });

    it("leaves other keys alone while a tooltip is showing", () => {
      render(<Probe />);
      act(() => screen.getByRole("img", { name: "mark" }).focus());
      expect(press("a")).toEqual({ heard: true, cancelled: false });
      expect(tooltipVisible()).toBe(true);
    });
  });

  describe("clean-up", () => {
    /** How many keydown listeners are on the window and the document, net of removals. */
    function countListeners() {
      const spies = [window, document].flatMap((target) => [
        [vi.spyOn(target, "addEventListener"), 1] as const,
        [vi.spyOn(target, "removeEventListener"), -1] as const,
      ]);
      return () =>
        spies.reduce(
          (count, [spy, sign]) =>
            count + sign * spy.mock.calls.filter(([type]) => type === "keydown").length,
          0,
        );
    }

    afterEach(() => vi.restoreAllMocks());

    it("listens for Escape only while it is showing", () => {
      const listeners = countListeners();
      const { result } = renderHook(() => useChartTooltip());
      expect(listeners()).toBe(0);
      act(() => result.current.show("x", rect(50, 60), rect(0, 0, 300, 200)));
      expect(listeners()).toBe(1);
      // Showing another mark's text does not add a second listener.
      act(() => result.current.show("y", rect(80, 60), rect(0, 0, 300, 200)));
      expect(listeners()).toBe(1);
      act(() => result.current.hide());
      expect(listeners()).toBe(0);
    });

    it("leaves nothing behind when unmounted while showing, with a hide pending", () => {
      vi.useFakeTimers();
      const listeners = countListeners();
      const hook = renderHook(() => useChartTooltip());
      act(() => hook.result.current.show("x", rect(50, 60), rect(0, 0, 300, 200)));
      // The pointer has left the mark: the tooltip is still up, with its hide on a timer.
      act(() => hook.result.current.handlers("x").onMouseLeave());
      expect(hook.result.current.tooltipProps.visible).toBe(true);
      expect(vi.getTimerCount()).toBe(1);
      expect(listeners()).toBe(1);

      hook.unmount();

      expect(listeners()).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      // Escape is no longer the tooltip's: the page hears it, uncancelled.
      const heard = vi.fn();
      document.addEventListener("keydown", heard);
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      document.removeEventListener("keydown", heard);
      expect(heard).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(false);
    });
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
