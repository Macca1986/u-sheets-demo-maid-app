import { useEffect, useSyncExternalStore } from "react";
import { currentUser, getState, reserve, subscribe } from "../api/client.ts";
import { canSeeCustomer } from "../domain/access.ts";
import { SetQr } from "../features/scan/SetQr.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function SetLabel({ setId }: { setId: string }) {
  const state = useSyncExternalStore(subscribe, getState);
  const user = currentUser();
  const set = state.sets.find((entry) => entry.id === setId);
  const [response, report] = useReport();
  const seeCustomer = user ? canSeeCustomer(user) : false;
  const waiting = state.visits.filter(
    (visit) =>
      visit.deliveryRequired &&
      !visit.outboundSetId &&
      visit.status === "assigned" &&
      (!set || visit.packageLabel.startsWith(set.packageLabel)),
  );
  const held = set?.visitId ? state.visits.find((visit) => visit.id === set.visitId) : undefined;

  useEffect(() => {
    const previous = document.title;
    document.title = `${setId} label`;
    return () => {
      document.title = previous;
    };
  }, [setId]);

  return (
    <div className="set-label">
      <header className="practice-head no-print">
        <p className="brand">Uber Sheets</p>
        <a className="text-button" href="#staff">
          Back to the app
        </a>
      </header>
      <p className="eyebrow">Set label</p>
      <h1>{setId}</h1>
      <SetQr setId={setId} />
      <p className="lede">
        {set ? `${set.packageLabel} · ${set.memberIds.length} items. ` : ""}
        Stick this code on the wrapped set. Scan it when the set goes into a bag.
      </p>
      <div className="no-print stack">
        <button type="button" className="primary" onClick={() => window.print()}>
          Print label
        </button>
        <Notice response={response} />
        {!set && (
          <p className="quiet">
            This browser’s sandbox does not list {setId}. The code is still the one to print. Allocate the set on the phone that assembled it.
          </p>
        )}
        {user?.role === "dispatcher" && set?.status === "ready_unallocated" && (
          <>
            <p className="lede">Allocate this set to a customer. It still has no bag.</p>
            {waiting.length === 0 && <p className="quiet">No visit is waiting for a fresh set.</p>}
            {waiting.map((visit) => (
              <button key={visit.id} type="button" className="primary" onClick={() => report(reserve(visit.id, set.id))}>
                Allocate to {visit.customerLabel} · {visit.windowLabel}
              </button>
            ))}
          </>
        )}
        {user?.role === "dispatcher" && set?.status === "reserved_for_visit" && held && (
          <p className="lede">
            {setId} is allocated to {held.customerLabel} · {held.id}. A packer scans this code, then a clean bag.
          </p>
        )}
        {user?.role === "packer" && set?.status === "ready_unallocated" && (
          <p className="lede">
            Sign in as Dispatcher to allocate {setId} to a customer. Then come back as Packer and choose Add {setId} to a bag.
          </p>
        )}
        {user?.role === "packer" && set?.status === "reserved_for_visit" && held && (
          <p className="lede">
            {setId} is reserved for {held.id}. Go back and choose Add {setId} to a bag. Scan this code, then an empty sanitised bag.
          </p>
        )}
        {!user && set?.status === "ready_unallocated" && (
          <p className="lede">Sign in as Dispatcher to allocate this set, then as Packer to put it in a bag.</p>
        )}
        {user && seeCustomer && set?.status === "reserved_for_visit" && user.role !== "dispatcher" && user.role !== "packer" && held && (
          <p className="lede">
            {setId} is allocated to {held.customerLabel}. It is not installed until the visit.
          </p>
        )}
      </div>
    </div>
  );
}
