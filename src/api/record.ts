import type { AuditEvent, SandboxState, StaffUser } from "../domain/types.ts";

export function record(
  state: SandboxState,
  user: StaffUser,
  kind: AuditEvent["kind"],
  message: string,
  payload: string | null,
  inventoryChanged: boolean,
): SandboxState {
  return {
    ...state,
    audit: [
      {
        id: `mock-evt-${state.nextAudit}`,
        at: new Date().toISOString(),
        actorId: user.id,
        actorName: user.name,
        kind,
        payload,
        message,
        inventoryChanged,
      },
      ...state.audit,
    ],
    nextAudit: state.nextAudit + 1,
  };
}
