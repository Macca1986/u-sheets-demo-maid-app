import { useEffect, useId, useRef, type RefObject } from "react";
import { catalogLine, nextStep, PIECE_TYPES, statusLabel, washLabel } from "./inventory.ts";
import type { LinenItem } from "./types.ts";

type ItemSheetProps = {
  item: LinenItem | null;
  unknownCode: string | null;
  onAction: () => void;
  onRegister: (type: string) => void;
  onDismiss: () => void;
};

export function ItemSheet({ item, unknownCode, onAction, onRegister, onDismiss }: ItemSheetProps) {
  const titleId = useId();
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    primaryRef.current?.focus();
  }, [item?.id, item?.status, unknownCode]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onDismiss();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div className="overlay" onClick={onDismiss}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="handle" aria-hidden="true" />
        {item ? <KnownItem item={item} titleId={titleId} primaryRef={primaryRef} onAction={onAction} onDismiss={onDismiss} /> : null}
        {!item && unknownCode ? (
          <UnknownItem code={unknownCode} titleId={titleId} primaryRef={primaryRef} onRegister={onRegister} onDismiss={onDismiss} />
        ) : null}
      </section>
    </div>
  );
}

function KnownItem({
  item,
  titleId,
  primaryRef,
  onAction,
  onDismiss,
}: {
  item: LinenItem;
  titleId: string;
  primaryRef: RefObject<HTMLButtonElement | null>;
  onAction: () => void;
  onDismiss: () => void;
}) {
  const step = nextStep(item.status);
  const catalog = catalogLine(item.type);

  return (
    <>
      <p className="eyebrow">Linen tag</p>
      <h2 id={titleId}>{item.type}</h2>
      <p className="mono code">{item.id}</p>
      <p className="pill" data-status={item.status}>
        {statusLabel(item.status)}
      </p>
      <dl className="facts">
        <div>
          <dt>Where</dt>
          <dd>{item.location}</dd>
        </div>
        <div>
          <dt>History</dt>
          <dd>{washLabel(item.washCount)}</dd>
        </div>
        {catalog && (
          <div>
            <dt>Inventory</dt>
            <dd>{catalog}</dd>
          </div>
        )}
      </dl>
      <div className="actions">
        <button ref={primaryRef} type="button" className="primary" onClick={onAction}>
          {step.label}
        </button>
        <p className="quiet">{step.detail}</p>
        <button type="button" className="ghost" onClick={onDismiss}>
          Done
        </button>
      </div>
    </>
  );
}

function UnknownItem({
  code,
  titleId,
  primaryRef,
  onRegister,
  onDismiss,
}: {
  code: string;
  titleId: string;
  primaryRef: RefObject<HTMLButtonElement | null>;
  onRegister: (type: string) => void;
  onDismiss: () => void;
}) {
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onRegister(String(data.get("type") ?? PIECE_TYPES[0]));
      }}
    >
      <p className="eyebrow">Unregistered</p>
      <h2 id={titleId}>New tag</h2>
      <p className="mono code">{code}</p>
      <p className="lede">This code isn’t in inventory yet. Register the piece to start tracking it.</p>
      <label className="lookup" htmlFor="piece-type">
        Piece
        <select id="piece-type" name="type" defaultValue={PIECE_TYPES[0]}>
          {PIECE_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <div className="actions">
        <button ref={primaryRef} type="submit" className="primary">
          Add to inventory
        </button>
        <button type="button" className="ghost" onClick={onDismiss}>
          Cancel
        </button>
      </div>
    </form>
  );
}
