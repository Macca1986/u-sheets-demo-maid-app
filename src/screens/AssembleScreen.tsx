import { useState } from "react";
import { beginAssembly, closeSet, getState, scanPiece, undoPiece, voidReadySet } from "../api/client.ts";
import { lineProgress, packageComplete } from "../domain/package.ts";
import { ScanBox } from "../features/scan/ScanBox.tsx";
import { SetQr } from "../features/scan/SetQr.tsx";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function AssembleScreen({ onBack }: { onBack: () => void }) {
  const state = getState();
  const [response, report] = useReport();
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const draft = state.sets.find((set) => set.status === "assembling");
  const members = draft
    ? draft.memberIds.flatMap((id) => {
        const item = state.items.find((entry) => entry.id === id);
        return item ? [item] : [];
      })
    : [];
  const progress = lineProgress(members.map((item) => item.category));
  const loose = state.items.filter((item) => item.status === "clean_available" && item.size === "king" && !item.setId);
  const nextLine = progress.find((line) => line.have < line.count);
  const example = nextLine ? loose.find((item) => item.category === nextLine.category) : undefined;

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <Notice response={response} />
        {finishedId && (
          <>
            <p className="lede">{finishedId} is ready. Print this code and stick it on the wrapped set. It has no bag and no customer yet.</p>
            <SetQr setId={finishedId} />
            <a className="secondary" href={`#label/${finishedId}`}>
              Open printable label
            </a>
          </>
        )}
        {!draft && (
          <>
            <p className="lede">Scan seven clean king pieces into a new set. It stays in storage with no bag and no customer.</p>
            <button type="button" className="primary" onClick={() => report(beginAssembly())}>
              Start a king set
            </button>
          </>
        )}
        {draft && (
          <>
            <p className="eyebrow">{draft.id}</p>
            <ul className="choice-list">
              {progress.map((line) => (
                <li key={line.category} className="log-row">
                  <strong>{line.label}</strong>
                  <span>
                    {line.have} of {line.count}
                  </span>
                </li>
              ))}
            </ul>
            {members.map((item) => (
              <div key={item.id} className="item-line">
                <span>
                  {item.type}
                  <span className="mono">{item.id}</span>
                </span>
                <button type="button" className="text-button" onClick={() => report(undoPiece(item.id))}>
                  Remove
                </button>
              </div>
            ))}
            {nextLine && (
              <ScanBox
                prompt={
                  example
                    ? `Scan the next ${nextLine.label.toLowerCase()}. ${example.id} is loose.`
                    : `Scan the next ${nextLine.label.toLowerCase()}.`
                }
                onCode={(raw) => report(scanPiece(raw))}
              />
            )}
            <button
              type="button"
              className="primary"
              disabled={!packageComplete(members.map((item) => item.category))}
              onClick={() => {
                if (!draft) return;
                const id = draft.id;
                const result = closeSet();
                report(result);
                if (result.result === "applied") setFinishedId(id);
              }}
            >
              Complete set
            </button>
            <button type="button" className="secondary" onClick={() => report(voidReadySet(draft.id))}>
              Void this draft
            </button>
          </>
        )}
      </div>
    </div>
  );
}
