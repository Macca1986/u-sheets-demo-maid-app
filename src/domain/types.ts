export type Role = "maid" | "driver" | "packer" | "receiver" | "laundry" | "dispatcher";

export type QrKind = "ITEM" | "SET" | "BAG";

export type ItemStatus =
  | "clean_available"
  | "packed_in_set"
  | "in_transit_clean"
  | "with_customer_inferred"
  | "expected_dirty_return"
  | "dirty_received_verified"
  | "in_laundry"
  | "quarantined"
  | "missing_pending_investigation"
  | "retired";

export type SetStatus =
  | "assembling"
  | "ready_unallocated"
  | "reserved_for_visit"
  | "packed_in_bag"
  | "loaded"
  | "at_visit"
  | "installed_at_customer"
  | "dirty_collected_unverified"
  | "bag_returned"
  | "reconciling"
  | "closed"
  | "exception"
  | "voided";

export type BagStatus =
  | "empty_available_sanitised"
  | "packed_clean"
  | "loaded_outbound"
  | "at_visit"
  | "carrying_dirty_expected"
  | "returning_empty"
  | "received_dirty"
  | "received_empty"
  | "sanitisation_required";

export type VisitStatus = "assigned" | "in_progress" | "completed" | "partially_completed" | "failed";

export type Outcome = "pending" | "success" | "failed" | "not_required";

export type CargoType = "none" | "clean_set" | "expected_dirty_return" | "empty_collection";

export type StaffUser = {
  id: string;
  name: string;
  role: Role;
  teamId: string | null;
  siteId: string;
};

export type InventoryItem = {
  id: string;
  type: string;
  category: string;
  size: "king" | "queen";
  status: ItemStatus;
  setId: string | null;
  custody: "warehouse_laundry_site" | "with_customer" | "vehicle" | "return_unverified";
  verification: "verified" | "inferred";
};

export type DigitalSet = {
  id: string;
  packageLabel: string;
  status: SetStatus;
  memberIds: string[];
  customerLabel: string | null;
  visitId: string | null;
  version: number;
};

export type TransportBag = {
  id: string;
  status: BagStatus;
  cargoSetId: string | null;
  cargoType: CargoType;
  visitId: string | null;
  version: number;
};

export type ServiceVisit = {
  id: string;
  customerLabel: string;
  packageLabel: string;
  windowLabel: string;
  teamId: string;
  vehicleId: string;
  status: VisitStatus;
  deliveryRequired: boolean;
  collectionRequired: boolean;
  deliveryStatus: Outcome;
  collectionStatus: Outcome;
  outboundSetId: string | null;
  expectedReturnSetId: string | null;
  bagId: string | null;
  arrived: boolean;
};

export type ReturnIntake = {
  id: string;
  bagId: string;
  visitId: string;
  expectedSetId: string;
  expectedItemIds: string[];
  scannedItemIds: string[];
  unexpectedItemIds: string[];
  damagedItemIds: string[];
  status: "open" | "closed";
};

export type LaundryBatch = {
  id: string;
  itemIds: string[];
  status: "open" | "closed";
};

export type ExceptionCase = {
  id: string;
  type: "missing_item" | "unexpected_item" | "damaged_item";
  message: string;
  itemId: string | null;
  setId: string | null;
  bagId: string | null;
  visitId: string | null;
};

export type AuditEvent = {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  kind: "qr_resolved" | "qr_rejected" | "saved" | "blocked";
  payload: string | null;
  message: string;
  inventoryChanged: boolean;
};

export type ActionError =
  | "NOT_AUTHORISED"
  | "UNKNOWN_QR"
  | "WRONG_QR_TYPE"
  | "ITEM_ALREADY_ASSIGNED"
  | "INVALID_PACKAGE_CONTENTS"
  | "SET_NOT_RESERVED"
  | "BAG_NOT_AVAILABLE"
  | "BAG_NOT_SANITISED"
  | "ALREADY_SCANNED"
  | "STATE_CONFLICT"
  | "WRONG_VISIT"
  | "INCOMPLETE_MANIFEST"
  | "UNEXPECTED_ITEM"
  | "VISIT_ALREADY_COMPLETED";

export type ActionResponse = {
  result: "applied" | "rejected";
  errorCode?: ActionError;
  message: string;
  inventoryChanged: boolean;
};

export type SandboxState = {
  staff: StaffUser[];
  items: InventoryItem[];
  sets: DigitalSet[];
  bags: TransportBag[];
  visits: ServiceVisit[];
  intakes: ReturnIntake[];
  batches: LaundryBatch[];
  exceptions: ExceptionCase[];
  audit: AuditEvent[];
  applied: Record<string, ActionResponse>;
  nextAudit: number;
  nextSet: number;
  nextIntake: number;
  nextBatch: number;
  nextException: number;
  sessionUserId: string | null;
};

export type ResolvedEntity = {
  kind: QrKind;
  id: string;
  title: string;
  statusLabel: string;
  detail: string;
};

export type ResolveResponse = {
  result: "resolved" | "rejected";
  errorCode?: "UNKNOWN_QR" | "WRONG_QR_TYPE" | "NOT_AUTHORISED";
  message: string;
  entity?: ResolvedEntity;
  inventoryChanged: false;
};

export type StaffTask =
  | "assemble"
  | "ready"
  | "pack"
  | "reserve"
  | "load"
  | "visit"
  | "receive"
  | "reconcile"
  | "laundry"
  | "exceptions";

export type QueueItem = {
  id: string;
  title: string;
  detail: string;
  task: StaffTask;
  visitId?: string;
  intakeId?: string;
};

export type VisitView = {
  id: string;
  windowLabel: string;
  packageLabel: string;
  customerLabel: string | null;
  accessNote: string | null;
  outboundSetId: string | null;
  expectedReturnSetId: string | null;
  bagId: string | null;
  arrived: boolean;
  status: VisitStatus;
  statusLabel: string;
  deliveryLabel: string;
  collectionLabel: string;
  deliveryStatus: Outcome;
  collectionStatus: Outcome;
  deliveryRequired: boolean;
  collectionRequired: boolean;
  bagStatus: string | null;
  freshSetStatus: string | null;
  previousSetStatus: string | null;
};
