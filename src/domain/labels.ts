import type { BagStatus, ItemStatus, Outcome, SetStatus, VisitStatus } from "./types.ts";

export const ITEM_STATUS: Record<ItemStatus, string> = {
  clean_available: "Clean and available",
  packed_in_set: "In a set",
  in_transit_clean: "On the vehicle, clean",
  with_customer_inferred: "With customer, inferred",
  expected_dirty_return: "Expected dirty, not counted",
  dirty_received_verified: "Dirty, scanned at intake",
  in_laundry: "In laundry",
  quarantined: "Quarantined",
  missing_pending_investigation: "Missing",
  retired: "Retired",
};

export const SET_STATUS: Record<SetStatus, string> = {
  assembling: "Being assembled",
  ready_unallocated: "Ready, no bag",
  reserved_for_visit: "Reserved, no bag",
  packed_in_bag: "Packed in a bag",
  loaded: "Loaded on the vehicle",
  at_visit: "At the visit",
  installed_at_customer: "Installed",
  dirty_collected_unverified: "Collected, pieces not counted",
  bag_returned: "Bag back, pieces not counted",
  reconciling: "Reconciling",
  closed: "Closed",
  exception: "Needs review",
  voided: "Voided",
};

export const BAG_STATUS: Record<BagStatus, string> = {
  empty_available_sanitised: "Empty and sanitised",
  packed_clean: "Packed clean",
  loaded_outbound: "Loaded on the vehicle",
  at_visit: "At the visit",
  carrying_dirty_expected: "Expected dirty return",
  returning_empty: "Returning empty",
  received_dirty: "Received, items not counted",
  received_empty: "Received empty",
  sanitisation_required: "Needs sanitation",
};

export const VISIT_STATUS: Record<VisitStatus, string> = {
  assigned: "Assigned",
  in_progress: "In progress",
  completed: "Completed",
  partially_completed: "Partly completed",
  failed: "Failed",
};

export function outcomeLabel(kind: "delivery" | "collection", status: Outcome): string {
  if (status === "not_required") return "Not this visit";
  if (status === "pending") return "Pending";
  if (status === "failed") return "Failed";
  return kind === "delivery" ? "Installed" : "Collected";
}
