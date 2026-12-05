import { activityFor } from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";

export function ActivityScreen({ user }: { user: StaffUser }) {
  const events = activityFor(user);
  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          {user.role === "dispatcher"
            ? "Every sandbox action on this phone. Saved lines changed stock here only."
            : "Your actions on this phone. Saved lines changed stock here only."}
        </p>
        {events.length === 0 && <p className="quiet">No scans yet.</p>}
        <ul className="choice-list">
          {events.map((event) => (
            <li key={event.id} className="log-row">
              <strong>{eventLabel(event.kind)}</strong>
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

function eventLabel(kind: "qr_resolved" | "qr_rejected" | "saved" | "blocked"): string {
  if (kind === "saved") return "Saved";
  if (kind === "qr_resolved") return "Identified";
  if (kind === "blocked") return "Blocked";
  return "Rejected";
}

function formatTime(at: string): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
