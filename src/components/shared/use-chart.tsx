import { useRef } from "react";
import { numberFormatter, plainNumberFormatter, tickFormatter } from "../../utils/number-format.js";
import { resolveLabels, summarize } from "../../utils/labels.js";
import type { ChartLabelOverrides, NumberFormat, SummaryParts } from "../../utils/labels.js";
import type { useRovingFocus } from "../../utils/use-roving-focus.js";
import { useChartTooltip } from "../ChartTooltip/ChartTooltip.js";
import type { TooltipReach } from "../ChartTooltip/ChartTooltip.js";

type Tooltip = ReturnType<typeof useChartTooltip>;

/**
 * What a chart's `onMarkClick` receives: the mark's `index` (the same value
 * `onSelect` gives for it), its `value`, and its data, where it has some.
 */
export type MarkClick<Index, Datum = undefined, Value = number> = {
  index: Index;
  value: Value;
  datum: Datum;
};

/** Wiring every framed chart shares: labels, number format, tooltip. */
export function useChart(
  labelOverrides: ChartLabelOverrides | undefined,
  formatValue: NumberFormat | undefined,
) {
  const plotRef = useRef<HTMLDivElement>(null);
  const labels = resolveLabels(labelOverrides);
  const n = numberFormatter(labels.locale);
  const tooltip = useChartTooltip();
  /** The chart's summary, in `labels`' words. */
  const describe = (parts: SummaryParts) => summarize(parts, labels, n);
  return {
    plotRef,
    labels,
    n,
    /** Displayed and named values: U+2212 for a negative. */
    format: formatValue ?? n,
    /** The data table's values, with the hyphen-minus, so a paste into a spreadsheet gives numbers. */
    tableFormat: formatValue ?? plainNumberFormatter(labels.locale),
    /** A fitted axis's tick labels: as many decimals as the ticks' step needs. */
    tickFormat: (ticks: number[]) => formatValue ?? tickFormatter(labels.locale, ticks),
    tooltip,
    describe,
  };
}

type MarkOptions = {
  label: string;
  row: number;
  item: number;
  roving: ReturnType<typeof useRovingFocus>;
  tooltip: Tooltip;
  /** Marks are `button`s with `aria-pressed` when set; static `img`s otherwise. */
  onActivate?: (row: number, item: number) => void;
  selected?: boolean;
  dimmed?: boolean;
  /** How the pointer reaches the tooltip past other marks: for bars. */
  tipReach?: TooltipReach;
};

/** Role, name, state, focus and tooltip props for one chart mark. */
export function markProps({
  label,
  row,
  item,
  roving,
  tooltip,
  onActivate,
  selected = false,
  dimmed = false,
  tipReach,
}: MarkOptions) {
  const tip = tooltip.handlers(label, tipReach);
  const keepTip = () => {
    if (!selected) tooltip.hide();
  };
  return {
    ...roving.itemProps(row, item, tip.onFocus),
    role: onActivate ? "button" : "img",
    "aria-label": label,
    "aria-pressed": onActivate ? selected : undefined,
    "data-selected": selected ? "" : undefined,
    "data-dimmed": dimmed ? "" : undefined,
    onClick: onActivate ? () => onActivate(row, item) : undefined,
    onBlur: keepTip,
    onMouseEnter: tip.onMouseEnter,
    // After a moment, so the pointer can get onto the tooltip.
    onMouseLeave: () => {
      if (!selected) tip.onMouseLeave();
    },
  };
}
