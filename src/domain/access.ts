import type { Role, StaffUser } from "./types.ts";

const CUSTOMER_VISIBLE: Role[] = ["maid", "driver", "dispatcher"];

export function canSeeCustomer(user: StaffUser): boolean {
  return CUSTOMER_VISIBLE.includes(user.role);
}

export function canOpenVisit(user: StaffUser, teamId: string): boolean {
  if (user.role === "dispatcher") return true;
  if (user.role === "maid" || user.role === "driver") return user.teamId === teamId;
  return false;
}
