import { useState } from "react";
import { getState, packReady } from "../api/client.ts";
import { parseQr } from "../domain/qr.ts";
import type { ActionResponse } from "../domain/types.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function PackSetScreen({ onBack }: { onBack: () => void }) {
  const ready = getState().sets.filter((set) => set.status === "ready_unallocated");
  const [response, report] = useReport();
  const [setCode, setSetCode] = useState<string | null>(null);
  const [bagCode, setBagCode] = useState<string | null>(null);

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
        <h2>Pack Set in Bag</h2>
        <p className="lede">Scan a ready set, then an empty bag. The bag is ready for delivery and the driver can load it.</p>
        <Notice response={response} />
        {!setCode && (
          <>
            <p className="quiet">{ready.length === 0 ? "No ready set is free to pack." : `${ready.length} ready set${ready.length === 1 ? "" : "s"} can be packed.`}</p>
            <ScanBox
              prompt="Scan a ready set."
              onCode={(raw) => {
                const parsed = parseQr(raw);
                if (!parsed.ok || parsed.kind !== "SET") {
                  reject("Scan a SET tag.");
                  return;
                }
                const set = getState().sets.find((entry) => entry.id === parsed.id);
                if (!set || set.status !== "ready_unallocated") {
                  reject("That set is not in ready stock.");
                  return;
                }
                setSetCode(parsed.payload);
              }}
            />
          </>
        )}
        {setCode && !bagCode && (
          <ScanBox
            prompt={`Scan an empty sanitised bag for ${setCode.split(":").at(-1)}.`}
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
        {setCode && bagCode && (
          <>
            <p className="result ok">
              {setCode.split(":").at(-1)} into {bagCode.split(":").at(-1)}
            </p>
            <button type="button" className="primary" onClick={() => report(packReady(setCode, bagCode))}>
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
