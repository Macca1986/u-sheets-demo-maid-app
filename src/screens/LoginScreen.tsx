import { resetSandbox, signIn } from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";

const ROLE_NOTE: Record<StaffUser["role"], string> = {
  maid: "Install and collect are separate.",
  driver: "Load bags and mark arrival.",
  packer: "Assemble sets and pack bags. No customer name.",
  receiver: "Returned bags, then each piece.",
  laundry: "QC and bag sanitation. Names stay hidden.",
  dispatcher: "Allocate a ready set to a customer. The bag comes after.",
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
        <button type="button" className="text-button" onClick={() => resetSandbox()}>
          Reset sandbox
        </button>
      </div>
    </div>
  );
}
