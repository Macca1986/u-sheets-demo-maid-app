import { getState, voidReadySet } from "../api/client.ts";
import { SET_STATUS } from "../domain/labels.ts";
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
        <p className="lede">Ready sets sit in clean storage. They do not need a bag, and they are not tied to a customer yet.</p>
        <Notice response={response} />
        {ready.length === 0 && <p className="quiet">No ready set is in storage.</p>}
        {ready.map((set) => (
          <article key={set.id} className="log-row">
            <strong>
              {set.id} · {set.packageLabel}
            </strong>
            <span>{SET_STATUS[set.status]}</span>
            <span className="quiet">{set.memberIds.length} items · No bag · No customer</span>
            <button type="button" className="secondary" onClick={() => report(voidReadySet(set.id))}>
              Void set
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
