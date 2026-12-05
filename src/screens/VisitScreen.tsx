import { useState } from "react";
import {
  closeVisit,
  markArrival,
  markCollected,
  markCollectionFailed,
  markDeliveryFailed,
  markInstalled,
  markNoAccess,
  visitFor,
} from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function VisitScreen({ user, visitId, onBack }: { user: StaffUser; visitId: string; onBack: () => void }) {
  const result = visitFor(user, visitId);
  const [response, report] = useReport();
  const [confirm, setConfirm] = useState<"access" | "delivery" | "collection" | null>(null);

  if (!result.ok) {
    return (
      <div className="screen">
        <div className="pad stack">
          <p className="banner">{result.message}</p>
          <button type="button" className="secondary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    );
  }

  const visit = result.visit;
  const closed = visit.status === "completed" || visit.status === "partially_completed" || visit.status === "failed";
  const maid = user.role === "maid";
  const deliveryOpen = visit.deliveryRequired && visit.deliveryStatus === "pending";
  const collectionOpen = visit.collectionRequired && visit.collectionStatus === "pending";
  const noSuccess = visit.deliveryStatus !== "success" && visit.collectionStatus !== "success";

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="eyebrow">{visit.windowLabel}</p>
        <h2>{visit.customerLabel ?? "Assigned visit"}</h2>
        <p className="mono">{visit.id}</p>
        <dl className="facts">
          <div>
            <dt>Package</dt>
            <dd>{visit.packageLabel}</dd>
          </div>
          <div>
            <dt>Fresh set</dt>
            <dd>{visit.outboundSetId ?? "None"}</dd>
          </div>
          <div>
            <dt>Bag</dt>
            <dd>{visit.bagId ? `${visit.bagId}${visit.bagStatus ? ` · ${visit.bagStatus}` : ""}` : "Not packed"}</dd>
          </div>
          <div>
            <dt>Previous set</dt>
            <dd>{visit.expectedReturnSetId ?? "None"}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>{visit.deliveryLabel}</dd>
          </div>
          <div>
            <dt>Collection</dt>
            <dd>{visit.collectionLabel}</dd>
          </div>
        </dl>
        <p className="quiet">Delivery and collection are saved separately. One does not complete the other.</p>
        {visit.accessNote && <p className="quiet">{visit.accessNote}</p>}
        <Notice response={response} />
        {maid && !closed && !visit.arrived && visit.bagId && (
          <ScanBox prompt={`Scan delivery bag ${visit.bagId}.`} onCode={(raw) => report(markArrival(visit.id, raw))} />
        )}
        {maid && !closed && !visit.bagId && <p className="banner">No bag is packed for this visit yet.</p>}
        {maid && visit.arrived && deliveryOpen && visit.outboundSetId && (
          <ScanBox
            prompt={`Scan ${visit.outboundSetId} to mark the fresh set delivered.`}
            onCode={(raw) => report(markInstalled(visit.id, raw))}
          />
        )}
        {maid && visit.arrived && collectionOpen && !deliveryOpen && visit.bagId && (
          <ScanBox
            prompt={
              visit.deliveryRequired
                ? `Put the old set into ${visit.bagId}. That is the bag that brought the clean linen. The whole previous set is allocated to it for return. Pieces are counted at the warehouse.`
                : `Scan ${visit.bagId}. The previous set goes into this collection bag for return. Pieces are counted at the warehouse.`
            }
            onCode={(raw) => report(markCollected(visit.id, raw))}
          />
        )}
        {maid && !closed && deliveryOpen && visit.arrived && confirm !== "delivery" && (
          <button type="button" className="secondary" onClick={() => setConfirm("delivery")}>
            Delivery failed
          </button>
        )}
        {maid && confirm === "delivery" && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setConfirm(null);
              report(markDeliveryFailed(visit.id));
            }}
          >
            Confirm delivery failed. Collection stays as it is.
          </button>
        )}
        {maid && !closed && collectionOpen && !deliveryOpen && confirm !== "collection" && (
          <button type="button" className="secondary" onClick={() => setConfirm("collection")}>
            Collection failed
          </button>
        )}
        {maid && confirm === "collection" && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setConfirm(null);
              report(markCollectionFailed(visit.id));
            }}
          >
            Confirm collection failed. The old linen stays put.
          </button>
        )}
        {maid && !closed && noSuccess && (deliveryOpen || collectionOpen) && confirm !== "access" && (
          <button type="button" className="secondary" onClick={() => setConfirm("access")}>
            No access
          </button>
        )}
        {maid && confirm === "access" && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setConfirm(null);
              report(markNoAccess(visit.id));
            }}
          >
            Confirm no access. Nothing is installed or collected.
          </button>
        )}
        {maid && !closed && !deliveryOpen && !collectionOpen && (
          <button type="button" className="primary" onClick={() => report(closeVisit(visit.id))}>
            Complete visit
          </button>
        )}
        {user.role === "driver" && <p className="quiet">The maid scans the bag and the fresh set, then puts the old set back in that bag.</p>}
      </div>
    </div>
  );
}
