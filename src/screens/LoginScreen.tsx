import { resetSandbox, signIn } from "../api/client.ts";
import type { StaffUser } from "../domain/types.ts";

const ROLE_LABEL: Record<StaffUser["role"], string> = {
  maid: "Maid",
  driver: "Driver",
  warehouse: "Warehouse",
};

const ROLE_NOTE: Record<StaffUser["role"], string> = {
  maid: "Scan the delivery bag, mark the fresh set delivered, and put the old set back in that bag.",
  driver: "Scan bags onto the van.",
  warehouse: "Assemble sets, allocate and pack bags, receive returns, and mark damage.",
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
                <span className="role">{ROLE_LABEL[person.role]}</span>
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
