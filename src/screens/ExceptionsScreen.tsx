import { getState } from "../api/client.ts";

export function ExceptionsScreen({ onBack }: { onBack: () => void }) {
  const exceptions = getState().exceptions;
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="lede">These stay on the record. A missing piece is not marked returned.</p>
        {exceptions.length === 0 && <p className="quiet">No exceptions in this sandbox.</p>}
        {exceptions.map((entry) => (
          <article key={entry.id} className="log-row">
            <strong>{entry.id}</strong>
            <span>{entry.message}</span>
          </article>
        ))}
      </div>
    </div>
  );
}
