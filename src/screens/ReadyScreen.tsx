import { useEffect, useState } from "react";
import { getState, voidReadySet } from "../api/client.ts";
import { SET_STATUS } from "../domain/labels.ts";
import { KING_LINES } from "../domain/package.ts";
import type { DigitalSet, InventoryItem } from "../domain/types.ts";
import { SetQr } from "../features/scan/SetQr.tsx";
import { tagImage } from "../features/scan/tagImage.ts";
import { Notice } from "./Notice.tsx";
import { useReport } from "./useReport.ts";

export function ReadyScreen({ onBack }: { onBack: () => void }) {
  const ready = getState().sets.filter((set) => set.status === "ready_unallocated");
  const [response, report] = useReport();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = ready.find((set) => set.id === selectedId);
  if (selected) return <SetPieces set={selected} onBack={() => setSelectedId(null)} />;
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <div className="size-counts">
          <p className="size-count">
            <strong>{ready.filter((set) => set.packageLabel === "King").length}</strong>
            <span>King</span>
          </p>
          <p className="size-count">
            <strong>{ready.filter((set) => set.packageLabel === "Queen").length}</strong>
            <span>Queen</span>
          </p>
        </div>
        <p className="lede">These briefcases are finished and not in a bag yet. Print the set QR and stick it on the wrap.</p>
        <Notice response={response} />
        {ready.length === 0 && <p className="quiet">No ready set is in storage.</p>}
        {ready.map((set) => (
          <article key={set.id} className="log-row">
            <strong>
              {set.id} · {set.packageLabel}
            </strong>
            <span>{SET_STATUS[set.status]}</span>
            <span className="quiet">{set.memberIds.length} items · No bag · No customer</span>
            <SetQr setId={set.id} />
            <button type="button" className="primary" onClick={() => setSelectedId(set.id)}>
              Show the {set.memberIds.length} item codes
            </button>
            <a className="secondary" href={`#label/${set.id}`}>
              Open printable label
            </a>
            <button type="button" className="secondary" onClick={() => report(voidReadySet(set.id))}>
              Void set
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

function SetPieces({ set, onBack }: { set: DigitalSet; onBack: () => void }) {
  const pieces = pieceCards(set, getState().items);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const memberKey = set.memberIds.join(",");

  useEffect(() => {
    let cancelled = false;
    const cards = pieceCards(set, getState().items);
    (async () => {
      const entries = await Promise.all(cards.map(async (piece) => [piece.payload, await tagImage(piece.payload)] as const));
      if (!cancelled) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [set, memberKey]);

  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to ready sets
        </button>
        <p className="eyebrow">
          {set.packageLabel} briefcase · {set.id}
        </p>
        <p className="lede">These are the {pieces.length} pieces in this set. Each code is the tag on that piece.</p>
        <ul className="tag-list">
          {pieces.map((piece, index) => (
            <li key={piece.id} className="tag-card">
              <p className="eyebrow">
                {index + 1} of {pieces.length}
              </p>
              {urls[piece.payload] ? <img className="qr-image" src={urls[piece.payload]} alt="" /> : <div className="qr-fallback" />}
              <div className="tag-copy">
                <strong>{piece.caption}</strong>
                <span className="mono">{piece.payload}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function pieceCards(set: DigitalSet, items: InventoryItem[]) {
  const order: string[] = KING_LINES.map((line) => line.category);
  const rows = set.memberIds.map((id) => {
    const item = items.find((entry) => entry.id === id);
    return { id, item };
  });
  rows.sort((left, right) => order.indexOf(left.item?.category ?? "") - order.indexOf(right.item?.category ?? ""));
  let pillow = 0;
  return rows.map((row) => ({
    id: row.id,
    payload: `US1:ITEM:${row.id}`,
    caption: row.item
      ? row.item.category === "pillowcase"
        ? `Pillowcase ${++pillow}`
        : row.item.type
      : row.id,
  }));
}
