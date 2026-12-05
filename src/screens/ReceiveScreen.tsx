import { getState, restockSet, takeBagBack } from "../api/client.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function CountPieces({ onBack, onReconcile }: { onBack: () => void; onReconcile: (intakeId: string) => void }) {
  const open = getState().intakes.filter((intake) => intake.status === "open");
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">Scan each piece from one returned bag. Tick damaged before you scan a piece that cannot go back into a set.</p>
        {open.length === 0 && <p className="quiet">No return is open. Receive the bag first.</p>}
        {open.map((intake) => (
          <button key={intake.id} type="button" className="primary" onClick={() => onReconcile(intake.id)}>
            {intake.expectedSetId} · {intake.scannedItemIds.length} of {intake.expectedItemIds.length}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReceiveScreen({ onBack, onReconcile }: { onBack: () => void; onReconcile: (intakeId: string) => void }) {
  const state = getState();
  const [response, report] = useReport();
  const open = state.intakes.filter((intake) => intake.status === "open");
  const uninstalled = state.sets.filter(
    (set) => set.status === "exception" && set.memberIds.some((id) => state.items.find((item) => item.id === id)?.status === "in_transit_clean"),
  );

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">Scan the bag that came back. The pieces inside are not counted until each one is scanned.</p>
        <Notice response={response} />
        <ScanBox prompt="Scan a returned bag." onCode={(raw) => report(takeBagBack(raw))} />
        {open.map((intake) => (
          <button key={intake.id} type="button" className="primary" onClick={() => onReconcile(intake.id)}>
            Reconcile {intake.expectedSetId}
          </button>
        ))}
        {uninstalled.length > 0 && (
          <ScanBox prompt="Scan an uninstalled set that came back clean." onCode={(raw) => report(restockSet(raw))} />
        )}
      </div>
    </div>
  );
}
