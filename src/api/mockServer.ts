import { canOpenVisit, canSeeCustomer } from "../domain/access.ts";
import { BAG_STATUS, ITEM_STATUS, outcomeLabel, SET_STATUS, VISIT_STATUS } from "../domain/labels.ts";
import { parseQr, unknownQrMessage } from "../domain/qr.ts";
import type {
  QrKind,
  QueueItem,
  ResolveResponse,
  SandboxState,
  StaffUser,
  VisitView,
} from "../domain/types.ts";
import { record } from "./record.ts";

export function resolveQr(
  state: SandboxState,
  user: StaffUser,
  raw: string,
  expectedKind?: QrKind,
): { state: SandboxState; response: ResolveResponse } {
  const parsed = parseQr(raw);
  if (!parsed.ok) {
    return reject(state, user, null, "UNKNOWN_QR", unknownQrMessage(parsed.reason));
  }
  if (expectedKind && parsed.kind !== expectedKind) {
    return reject(state, user, parsed.payload, "WRONG_QR_TYPE", `Expected a ${expectedKind}. This code is a ${parsed.kind}.`);
  }
  const entity = describe(state, user, parsed.kind, parsed.id);
  if (!entity) return reject(state, user, parsed.payload, "UNKNOWN_QR", "This tag is not in the sandbox.");
  const response: ResolveResponse = {
    result: "resolved",
    message: "Identified. Inventory was not changed.",
    entity,
    inventoryChanged: false,
  };
  return {
    state: record(state, user, "qr_resolved", response.message, parsed.payload, false),
    response,
  };
}

export function workQueue(state: SandboxState, user: StaffUser): QueueItem[] {
  if (user.role === "warehouse") return warehouseQueue(state);
  if (user.role === "driver") return driverQueue(state, user);
  return maidQueue(state, user);
}

export function presentVisit(
  state: SandboxState,
  user: StaffUser,
  visitId?: string,
): { ok: true; visit: VisitView } | { ok: false; errorCode: "NOT_AUTHORISED"; message: string } {
  const visit = visitId
    ? state.visits.find((entry) => entry.id === visitId)
    : state.visits.find((entry) => canOpenVisit(user, entry.teamId));
  if (!visit || !canOpenVisit(user, visit.teamId)) {
    return { ok: false, errorCode: "NOT_AUTHORISED", message: "This visit is not assigned to you." };
  }
  const seeCustomer = canSeeCustomer(user);
  const bag = state.bags.find((entry) => entry.id === visit.bagId);
  const fresh = state.sets.find((entry) => entry.id === visit.outboundSetId);
  const previous = state.sets.find((entry) => entry.id === visit.expectedReturnSetId);
  return {
    ok: true,
    visit: {
      id: visit.id,
      windowLabel: visit.windowLabel,
      packageLabel: visit.packageLabel,
      customerLabel: seeCustomer ? visit.customerLabel : null,
      accessNote: user.role === "maid" ? "Entry instructions stay off this phone." : null,
      outboundSetId: visit.outboundSetId,
      expectedReturnSetId: visit.expectedReturnSetId,
      bagId: visit.bagId,
      arrived: visit.arrived,
      status: visit.status,
      statusLabel: VISIT_STATUS[visit.status],
      deliveryLabel: outcomeLabel("delivery", visit.deliveryStatus),
      collectionLabel: outcomeLabel("collection", visit.collectionStatus),
      deliveryStatus: visit.deliveryStatus,
      collectionStatus: visit.collectionStatus,
      deliveryRequired: visit.deliveryRequired,
      collectionRequired: visit.collectionRequired,
      bagStatus: bag ? BAG_STATUS[bag.status] : null,
      freshSetStatus: fresh ? SET_STATUS[fresh.status] : null,
      previousSetStatus: previous ? SET_STATUS[previous.status] : null,
    },
  };
}

export function visibleAudit(state: SandboxState, user: StaffUser) {
  if (user.role === "warehouse") return state.audit;
  return state.audit.filter((event) => event.actorId === user.id);
}

function warehouseQueue(state: SandboxState): QueueItem[] {
  const draft = state.sets.find((set) => set.status === "assembling");
  const ready = state.sets.filter((set) => set.status === "ready_unallocated");
  const king = ready.filter((set) => set.packageLabel === "King").length;
  const queen = ready.filter((set) => set.packageLabel === "Queen").length;
  const waiting = state.visits.filter((visit) => visit.deliveryRequired && !visit.outboundSetId && visit.status === "assigned");
  const finals = state.visits.filter((visit) => !visit.deliveryRequired && visit.collectionRequired && !visit.bagId);
  const openIntakes = state.intakes.filter((intake) => intake.status === "open");
  const washing = state.items.filter((item) => item.status === "in_laundry").length;
  const items: QueueItem[] = [
    {
      id: "assemble",
      title: draft ? `Assemble a Briefcase · ${draft.id}` : "Assemble a Briefcase",
      detail: draft
        ? `${draft.packageLabel} · ${draft.memberIds.length} of 7 pieces`
        : "King or queen. Seven pieces, then scan each one.",
      task: "assemble",
    },
    {
      id: "ready",
      title: "Ready Sets",
      detail: `King ${king} · Queen ${queen}`,
      task: "ready",
    },
    {
      id: "pack-set",
      title: "Pack Set in Bag",
      detail: "Scan a ready set, then an empty bag. The driver can load it.",
      task: "pack",
    },
    {
      id: "allocate",
      title: "Allocate to a customer",
      detail: waiting.length ? waiting.map((visit) => visit.customerLabel).join(" · ") : "No delivery is waiting for a set.",
      task: "reserve",
    },
    {
      id: "collection",
      title: "Collection bag",
      detail: finals.length ? finals.map((visit) => `${visit.customerLabel} · final pickup`).join(" · ") : "No final pickup is waiting.",
      task: "collection",
    },
    {
      id: "receive",
      title: "Receive a returned bag",
      detail: "Scan the bag. The pieces inside are not counted yet.",
      task: "receive",
    },
    {
      id: "count",
      title: "Count returned pieces",
      detail: openIntakes.length
        ? `${openIntakes.length} return${openIntakes.length === 1 ? "" : "s"} open. Mark a piece damaged as you scan it.`
        : "Receive a bag before counting the pieces.",
      task: "reconcile",
      intakeId: openIntakes.length === 1 ? openIntakes[0].id : undefined,
    },
    {
      id: "laundry",
      title: "Laundry",
      detail: washing
        ? `${washing} pieces in the wash. Scan each one clean, or mark it damaged.`
        : "Scan a piece clean, mark it damaged, or sanitise a bag.",
      task: "laundry",
    },
  ];
  if (state.exceptions.length > 0) {
    items.push({
      id: "exceptions",
      title: `${state.exceptions.length} exception${state.exceptions.length === 1 ? "" : "s"}`,
      detail: "Missing, extra, and damaged pieces stay listed.",
      task: "exceptions",
    });
  }
  return items;
}

function driverQueue(state: SandboxState, user: StaffUser): QueueItem[] {
  return [
    {
      id: "load",
      title: "Load bags onto the van",
      detail: loadDetail(state, user.teamId),
      task: "load",
    },
  ];
}

function maidQueue(state: SandboxState, user: StaffUser): QueueItem[] {
  return state.visits
    .filter((entry) => entry.teamId === user.teamId)
    .map((visit) => ({
      id: visit.id,
      title: `${visit.customerLabel} · ${visit.packageLabel}`,
      detail: `${visit.windowLabel} · ${visit.id} · ${visitProgress(visit)}`,
      task: "visit" as const,
      visitId: visit.id,
    }));
}

function loadDetail(state: SandboxState, teamId: string | null): string {
  const visits = state.visits.filter((visit) => visit.teamId === teamId);
  const loaded = visits.filter((visit) => {
    const bag = state.bags.find((entry) => entry.id === visit.bagId);
    return bag && (bag.status === "loaded_outbound" || bag.status === "at_visit" || bag.status === "carrying_dirty_expected" || bag.status === "returning_empty");
  }).length;
  return `${loaded} of ${visits.length} visits have a bag on the vehicle`;
}

function visitProgress(visit: SandboxState["visits"][number]): string {
  if (!visit.bagId) return "No bag packed yet";
  if (!visit.arrived) return "Bag not arrived";
  const delivery = visit.deliveryRequired ? outcomeLabel("delivery", visit.deliveryStatus) : "No delivery";
  const collection = visit.collectionRequired ? outcomeLabel("collection", visit.collectionStatus) : "No collection";
  return `Delivery ${delivery} · Collection ${collection}`;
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
      detail: hidden ? "With a customer. The name is hidden for your role." : itemDetail(state, item, user),
    };
  }
  if (kind === "SET") {
    const set = state.sets.find((entry) => entry.id === id);
    if (!set) return null;
    const customer = set.customerLabel
      ? canSeeCustomer(user)
        ? `With ${set.customerLabel}. `
        : "Customer name hidden. "
      : "";
    const bag = state.bags.find((entry) => entry.cargoSetId === set.id);
    return {
      kind,
      id: set.id,
      title: `${set.packageLabel} set`,
      statusLabel: SET_STATUS[set.status],
      detail: `${customer}${set.memberIds.length} items. ${bag ? `In ${bag.id}.` : "No bag linked."}`,
    };
  }
  const bag = state.bags.find((entry) => entry.id === id);
  if (!bag) return null;
  const cargo =
    bag.cargoType === "clean_set" && bag.cargoSetId
      ? `Clean cargo ${bag.cargoSetId}.`
      : bag.cargoType === "expected_dirty_return" && bag.cargoSetId
        ? `Expected dirty ${bag.cargoSetId}. Pieces are not counted.`
        : bag.cargoType === "empty_collection"
          ? "Empty, assigned for a pickup."
          : "No cargo.";
  return {
    kind,
    id: bag.id,
    title: "Transport bag",
    statusLabel: BAG_STATUS[bag.status],
    detail: cargo,
  };
}

function itemDetail(state: SandboxState, item: SandboxState["items"][number], user: StaffUser): string {
  if (!item.setId) return "Loose in clean storage.";
  const set = state.sets.find((entry) => entry.id === item.setId);
  if (!set) return "Loose in clean storage.";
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
  return { state: record(state, user, "qr_rejected", message, payload, false), response };
}
