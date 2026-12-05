import { visitFor } from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";

export function VisitScreen({ user, onBack, onScan }: { user: StaffUser; onBack: () => void; onScan: () => void }) {
  const result = visitFor(user);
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
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="eyebrow">Visit</p>
        <h2>{visit.customerLabel ?? "Assigned visit"}</h2>
        <p className="mono">{visit.id}</p>
        <dl className="facts">
          <div>
            <dt>Window</dt>
            <dd>{visit.windowLabel}</dd>
          </div>
          <div>
            <dt>Package</dt>
            <dd>{visit.packageLabel}</dd>
          </div>
          <div>
            <dt>Fresh set</dt>
            <dd>{visit.outboundSetId ?? "Not reserved"}</dd>
          </div>
          <div>
            <dt>Bag</dt>
            <dd>{visit.bagId ?? "Not packed"}</dd>
          </div>
          <div>
            <dt>Previous set</dt>
            <dd>{visit.expectedReturnSetId}</dd>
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
        {visit.accessNote && <p className="quiet">{visit.accessNote}</p>}
        <p className="banner">Install and collection are not turned on. Identifying a tag will not move stock.</p>
        <button type="button" className="primary" onClick={onScan}>
          Identify a tag
        </button>
      </div>
    </div>
  );
}
