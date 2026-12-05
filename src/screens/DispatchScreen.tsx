import { useState } from "react";
import { getState, packBag, packCollectionBag } from "../api/client.ts";
import { parseQr } from "../domain/qr.ts";
import type { ActionResponse } from "../domain/types.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function CollectionScreen({ onBack }: { onBack: () => void }) {
  const finals = getState().visits.filter((visit) => !visit.deliveryRequired && visit.collectionRequired && !visit.bagId);
  const [visitId, setVisitId] = useState<string | null>(finals.length === 1 ? finals[0].id : null);
  if (!visitId) {
    return (
      <div className="screen">
        <div className="pad stack">
          <button type="button" className="text-button" onClick={onBack}>
            Back to today
          </button>
          <p className="lede">A final pickup gets an empty sanitised bag. No fresh set goes in it.</p>
          {finals.length === 0 && <p className="quiet">No final pickup is waiting.</p>}
          {finals.map((visit) => (
            <button key={visit.id} type="button" className="primary" onClick={() => setVisitId(visit.id)}>
              {visit.customerLabel}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return <DispatchScreen visitId={visitId} onBack={onBack} />;
}

export function DispatchScreen({ visitId, onBack }: { visitId: string; onBack: () => void }) {
  const visit = getState().visits.find((entry) => entry.id === visitId);
  const [response, report] = useReport();
  const [setCode, setSetCode] = useState<string | null>(null);
  const [bagCode, setBagCode] = useState<string | null>(null);

  if (!visit) {
    return (
      <div className="screen">
        <div className="pad stack">
          <button type="button" className="text-button" onClick={onBack}>
            Back to today
          </button>
          <p className="banner">That visit is not in the sandbox.</p>
        </div>
      </div>
    );
  }

  const collectionOnly = !visit.deliveryRequired;

  function reject(message: string) {
    const next: ActionResponse = { result: "rejected", message, inventoryChanged: false };
    report(next);
  }

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="eyebrow">{visit.id}</p>
        <h2>{collectionOnly ? "Empty collection bag" : `Add ${visit.outboundSetId} to a bag`}</h2>
        {!collectionOnly && visit.outboundSetId && (
          <a className="text-button" href={`#label/${visit.outboundSetId}`}>
            Print the set QR
          </a>
        )}
        <Notice response={response} />
        {collectionOnly && (
          <>
            <ScanBox prompt="Scan an empty sanitised bag. No fresh set goes in it." onCode={(raw) => report(packCollectionBag(visit.id, raw))} />
          </>
        )}
        {!collectionOnly && !setCode && (
          <ScanBox
            prompt={`Scan reserved set ${visit.outboundSetId}.`}
            onCode={(raw) => {
              const parsed = parseQr(raw);
              if (!parsed.ok || parsed.kind !== "SET" || parsed.id !== visit.outboundSetId) {
                reject(`Scan ${visit.outboundSetId}.`);
                return;
              }
              setSetCode(parsed.payload);
            }}
          />
        )}
        {!collectionOnly && setCode && !bagCode && (
          <ScanBox
            prompt="Scan an empty sanitised bag."
            onCode={(raw) => {
              const parsed = parseQr(raw);
              if (!parsed.ok || parsed.kind !== "BAG") {
                reject("Scan a BAG tag.");
                return;
              }
              setBagCode(parsed.payload);
            }}
          />
        )}
        {!collectionOnly && setCode && bagCode && (
          <>
            <p className="result ok">
              {visit.outboundSetId} into {bagCode.split(":").at(-1)} for {visit.id}
            </p>
            <button type="button" className="primary" onClick={() => report(packBag(visit.id, setCode, bagCode))}>
              Confirm packed
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setSetCode(null);
                setBagCode(null);
              }}
            >
              Scan again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
