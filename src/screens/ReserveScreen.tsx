import { getState, releaseHold, reserve } from "../api/client.ts";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function ReserveScreen({ onBack }: { onBack: () => void }) {
  const state = getState();
  const [response, report] = useReport();
  const ready = state.sets.filter((set) => set.status === "ready_unallocated" || (set.status === "packed_in_bag" && !set.visitId));
  const open = state.visits.filter((visit) => visit.deliveryRequired && !visit.outboundSetId && visit.status === "assigned");
  const held = state.visits.filter((visit) => visit.outboundSetId && !visit.bagId && visit.deliveryRequired);

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">Give a ready set, or a set already in a bag, to a customer. A packed bag can then be loaded by the driver.</p>
        <Notice response={response} />
        {ready.length === 0 && <p className="quiet">No ready set is free to allocate.</p>}
        {ready.map((set) => {
          const matches = open.filter((visit) => visit.packageLabel.startsWith(set.packageLabel));
          return (
            <article key={set.id} className="log-row">
              <strong>
                {set.id} · {set.packageLabel}
              </strong>
              <span className="quiet">
                {set.memberIds.length} items · {set.status === "packed_in_bag" ? "already in a bag" : "no bag yet"}
              </span>
              <a className="text-button" href={`#label/${set.id}`}>
                Print the set QR
              </a>
              {matches.length === 0 && <span className="quiet">No customer is waiting for this package.</span>}
              {matches.map((visit) => (
                <button key={visit.id} type="button" className="primary" onClick={() => report(reserve(visit.id, set.id))}>
                  Allocate to {visit.customerLabel} · {visit.windowLabel}
                </button>
              ))}
            </article>
          );
        })}
        {held.map((visit) => (
          <article key={`held-${visit.id}`} className="log-row">
            <strong>
              {visit.outboundSetId} is allocated to {visit.customerLabel}
            </strong>
            <span className="quiet">{visit.id} · no bag yet</span>
            <button type="button" className="secondary" onClick={() => report(releaseHold(visit.id))}>
              Release reservation
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
