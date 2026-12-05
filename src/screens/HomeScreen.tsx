import { queueFor } from "../api/client.ts";
import type { QueueItem, StaffUser } from "../domain/types.ts";

type HomeScreenProps = {
  user: StaffUser;
  onOpen: (screen: QueueItem["screen"]) => void;
};

export function HomeScreen({ user, onOpen }: HomeScreenProps) {
  const queue = queueFor(user);
  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">Next work for {user.name}. Scanning from here only identifies a tag.</p>
        <ul className="choice-list">
          {queue.map((item) => (
            <li key={item.id}>
              <button type="button" className="choice" onClick={() => onOpen(item.screen)}>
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
