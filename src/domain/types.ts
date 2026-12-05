export type Role = "maid" | "driver" | "packer" | "receiver" | "laundry" | "dispatcher";

export type QrKind = "ITEM" | "SET" | "BAG";

export type ItemStatus = "packed_in_set" | "with_customer_inferred";

export type SetStatus = "ready_unallocated" | "installed_at_customer";

export type BagStatus = "empty_available_sanitised";

export type VisitStatus = "assigned";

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
  status: ItemStatus;
  setId: string;
  custody: "warehouse_laundry_site" | "with_customer";
  verification: "verified" | "inferred";
};

export type DigitalSet = {
  id: string;
  packageLabel: string;
  status: SetStatus;
  memberIds: string[];
  customerLabel: string | null;
};

export type TransportBag = {
  id: string;
  status: BagStatus;
  cargoSetId: string | null;
};

export type ServiceVisit = {
  id: string;
  customerLabel: string;
  packageLabel: string;
  windowLabel: string;
  teamId: string;
  status: VisitStatus;
  deliveryStatus: "pending";
  collectionStatus: "pending";
  outboundSetId: string | null;
  expectedReturnSetId: string;
  bagId: string | null;
};

export type AuditEvent = {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  kind: "qr_resolved" | "qr_rejected";
  payload: string | null;
  message: string;
  inventoryChanged: false;
};

export type SandboxState = {
  staff: StaffUser[];
  items: InventoryItem[];
  sets: DigitalSet[];
  bags: TransportBag[];
  visit: ServiceVisit;
  audit: AuditEvent[];
  nextAudit: number;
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

export type QueueItem = {
  id: string;
  title: string;
  detail: string;
  screen: "visit" | "scan";
};

export type VisitView = {
  id: string;
  windowLabel: string;
  packageLabel: string;
  customerLabel: string | null;
  accessNote: string | null;
  outboundSetId: string | null;
  expectedReturnSetId: string;
  bagId: string | null;
  statusLabel: string;
  deliveryLabel: string;
  collectionLabel: string;
};
