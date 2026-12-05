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
  setId: string | null,
  status: InventoryItem["status"],
  custody: InventoryItem["custody"],
  verification: InventoryItem["verification"],
): InventoryItem[] {
  return KING_PIECES.map(([category, type], index) => ({
    id: `ITM-${String(start + index).padStart(6, "0")}`,
    type,
    category,
    size: "king" as const,
    status,
    setId,
    custody,
    verification,
  }));
}

const installed = pieceRun(1, "SET-00261", "with_customer_inferred", "with_customer", "inferred");
const ready = pieceRun(101, "SET-00287", "packed_in_set", "warehouse_laundry_site", "verified");
const loose = pieceRun(201, null, "clean_available", "warehouse_laundry_site", "verified");
const finalSet = pieceRun(301, "SET-00310", "with_customer_inferred", "with_customer", "inferred");

const staff: StaffUser[] = [
  { id: "staff-maid", name: "Maid 1", role: "maid", teamId: "team-1", siteId: "dubai-pilot" },
  { id: "staff-driver", name: "Driver 1", role: "driver", teamId: "team-1", siteId: "dubai-pilot" },
  { id: "staff-packer", name: "Packer 1", role: "packer", teamId: null, siteId: "laundry-partner" },
  { id: "staff-receiver", name: "Receiver 1", role: "receiver", teamId: null, siteId: "laundry-partner" },
  { id: "staff-laundry", name: "Laundry 1", role: "laundry", teamId: null, siteId: "laundry-partner" },
  { id: "staff-dispatcher", name: "Dispatcher 1", role: "dispatcher", teamId: null, siteId: "dubai-pilot" },
];

function visit(entry: ServiceVisit): ServiceVisit {
  return entry;
}

const visits: ServiceVisit[] = [
  visit({
    id: "VIS-2026-000123",
    customerLabel: "Sarah",
    packageLabel: "King × 1",
    windowLabel: "12:00–15:00",
    teamId: "team-1",
    vehicleId: "VAN-1",
    status: "assigned",
    deliveryRequired: true,
    collectionRequired: true,
    deliveryStatus: "pending",
    collectionStatus: "pending",
    outboundSetId: null,
    expectedReturnSetId: "SET-00261",
    bagId: null,
    arrived: false,
  }),
  visit({
    id: "VIS-2026-000124",
    customerLabel: "Noor",
    packageLabel: "King × 1",
    windowLabel: "09:00–12:00",
    teamId: "team-1",
    vehicleId: "VAN-1",
    status: "assigned",
    deliveryRequired: true,
    collectionRequired: false,
    deliveryStatus: "pending",
    collectionStatus: "not_required",
    outboundSetId: null,
    expectedReturnSetId: null,
    bagId: null,
    arrived: false,
  }),
  visit({
    id: "VIS-2026-000125",
    customerLabel: "Lina",
    packageLabel: "King × 1",
    windowLabel: "15:00–18:00",
    teamId: "team-1",
    vehicleId: "VAN-1",
    status: "assigned",
    deliveryRequired: false,
    collectionRequired: true,
    deliveryStatus: "not_required",
    collectionStatus: "pending",
    outboundSetId: null,
    expectedReturnSetId: "SET-00310",
    bagId: null,
    arrived: false,
  }),
];

export function createSeed(): SandboxState {
  return {
    staff,
    items: [
      ...installed,
      ...ready,
      ...loose,
      ...finalSet,
      {
        id: "ITM-000208",
        type: "Pillowcase",
        category: "pillowcase",
        size: "king",
        status: "clean_available",
        setId: null,
        custody: "warehouse_laundry_site",
        verification: "verified",
      },
      {
        id: "ITM-000250",
        type: "Queen fitted sheet",
        category: "fitted",
        size: "queen",
        status: "clean_available",
        setId: null,
        custody: "warehouse_laundry_site",
        verification: "verified",
      },
      {
        id: "ITM-000251",
        type: "King fitted sheet",
        category: "fitted",
        size: "king",
        status: "quarantined",
        setId: null,
        custody: "warehouse_laundry_site",
        verification: "verified",
      },
    ],
    sets: [
      {
        id: "SET-00261",
        packageLabel: "King",
        status: "installed_at_customer",
        memberIds: installed.map((item) => item.id),
        customerLabel: "Sarah",
        visitId: "VIS-2026-000123",
        version: 1,
      },
      {
        id: "SET-00287",
        packageLabel: "King",
        status: "ready_unallocated",
        memberIds: ready.map((item) => item.id),
        customerLabel: null,
        visitId: null,
        version: 1,
      },
      {
        id: "SET-00310",
        packageLabel: "King",
        status: "installed_at_customer",
        memberIds: finalSet.map((item) => item.id),
        customerLabel: "Lina",
        visitId: "VIS-2026-000125",
        version: 1,
      },
    ],
    bags: [
      { id: "BAG-0002", status: "empty_available_sanitised", cargoSetId: null, cargoType: "none", visitId: null, version: 1 },
      { id: "BAG-0003", status: "sanitisation_required", cargoSetId: null, cargoType: "none", visitId: null, version: 1 },
      { id: "BAG-0004", status: "empty_available_sanitised", cargoSetId: null, cargoType: "none", visitId: null, version: 1 },
      { id: "BAG-0005", status: "empty_available_sanitised", cargoSetId: null, cargoType: "none", visitId: null, version: 1 },
    ],
    visits,
    intakes: [],
    batches: [],
    exceptions: [],
    audit: [],
    applied: {},
    nextAudit: 1,
    nextSet: 901,
    nextIntake: 1,
    nextBatch: 1,
    nextException: 1,
    sessionUserId: null,
  };
}

export const PRACTICE_ITEMS = [
  { payload: "US1:ITEM:ITM-000201", caption: "King fitted sheet" },
  { payload: "US1:ITEM:ITM-000202", caption: "King flat sheet" },
  { payload: "US1:ITEM:ITM-000203", caption: "King duvet cover" },
  { payload: "US1:ITEM:ITM-000204", caption: "Pillowcase 1" },
  { payload: "US1:ITEM:ITM-000205", caption: "Pillowcase 2" },
  { payload: "US1:ITEM:ITM-000206", caption: "Pillowcase 3" },
  { payload: "US1:ITEM:ITM-000207", caption: "Pillowcase 4" },
] as const;

export const SAMPLE_CODES = [
  { payload: "US1:ITEM:ITM-000101", caption: "King fitted sheet in the ready set" },
  { payload: "US1:SET:SET-00287", caption: "Ready king set, no bag and no customer" },
  { payload: "US1:BAG:BAG-0002", caption: "Empty sanitised bag" },
  { payload: "US1:BAG:BAG-0003", caption: "Bag that still needs sanitation" },
  { payload: "US1:ITEM:ITM-000201", caption: "Loose clean king fitted sheet" },
  { payload: "US1:ITEM:ITM-000001", caption: "Fitted sheet inferred with a customer" },
  { payload: "US1:BAG:BAG-9999", caption: "Unknown bag" },
  { payload: "US-KF-000128", caption: "Old demo code" },
] as const;
