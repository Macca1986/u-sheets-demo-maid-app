import { getState, leaveDepot, loadVehicle } from "../api/client.ts";
import { BAG_STATUS } from "../domain/labels.ts";
import type { StaffUser } from "../domain/types.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function LoadScreen({ user, onBack }: { user: StaffUser; onBack: () => void }) {
  const state = getState();
  const [response, report] = useReport();
  const visits = state.visits.filter((visit) => visit.teamId === user.teamId);
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">Scan each bag as it goes into the van. The route stays here until every visit has a loaded bag.</p>
        <Notice response={response} />
        <ul className="choice-list">
          {visits.map((visit) => {
            const bag = state.bags.find((entry) => entry.id === visit.bagId);
            return (
              <li key={visit.id} className="log-row">
                <strong>{visit.customerLabel}</strong>
                <span className="mono">{visit.id}</span>
                <span>{bag ? `${bag.id} · ${BAG_STATUS[bag.status]}` : "No bag packed yet"}</span>
              </li>
            );
          })}
        </ul>
        <ScanBox prompt="Scan a bag that is packed for this route." onCode={(raw) => report(loadVehicle(raw))} />
        <button type="button" className="secondary" onClick={() => report(leaveDepot())}>
          Mark the van as left
        </button>
      </div>
    </div>
  );
}
