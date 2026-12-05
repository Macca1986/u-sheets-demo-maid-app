import { activityFor } from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";

export function ActivityScreen({ user }: { user: StaffUser }) {
  const events = activityFor(user);
  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          {user.role === "dispatcher"
            ? "Every sandbox scan. None of these changed inventory."
            : "Your scans in this session. None of these changed inventory."}
        </p>
        {events.length === 0 && <p className="quiet">No scans yet.</p>}
        <ul className="choice-list">
          {events.map((event) => (
            <li key={event.id} className="log-row">
              <strong>{event.kind === "qr_resolved" ? "Resolved" : "Rejected"}</strong>
              <span>{event.message}</span>
              {event.payload && <span className="mono">{event.payload}</span>}
              <time dateTime={event.at}>{formatTime(event.at)}</time>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function formatTime(at: string): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
