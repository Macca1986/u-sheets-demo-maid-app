import { queueFor } from "../api/client.ts";
import type { QueueItem, StaffUser } from "../domain/types.ts";

type HomeScreenProps = {
  user: StaffUser;
  onOpen: (item: QueueItem) => void;
};

export function HomeScreen({ user, onOpen }: HomeScreenProps) {
  const queue = queueFor(user);
  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          {user.role === "warehouse"
            ? "Choose a job. Sign out to change role. Stock stays until the sandbox is reset."
            : `Next work for ${user.name}. Sign out to change role. Stock stays until the sandbox is reset.`}
        </p>
        <ul className="choice-list">
          {queue.map((item) => (
            <li key={item.id}>
              <button type="button" className="choice" onClick={() => onOpen(item)}>
                <span>
                  <strong>{item.title}</strong>
                  <span className="quiet">{item.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
