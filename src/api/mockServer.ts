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
  if (user.role === "packer") return packerQueue(state);
  if (user.role === "receiver") return receiverQueue(state);
  if (user.role === "laundry") return laundryQueue(state);
  if (user.role === "dispatcher") return dispatcherQueue(state);
  return fieldQueue(state, user);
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
      accessNote: user.role === "maid" || user.role === "driver" ? "Entry instructions stay off this phone." : null,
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
  if (user.role === "dispatcher") return state.audit;
  return state.audit.filter((event) => event.actorId === user.id);
}

function packerQueue(state: SandboxState): QueueItem[] {
  const items: QueueItem[] = [];
  const draft = state.sets.find((set) => set.status === "assembling");
  items.push({
    id: "assemble",
    title: draft ? `Continue ${draft.id}` : "Assemble a king set",
    detail: draft ? `${draft.memberIds.length} of 7 pieces. No bag yet.` : "Scan loose clean pieces. A ready set does not need a bag.",
    task: "assemble",
  });
  const ready = state.sets.filter((set) => set.status === "ready_unallocated");
  items.push({
    id: "ready",
    title: ready.length ? `${ready.length} ready set${ready.length === 1 ? "" : "s"}` : "Ready stock",
    detail: "Print each set QR. A dispatcher allocates it to a customer before it goes in a bag.",
    task: "ready",
  });
  for (const visit of state.visits) {
    if (visit.deliveryRequired && visit.outboundSetId && !visit.bagId) {
      items.push({
        id: `pack-${visit.id}`,
        title: `Add ${visit.outboundSetId} to a bag`,
        detail: `${visit.id} · scan the set QR, then an empty sanitised bag`,
        task: "pack",
        visitId: visit.id,
      });
    }
    if (!visit.deliveryRequired && visit.collectionRequired && !visit.bagId) {
      items.push({
        id: `collect-bag-${visit.id}`,
        title: "Assign an empty collection bag",
        detail: `${visit.id} · final pickup, no fresh set`,
        task: "pack",
        visitId: visit.id,
      });
    }
  }
  return items;
}

function receiverQueue(state: SandboxState): QueueItem[] {
  const items: QueueItem[] = [
    {
      id: "receive",
      title: "Receive a returned bag",
      detail: "A bag scan does not count the pieces inside.",
      task: "receive",
    },
  ];
  for (const intake of state.intakes.filter((entry) => entry.status === "open")) {
    items.push({
      id: intake.id,
      title: `Reconcile ${intake.expectedSetId}`,
      detail: `${intake.scannedItemIds.length} of ${intake.expectedItemIds.length} pieces scanned`,
      task: "reconcile",
      intakeId: intake.id,
    });
  }
  if (state.sets.some((set) => set.status === "exception" && set.memberIds.some((id) => state.items.find((item) => item.id === id)?.status === "in_transit_clean"))) {
    items.push({
      id: "uninstalled",
      title: "Restock an uninstalled set",
      detail: "A failed delivery can come back as a ready set with no bag.",
      task: "receive",
    });
  }
  if (state.exceptions.length > 0) {
    items.push({
      id: "exceptions",
      title: `${state.exceptions.length} exception${state.exceptions.length === 1 ? "" : "s"}`,
      detail: "Missing and unexpected pieces stay listed.",
      task: "exceptions",
    });
  }
  return items;
}

function laundryQueue(state: SandboxState): QueueItem[] {
  const washing = state.items.filter((item) => item.status === "in_laundry").length;
  const dirtyBags = state.bags.filter((bag) => bag.status === "sanitisation_required" || bag.status === "received_dirty" || bag.status === "received_empty").length;
  return [
    {
      id: "laundry",
      title: washing ? `${washing} pieces in laundry` : "No wash batch waiting",
      detail: "Each clean release is its own scan. Customer names stay hidden.",
      task: "laundry",
    },
    {
      id: "sanitise",
      title: dirtyBags ? `${dirtyBags} bag${dirtyBags === 1 ? "" : "s"} to sanitise` : "No bag waiting for sanitation",
      detail: "A dirty bag cannot carry clean linen until it is sanitised.",
      task: "laundry",
    },
  ];
}

function dispatcherQueue(state: SandboxState): QueueItem[] {
  const items: QueueItem[] = [];
  for (const visit of state.visits) {
    if (visit.deliveryRequired && !visit.outboundSetId && visit.status === "assigned") {
      items.push({
        id: `reserve-${visit.id}`,
        title: `Allocate a set · ${visit.customerLabel}`,
        detail: `${visit.id} · ${visit.windowLabel} · the bag is packed after this`,
        task: "reserve",
        visitId: visit.id,
      });
    }
  }
  if (!items.length) {
    items.push({
      id: "reserve",
      title: "No set is waiting to be reserved",
      detail: "Ready sets stay in storage with no bag.",
      task: "reserve",
    });
  }
  for (const visit of state.visits) {
    items.push({
      id: visit.id,
      title: `${visit.customerLabel} · ${visit.packageLabel}`,
      detail: `${visit.windowLabel} · ${visit.id}`,
      task: "visit",
      visitId: visit.id,
    });
  }
  if (state.exceptions.length) {
    items.push({
      id: "exceptions",
      title: `${state.exceptions.length} exception${state.exceptions.length === 1 ? "" : "s"}`,
      detail: "Review missing, extra, and damaged pieces.",
      task: "exceptions",
    });
  }
  return items;
}

function fieldQueue(state: SandboxState, user: StaffUser): QueueItem[] {
  const items: QueueItem[] = [];
  if (user.role === "driver") {
    items.push({
      id: "load",
      title: "Load the vehicle",
      detail: loadDetail(state, user.teamId),
      task: "load",
    });
  }
  for (const visit of state.visits.filter((entry) => entry.teamId === user.teamId)) {
    items.push({
      id: visit.id,
      title: `${visit.customerLabel} · ${visit.packageLabel}`,
      detail: `${visit.windowLabel} · ${visit.id} · ${visitProgress(visit)}`,
      task: "visit",
      visitId: visit.id,
    });
  }
  return items;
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
