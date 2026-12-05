import type { ScanEvent } from "./types.ts";

type TodayScreenProps = {
  events: ScanEvent[];
  onOpen: (itemId: string) => void;
  onReset: () => void;
};

export function TodayScreen({ events, onOpen, onReset }: TodayScreenProps) {
  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          {events.length === 0
            ? "Nothing scanned this shift. Tags you look up will show up here."
            : `${events.length} ${events.length === 1 ? "move" : "moves"} this shift.`}
        </p>
        <ul className="item-list">
          {events.map((event) => (
            <li key={event.id}>
              <button type="button" className="item-row" onClick={() => onOpen(event.itemId)}>
                <span>
                  <strong>{event.note}</strong>
                  <span>
                    {event.type}
                    <span className="dot">·</span>
                    <span className="mono">{event.itemId}</span>
                  </span>
                </span>
                <time dateTime={new Date(event.at).toISOString()}>{formatTime(event.at)}</time>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="ghost" onClick={onReset}>
          Reset demo data
        </button>
      </div>
    </div>
  );
}

function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
