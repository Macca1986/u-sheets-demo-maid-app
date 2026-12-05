import { useState } from "react";
import { closeIntake, getState, scanDirty } from "../api/client.ts";
import { lineProgress } from "../domain/package.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function ReconcileScreen({ intakeId, onBack }: { intakeId: string; onBack: () => void }) {
  const intake = getState().intakes.find((entry) => entry.id === intakeId);
  const items = getState().items;
  const [damaged, setDamaged] = useState(false);
  const [response, report] = useReport();

  if (!intake) {
    return (
      <div className="screen">
        <div className="pad stack">
          <button type="button" className="text-button" onClick={onBack}>
            Back to today
          </button>
          <p className="banner">That return is not open.</p>
        </div>
      </div>
    );
  }

  const expected = intake.expectedItemIds.flatMap((id) => {
    const item = items.find((entry) => entry.id === id);
    return item ? [item] : [];
  });
  const scannedCategories = intake.scannedItemIds.flatMap((id) => {
    const item = items.find((entry) => entry.id === id);
    return item ? [item.category] : [];
  });
  const progress = lineProgress(scannedCategories);
  const missing = intake.expectedItemIds.filter((id) => !intake.scannedItemIds.includes(id));

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="eyebrow">{intake.id}</p>
        <h2>{intake.expectedSetId}</h2>
        <p className="quiet">
          {intake.scannedItemIds.length} of {intake.expectedItemIds.length} expected pieces scanned. A missing piece stays missing.
        </p>
        <Notice response={response} />
        <ul className="choice-list">
          {progress.map((line) => (
            <li key={line.category} className="log-row">
              <strong>{line.label}</strong>
              <span>
                {line.have} of {line.count}
              </span>
            </li>
          ))}
        </ul>
        {intake.status === "open" && (
          <>
            <label className="check">
              <input type="checkbox" checked={damaged} onChange={(event) => setDamaged(event.target.checked)} />
              Next piece is damaged
            </label>
            <ScanBox prompt="Scan one dirty piece from this bag." onCode={(raw) => report(scanDirty(intake.id, raw, damaged))} />
            <button type="button" className="primary" onClick={() => report(closeIntake(intake.id))}>
              Finish reconciliation
            </button>
          </>
        )}
        {missing.length > 0 && intake.status === "closed" && (
          <p className="banner">Still missing: {missing.join(", ")}. Those pieces were not marked returned.</p>
        )}
        <ul className="choice-list">
          {expected.map((item) => (
            <li key={item.id} className="log-row">
              <strong>{item.type}</strong>
              <span className="mono">{item.id}</span>
              <span>{intake.scannedItemIds.includes(item.id) ? "Scanned" : "Not scanned"}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
