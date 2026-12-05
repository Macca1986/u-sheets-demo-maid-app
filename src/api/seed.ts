import type { InventoryItem, SandboxState, ServiceVisit, StaffUser } from "../domain/types.ts";

const KING_PIECES = [
  ["fitted", "King fitted sheet"],
  ["flat", "King flat sheet"],
  ["duvet", "King duvet cover"],
  ["pillowcase", "Pillowcase"],
  ["pillowcase", "Pillowcase"],
  ["pillowcase", "Pillowcase"],
  ["pillowcase", "Pillowcase"],
] as const;

function pieceRun(
  start: number,
  setId: string,
  status: InventoryItem["status"],
  custody: InventoryItem["custody"],
  verification: InventoryItem["verification"],
): InventoryItem[] {
  return KING_PIECES.map(([category, type], index) => ({
    id: `ITM-${String(start + index).padStart(6, "0")}`,
    type,
    category,
    status,
    setId,
    custody,
    verification,
  }));
}

const installed = pieceRun(1, "SET-00261", "with_customer_inferred", "with_customer", "inferred");
const ready = pieceRun(101, "SET-00287", "packed_in_set", "warehouse_laundry_site", "verified");

const staff: StaffUser[] = [
  { id: "staff-maid", name: "Maid 1", role: "maid", teamId: "team-1", siteId: "dubai-pilot" },
  { id: "staff-driver", name: "Driver 1", role: "driver", teamId: "team-1", siteId: "dubai-pilot" },
  { id: "staff-packer", name: "Packer 1", role: "packer", teamId: null, siteId: "laundry-partner" },
  { id: "staff-receiver", name: "Receiver 1", role: "receiver", teamId: null, siteId: "laundry-partner" },
  { id: "staff-laundry", name: "Laundry 1", role: "laundry", teamId: null, siteId: "laundry-partner" },
  { id: "staff-dispatcher", name: "Dispatcher 1", role: "dispatcher", teamId: null, siteId: "dubai-pilot" },
];

const visit: ServiceVisit = {
  id: "VIS-2026-000123",
  customerLabel: "Sarah",
  packageLabel: "King × 1",
  windowLabel: "12:00–15:00",
  teamId: "team-1",
  status: "assigned",
  deliveryStatus: "pending",
  collectionStatus: "pending",
  outboundSetId: null,
  expectedReturnSetId: "SET-00261",
  bagId: null,
};

export function createSeed(): SandboxState {
  return {
    staff,
    items: [...installed, ...ready],
    sets: [
      {
        id: "SET-00261",
        packageLabel: "King",
        status: "installed_at_customer",
        memberIds: installed.map((item) => item.id),
        customerLabel: "Sarah",
      },
      {
        id: "SET-00287",
        packageLabel: "King",
        status: "ready_unallocated",
        memberIds: ready.map((item) => item.id),
        customerLabel: null,
      },
    ],
    bags: [{ id: "BAG-0002", status: "empty_available_sanitised", cargoSetId: null }],
    visit,
    audit: [],
    nextAudit: 1,
    sessionUserId: null,
  };
}

export const SAMPLE_CODES = [
  { payload: "US1:ITEM:ITM-000101", caption: "King fitted sheet in the ready set" },
  { payload: "US1:SET:SET-00287", caption: "Ready king set, no bag" },
  { payload: "US1:BAG:BAG-0002", caption: "Empty sanitised bag" },
  { payload: "US1:ITEM:ITM-000001", caption: "Fitted sheet inferred with the customer" },
  { payload: "US1:BAG:BAG-9999", caption: "Unknown bag" },
  { payload: "US-KF-000128", caption: "Old demo code" },
] as const;
