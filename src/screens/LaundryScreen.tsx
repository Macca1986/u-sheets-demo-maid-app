import { useState } from "react";
import { cleanBag, getState, markQuarantine, openBatch, scanClean } from "../api/client.ts";
import type { ActionResponse } from "../domain/types.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

type Mode = "release" | "quarantine" | "sanitise";

export function LaundryScreen({ onBack }: { onBack: () => void }) {
  const state = getState();
  const [mode, setMode] = useState<Mode>("release");
  const [response, report] = useReport();
  const waiting = state.items.filter((item) => item.status === "in_laundry").length;
  const batch = state.batches.find((entry) => entry.status === "open");

  function onCode(raw: string) {
    const action: Record<Mode, (value: string) => ActionResponse> = {
      release: scanClean,
      quarantine: markQuarantine,
      sanitise: cleanBag,
    };
    report(action[mode](raw));
  }

  const prompt =
    mode === "release"
      ? "Scan a piece that is in the open wash batch."
      : mode === "quarantine"
        ? "Scan a piece to quarantine it."
        : "Scan a bag that has been sanitised.";

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">A finished wash does not make a piece clean. Scan the piece itself. Customer names stay hidden.</p>
        <Notice response={response} />
        <p className="quiet">{waiting} pieces are in laundry. {batch ? batch.id : "No batch is open"}.</p>
        <button type="button" className="secondary" onClick={() => report(openBatch())}>
          Open wash batch
        </button>
        <div className="choice-list">
          <button type="button" className={mode === "release" ? "primary" : "secondary"} onClick={() => setMode("release")}>
            Release clean
          </button>
          <button type="button" className={mode === "quarantine" ? "primary" : "secondary"} onClick={() => setMode("quarantine")}>
            Quarantine
          </button>
          <button type="button" className={mode === "sanitise" ? "primary" : "secondary"} onClick={() => setMode("sanitise")}>
            Sanitise bag
          </button>
        </div>
        <ScanBox prompt={prompt} onCode={onCode} />
      </div>
    </div>
  );
}
