import { getState, voidReadySet } from "../api/client.ts";
import { SET_STATUS } from "../domain/labels.ts";
import { SetQr } from "../features/scan/SetQr.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function ReadyScreen({ onBack }: { onBack: () => void }) {
  const ready = getState().sets.filter((set) => set.status === "ready_unallocated");
  const [response, report] = useReport();
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <div className="size-counts">
          <p className="size-count">
            <strong>{ready.filter((set) => set.packageLabel === "King").length}</strong>
            <span>King</span>
          </p>
          <p className="size-count">
            <strong>{ready.filter((set) => set.packageLabel === "Queen").length}</strong>
            <span>Queen</span>
          </p>
        </div>
        <p className="lede">These briefcases are finished and not in a bag yet. Print the set QR and stick it on the wrap.</p>
        <Notice response={response} />
        {ready.length === 0 && <p className="quiet">No ready set is in storage.</p>}
        {ready.map((set) => (
          <article key={set.id} className="log-row">
            <strong>
              {set.id} · {set.packageLabel}
            </strong>
            <span>{SET_STATUS[set.status]}</span>
            <span className="quiet">{set.memberIds.length} items · No bag · No customer</span>
            <SetQr setId={set.id} />
            <a className="secondary" href={`#label/${set.id}`}>
              Open printable label
            </a>
            <button type="button" className="secondary" onClick={() => report(voidReadySet(set.id))}>
              Void set
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
