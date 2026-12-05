import { canOpenVisit, canSeeCustomer } from "../domain/access.ts";
import { parseQr, unknownQrMessage } from "../domain/qr.ts";
import type {
  AuditEvent,
  QrKind,
  QueueItem,
  ResolveResponse,
  SandboxState,
  StaffUser,
  VisitView,
} from "../domain/types.ts";

const ITEM_STATUS = {
  packed_in_set: "In a set",
  with_customer_inferred: "With customer, inferred",
} as const;

const SET_STATUS = {
  ready_unallocated: "Ready, no bag",
  installed_at_customer: "Installed",
} as const;

const BAG_STATUS = {
  empty_available_sanitised: "Empty and sanitised",
} as const;

export function resolveQr(
  state: SandboxState,
  user: StaffUser,
  raw: string,
  expectedKind?: QrKind,
): { state: SandboxState; response: ResolveResponse } {
  const parsed = parseQr(raw);
  if (!parsed.ok) {
    const message = unknownQrMessage(parsed.reason);
    return reject(state, user, null, "UNKNOWN_QR", message);
  }
  if (expectedKind && parsed.kind !== expectedKind) {
    return reject(
      state,
      user,
      parsed.payload,
      "WRONG_QR_TYPE",
      `Expected a ${expectedKind}. This code is a ${parsed.kind}.`,
    );
  }

  const entity = describe(state, user, parsed.kind, parsed.id);
  if (!entity) {
    return reject(state, user, parsed.payload, "UNKNOWN_QR", "This tag is not in the sandbox.");
  }

  const response: ResolveResponse = {
    result: "resolved",
    message: "Identified. Inventory was not changed.",
    entity,
    inventoryChanged: false,
  };
  return { state: appendAudit(state, user, "qr_resolved", parsed.payload, response.message), response };
}

export function workQueue(state: SandboxState, user: StaffUser): QueueItem[] {
  const ready = state.sets.find((set) => set.status === "ready_unallocated");
  if (user.role === "packer") {
    return [
      {
        id: "ready-set",
        title: ready ? `Ready set ${ready.id}` : "No ready set",
        detail: ready
          ? `${ready.packageLabel} · ${ready.memberIds.length} items · Not reserved, no bag`
          : "Nothing is waiting to pack.",
        screen: "scan",
      },
    ];
  }
  if (user.role === "receiver") {
    return [
      {
        id: "returns",
        title: "No bags to receive",
        detail: "A returned bag will show up here. Scanning it will not count the items inside.",
        screen: "scan",
      },
    ];
  }
  if (user.role === "laundry") {
    return [
      {
        id: "qc",
        title: "No wash batch open",
        detail: "Customer names and addresses are hidden for this role.",
        screen: "scan",
      },
    ];
  }
  const customer = canSeeCustomer(user) ? state.visit.customerLabel : "Assigned visit";
  return [
    {
      id: "visit",
      title: `${customer} · ${state.visit.packageLabel}`,
      detail: `${state.visit.windowLabel} · ${state.visit.id} · No bag packed yet`,
      screen: "visit",
    },
  ];
}

export function presentVisit(
  state: SandboxState,
  user: StaffUser,
): { ok: true; visit: VisitView } | { ok: false; errorCode: "NOT_AUTHORISED"; message: string } {
  if (!canOpenVisit(user, state.visit.teamId)) {
    return { ok: false, errorCode: "NOT_AUTHORISED", message: "This visit is not assigned to you." };
  }
  const seeCustomer = canSeeCustomer(user);
  return {
    ok: true,
    visit: {
      id: state.visit.id,
      windowLabel: state.visit.windowLabel,
      packageLabel: state.visit.packageLabel,
      customerLabel: seeCustomer ? state.visit.customerLabel : null,
      accessNote: user.role === "maid" || user.role === "driver" ? "Entry instructions stay off this phone." : null,
      outboundSetId: state.visit.outboundSetId,
      expectedReturnSetId: state.visit.expectedReturnSetId,
      bagId: state.visit.bagId,
      statusLabel: "Assigned",
      deliveryLabel: "Pending",
      collectionLabel: "Pending",
    },
  };
}

export function visibleAudit(state: SandboxState, user: StaffUser): AuditEvent[] {
  if (user.role === "dispatcher") return state.audit;
  return state.audit.filter((event) => event.actorId === user.id);
}

function describe(state: SandboxState, user: StaffUser, kind: QrKind, id: string) {
  if (kind === "ITEM") {
    const item = state.items.find((entry) => entry.id === id);
    if (!item) return null;
    const hidden = item.custody === "with_customer" && !canSeeCustomer(user);
    return {
      kind,
      id: item.id,
      title: item.type,
      statusLabel: ITEM_STATUS[item.status],
      detail: hidden ? "With a customer. The name is hidden for your role." : itemDetail(state, item.setId, user),
    };
  }
  if (kind === "SET") {
    const set = state.sets.find((entry) => entry.id === id);
    if (!set) return null;
    const customer =
      set.customerLabel && canSeeCustomer(user) ? `Installed with ${set.customerLabel}. ` : set.customerLabel ? "Installed. Customer name hidden. " : "";
    return {
      kind,
      id: set.id,
      title: `${set.packageLabel} set`,
      statusLabel: SET_STATUS[set.status],
      detail: `${customer}${set.memberIds.length} items. No bag linked.`,
    };
  }
  const bag = state.bags.find((entry) => entry.id === id);
  if (!bag) return null;
  return {
    kind,
    id: bag.id,
    title: "Transport bag",
    statusLabel: BAG_STATUS[bag.status],
    detail: bag.cargoSetId ? `Carrying ${bag.cargoSetId}.` : "No cargo. Not packed for a visit.",
  };
}

function itemDetail(state: SandboxState, setId: string, user: StaffUser): string {
  const set = state.sets.find((entry) => entry.id === setId);
  if (!set) return `Set ${setId}.`;
  if (set.customerLabel && canSeeCustomer(user)) return `Set ${set.id} · ${set.customerLabel}.`;
  if (set.customerLabel) return `Set ${set.id}. Customer name hidden.`;
  return `Set ${set.id}.`;
}

function reject(
  state: SandboxState,
  user: StaffUser,
  payload: string | null,
  errorCode: NonNullable<ResolveResponse["errorCode"]>,
  message: string,
): { state: SandboxState; response: ResolveResponse } {
  const response: ResolveResponse = { result: "rejected", errorCode, message, inventoryChanged: false };
  return { state: appendAudit(state, user, "qr_rejected", payload, message), response };
}

function appendAudit(
  state: SandboxState,
  user: StaffUser,
  kind: AuditEvent["kind"],
  payload: string | null,
  message: string,
): SandboxState {
  const event: AuditEvent = {
    id: `mock-evt-${state.nextAudit}`,
    at: new Date().toISOString(),
    actorId: user.id,
    actorName: user.name,
    kind,
    payload,
    message,
    inventoryChanged: false,
  };
  return { ...state, audit: [event, ...state.audit], nextAudit: state.nextAudit + 1 };
}
