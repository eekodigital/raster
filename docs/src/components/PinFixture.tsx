import { useRef, useState } from "react";
import { BarChart } from "@eekodigital/raster";

/**
 * A fixture for the end-to-end tests, not an example: a chart whose marks can be selected, beside
 * a native dialog. Only `e2e/tooltip-pins.spec.ts` uses it.
 */
export function PinFixture() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [clicked, setClicked] = useState("none");
  const [closed, setClosed] = useState(0);
  return (
    <>
      <div style={{ width: 480 }}>
        <BarChart
          title="Selectable"
          data={[
            { label: "Low", value: 5 },
            { label: "Tallest", value: 100 },
            { label: "Mid", value: 20 },
          ]}
          onMarkClick={(mark) => setClicked(mark.datum.label)}
        />
      </div>
      <p>
        Clicked: <output data-testid="clicked">{clicked}</output>
      </p>
      <button type="button" onClick={() => dialog.current?.showModal()}>
        Open dialog
      </button>
      <dialog ref={dialog} onClose={() => setClosed((n) => n + 1)}>
        <p>A dialog elsewhere on the page.</p>
        <p>
          Closed <output data-testid="closed">{closed}</output> times
        </p>
      </dialog>
    </>
  );
}
