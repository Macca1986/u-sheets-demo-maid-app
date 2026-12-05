import type { Role, StaffUser } from "./types.ts";

const CUSTOMER_VISIBLE: Role[] = ["maid", "driver", "warehouse"];

export function canSeeCustomer(user: StaffUser): boolean {
  return CUSTOMER_VISIBLE.includes(user.role);
}

export function canOpenVisit(user: StaffUser, teamId: string): boolean {
  if (user.role === "warehouse") return true;
  if (user.role === "maid" || user.role === "driver") return user.teamId === teamId;
  return false;
}
