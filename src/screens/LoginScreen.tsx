import { signIn } from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";

const ROLE_NOTE: Record<StaffUser["role"], string> = {
  maid: "Today's visit. No stock changes.",
  driver: "Same visit as the maid. No stock changes.",
  packer: "Ready sets only. No customer address.",
  receiver: "Returned bags. A bag scan is not an item count.",
  laundry: "Wash and QC. Customer names stay hidden.",
  dispatcher: "Sees the visit and every sandbox scan.",
};

export function LoginScreen({ staff }: { staff: StaffUser[] }) {
  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">Sandbox sign-in. These people are not real Uber Sheets accounts.</p>
        <ul className="choice-list">
          {staff.map((person) => (
            <li key={person.id}>
              <button type="button" className="choice" onClick={() => signIn(person.id)}>
                <span>
                  <strong>{person.name}</strong>
                  <span className="quiet">{ROLE_NOTE[person.role]}</span>
                </span>
                <span className="role">{person.role}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
