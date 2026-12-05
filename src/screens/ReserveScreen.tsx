import { getState, releaseHold, reserve } from "../api/client.ts";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function ReserveScreen({ onBack }: { onBack: () => void }) {
  const state = getState();
  const [response, report] = useReport();
  const ready = state.sets.filter((set) => set.status === "ready_unallocated");
  const open = state.visits.filter((visit) => visit.deliveryRequired && !visit.outboundSetId && visit.status === "assigned");
  const held = state.visits.filter((visit) => visit.outboundSetId && !visit.bagId && visit.deliveryRequired);

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">Reserve a ready set for a visit first. The bag is packed after that.</p>
        <Notice response={response} />
        {open.length === 0 && <p className="quiet">No visit is waiting for a set.</p>}
        {open.map((visit) => (
          <article key={visit.id} className="log-row">
            <strong>
              {visit.customerLabel} · {visit.packageLabel}
            </strong>
            <span className="mono">{visit.id}</span>
            <span className="quiet">{visit.windowLabel}</span>
            {ready.length === 0 && <span className="quiet">No ready set is free.</span>}
            {ready.map((set) => (
              <button key={set.id} type="button" className="primary" onClick={() => report(reserve(visit.id, set.id))}>
                Reserve {set.id}
              </button>
            ))}
          </article>
        ))}
        {held.map((visit) => (
          <article key={`held-${visit.id}`} className="log-row">
            <strong>{visit.outboundSetId} is reserved</strong>
            <span className="quiet">
              {visit.id} · no bag yet
            </span>
            <button type="button" className="secondary" onClick={() => report(releaseHold(visit.id))}>
              Release reservation
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
