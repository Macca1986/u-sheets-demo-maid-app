import { outcomeLabel } from "../domain/labels.ts";
import { categoryDecision, KING_LINES, labelSize, packageComplete, sizeLabel, type BedSize } from "../domain/package.ts";
import { parseQr } from "../domain/qr.ts";
import type {
  ActionError,
  ActionResponse,
  InventoryItem,
  Role,
  SandboxState,
  ServiceVisit,
  StaffUser,
} from "../domain/types.ts";
import { record } from "./record.ts";

type Outcome = { state: SandboxState; response: ActionResponse };

const ACTIVE_SET = new Set([
  "assembling",
  "ready_unallocated",
  "reserved_for_visit",
  "packed_in_bag",
  "loaded",
  "at_visit",
  "installed_at_customer",
  "dirty_collected_unverified",
  "bag_returned",
  "reconciling",
  "exception",
]);

export function startAssembly(state: SandboxState, user: StaffUser, size: BedSize = "king"): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff assemble a set.");
  const open = state.sets.find((set) => set.status === "assembling");
  if (open) return note(state, user, `${open.id} is already open. Keep scanning pieces into it.`);
  if (!enoughLoose(state, size)) {
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", `Not enough clean ${size} pieces to assemble a briefcase.`);
  }
  const id = `SET-${String(state.nextSet).padStart(5, "0")}`;
  const label = sizeLabel(size);
  const next: SandboxState = {
    ...state,
    nextSet: state.nextSet + 1,
    sets: [
      ...state.sets,
      {
        id,
        packageLabel: label,
        status: "assembling",
        memberIds: [],
        customerLabel: null,
        visitId: null,
        version: 1,
      },
    ],
  };
  return save(next, user, `${id} is open. Scan each ${size} piece. It has no bag and no customer yet.`);
}

export function addItemToDraft(state: SandboxState, user: StaffUser, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff add pieces to a set.", clientEventId);
  const draft = state.sets.find((set) => set.status === "assembling");
  if (!draft) return deny(state, user, "STATE_CONFLICT", "Start a set before scanning pieces.", clientEventId);
  const parsed = parseQr(raw);
  if (!parsed.ok) return deny(state, user, "UNKNOWN_QR", "This code is not a sandbox item tag.", clientEventId);
  if (parsed.kind !== "ITEM") {
    return deny(state, user, "WRONG_QR_TYPE", `Expected an ITEM. This code is a ${parsed.kind}.`, clientEventId);
  }
  const item = state.items.find((entry) => entry.id === parsed.id);
  if (!item) return deny(state, user, "UNKNOWN_QR", "This tag is not in the sandbox.", clientEventId);
  if (draft.memberIds.includes(item.id)) {
    return deny(state, user, "ALREADY_SCANNED", `${item.id} is already in ${draft.id}.`, clientEventId);
  }
  const size = labelSize(draft.packageLabel);
  if (item.size !== size) {
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", `This piece is not ${size} size.`, clientEventId);
  }
  const categories = categoriesOf(state, draft.memberIds);
  const decision = categoryDecision(categories, item.category);
  if (decision === "unknown") {
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", `This piece is not part of a ${size} set.`, clientEventId);
  }
  if (decision === "full") {
    const line = KING_LINES.find((entry) => entry.category === item.category);
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", `This set already has its ${line?.label.toLowerCase() ?? "pieces"}.`, clientEventId);
  }
  if (item.status === "quarantined") {
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", "This piece is quarantined.", clientEventId);
  }
  if (item.status !== "clean_available" || heldByActiveSet(state, item)) {
    return deny(state, user, "ITEM_ALREADY_ASSIGNED", "This piece is already in another set.", clientEventId);
  }
  const next: SandboxState = {
    ...state,
    items: state.items.map((entry) =>
      entry.id === item.id ? { ...entry, status: "packed_in_set", setId: draft.id, verification: "verified" } : entry,
    ),
    sets: state.sets.map((set) =>
      set.id === draft.id ? { ...set, memberIds: [...set.memberIds, item.id], version: set.version + 1 } : set,
    ),
  };
  const count = draft.memberIds.length + 1;
  return save(next, user, `${item.type} added to ${draft.id}. ${count} of 7.`, clientEventId);
}

export function removeDraftItem(state: SandboxState, user: StaffUser, itemId: string): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff can take a piece back out.");
  const draft = state.sets.find((set) => set.status === "assembling");
  if (!draft || !draft.memberIds.includes(itemId)) {
    return deny(state, user, "STATE_CONFLICT", "That piece is not in an open set.");
  }
  const next: SandboxState = {
    ...state,
    items: state.items.map((entry) =>
      entry.id === itemId ? { ...entry, status: "clean_available", setId: null } : entry,
    ),
    sets: state.sets.map((set) =>
      set.id === draft.id
        ? { ...set, memberIds: set.memberIds.filter((id) => id !== itemId), version: set.version + 1 }
        : set,
    ),
  };
  return save(next, user, `${itemId} is back in clean storage.`);
}

export function finaliseSet(state: SandboxState, user: StaffUser): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff close a set.");
  const draft = state.sets.find((set) => set.status === "assembling");
  if (!draft) return deny(state, user, "STATE_CONFLICT", "There is no open set to close.");
  const categories = categoriesOf(state, draft.memberIds);
  if (!packageComplete(categories)) {
    const missing = KING_LINES.filter((line) => categories.filter((category) => category === line.category).length < line.count)
      .map((line) => line.label.toLowerCase())
      .join(", ");
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", `This set is short: ${missing}.`);
  }
  const next: SandboxState = {
    ...state,
    sets: state.sets.map((set) =>
      set.id === draft.id
        ? { ...set, status: "ready_unallocated", customerLabel: null, visitId: null, version: set.version + 1 }
        : set,
    ),
  };
  return save(next, user, `${draft.id} is ready. It has no bag and no customer.`);
}

export function voidSet(state: SandboxState, user: StaffUser, setId: string): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff can void a set.");
  const set = state.sets.find((entry) => entry.id === setId);
  if (!set || (set.status !== "assembling" && set.status !== "ready_unallocated")) {
    return deny(state, user, "STATE_CONFLICT", "Only a set that is still unpackaged can be voided.");
  }
  const members = new Set(set.memberIds);
  const next: SandboxState = {
    ...state,
    items: state.items.map((item) =>
      members.has(item.id) ? { ...item, status: "clean_available", setId: null } : item,
    ),
    sets: state.sets.map((entry) =>
      entry.id === set.id ? { ...entry, status: "voided", visitId: null, customerLabel: null, version: entry.version + 1 } : entry,
    ),
  };
  return save(next, user, `${set.id} is voided. Its pieces are back in clean storage. The membership snapshot stays on the closed record.`);
}

export function reserveSet(
  state: SandboxState,
  user: StaffUser,
  visitId: string,
  setId: string,
  expectedSetVersion?: number,
): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff allocate a set.");
  const visit = findVisit(state, visitId);
  const set = state.sets.find((entry) => entry.id === setId);
  if (!visit || !set) return deny(state, user, "UNKNOWN_QR", "That visit or set is not in the sandbox.");
  if (!visit.deliveryRequired) return deny(state, user, "STATE_CONFLICT", "This visit does not take a fresh set.");
  if (visit.outboundSetId) return deny(state, user, "STATE_CONFLICT", "This visit already has a set reserved.");
  if (expectedSetVersion !== undefined && set.version !== expectedSetVersion) {
    return deny(state, user, "STATE_CONFLICT", "This set changed. Refresh it and try the reservation again.");
  }
  if (set.status === "packed_in_bag") {
    const bag = state.bags.find((entry) => entry.cargoSetId === set.id && entry.status === "packed_clean");
    if (!bag || bag.visitId) return deny(state, user, "STATE_CONFLICT", "This packed set is already on a delivery.");
    if (!visit.packageLabel.startsWith(set.packageLabel)) {
      return deny(state, user, "INVALID_PACKAGE_CONTENTS", "That set is the wrong package for this visit.");
    }
    const linked = updateVisit(
      updateBag(updateSet(state, { ...set, visitId: visit.id, version: set.version + 1 }), {
        ...bag,
        visitId: visit.id,
        version: bag.version + 1,
      }),
      { ...visit, outboundSetId: set.id, bagId: bag.id },
    );
    return save(linked, user, `${set.id} in ${bag.id} is allocated to ${visit.customerLabel}. The driver can load it.`);
  }
  if (set.status !== "ready_unallocated") {
    return deny(state, user, "STATE_CONFLICT", "Only a ready set with no bag can be reserved.");
  }
  if (!visit.packageLabel.startsWith(set.packageLabel)) {
    return deny(state, user, "INVALID_PACKAGE_CONTENTS", "That set is the wrong package for this visit.");
  }
  const next = updateVisit(updateSet(state, { ...set, status: "reserved_for_visit", visitId: visit.id, version: set.version + 1 }), {
    ...visit,
    outboundSetId: set.id,
  });
  return save(next, user, `${set.id} is allocated to ${visit.customerLabel} · ${visit.id}. It still has no bag.`);
}

export function releaseReservation(state: SandboxState, user: StaffUser, visitId: string): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff release an allocation.");
  const visit = findVisit(state, visitId);
  if (!visit?.outboundSetId) return deny(state, user, "STATE_CONFLICT", "This visit has no reserved set.");
  if (visit.bagId) return deny(state, user, "STATE_CONFLICT", "This set is already in a bag.");
  const set = state.sets.find((entry) => entry.id === visit.outboundSetId);
  if (!set || set.status !== "reserved_for_visit") {
    return deny(state, user, "STATE_CONFLICT", "This reservation can no longer be released.");
  }
  const next = updateVisit(updateSet(state, { ...set, status: "ready_unallocated", visitId: null, version: set.version + 1 }), {
    ...visit,
    outboundSetId: null,
  });
  return save(next, user, `${set.id} is ready again and is no longer held for ${visit.id}.`);
}

export function assignBag(
  state: SandboxState,
  user: StaffUser,
  visitId: string,
  setRaw: string,
  bagRaw: string,
  clientEventId?: string,
  expectedSetVersion?: number,
): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff pack a bag.", clientEventId);
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.", clientEventId);
  const setParsed = parseQr(setRaw);
  const bagParsed = parseQr(bagRaw);
  if (!setParsed.ok || setParsed.kind !== "SET") {
    return deny(state, user, "WRONG_QR_TYPE", "Scan the reserved SET tag first.", clientEventId);
  }
  if (!bagParsed.ok || bagParsed.kind !== "BAG") {
    return deny(state, user, "WRONG_QR_TYPE", "Scan a BAG tag for the clean bag.", clientEventId);
  }
  const set = state.sets.find((entry) => entry.id === setParsed.id);
  const bag = state.bags.find((entry) => entry.id === bagParsed.id);
  if (!set || !bag) return deny(state, user, "UNKNOWN_QR", "That tag is not in the sandbox.", clientEventId);
  if (visit.bagId === bag.id && visit.outboundSetId === set.id && bag.cargoSetId === set.id) {
    return note(state, user, `${bag.id} is already packed with ${set.id}.`, clientEventId);
  }
  if (!visit.outboundSetId || set.id !== visit.outboundSetId || set.status !== "reserved_for_visit") {
    return deny(state, user, "SET_NOT_RESERVED", "Reserve this set for the visit before packing a bag.", clientEventId);
  }
  if (expectedSetVersion !== undefined && set.version !== expectedSetVersion) {
    return deny(state, user, "STATE_CONFLICT", "This set changed. Refresh it and pack again.", clientEventId);
  }
  if (visit.bagId) return deny(state, user, "STATE_CONFLICT", "This visit already has a bag.", clientEventId);
  const bagBlock = cleanBagBlock(bag);
  if (bagBlock) return deny(state, user, bagBlock.code, bagBlock.message, clientEventId);
  const next = updateVisit(
    updateBag(
      updateSet(state, { ...set, status: "packed_in_bag", version: set.version + 1 }),
      { ...bag, status: "packed_clean", cargoSetId: set.id, cargoType: "clean_set", visitId: visit.id, version: bag.version + 1 },
    ),
    { ...visit, bagId: bag.id },
  );
  return save(next, user, `${bag.id} is carrying clean ${set.id} for ${visit.id}.`, clientEventId);
}

export function packReadySet(state: SandboxState, user: StaffUser, setRaw: string, bagRaw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff pack a bag.", clientEventId);
  const setParsed = parseQr(setRaw);
  const bagParsed = parseQr(bagRaw);
  if (!setParsed.ok || setParsed.kind !== "SET") {
    return deny(state, user, "WRONG_QR_TYPE", "Scan the ready SET tag first.", clientEventId);
  }
  if (!bagParsed.ok || bagParsed.kind !== "BAG") {
    return deny(state, user, "WRONG_QR_TYPE", "Scan a BAG tag for the empty bag.", clientEventId);
  }
  const set = state.sets.find((entry) => entry.id === setParsed.id);
  const bag = state.bags.find((entry) => entry.id === bagParsed.id);
  if (!set || !bag) return deny(state, user, "UNKNOWN_QR", "That tag is not in the sandbox.", clientEventId);
  if (bag.cargoSetId === set.id && bag.status === "packed_clean") {
    return note(state, user, `${set.id} is already in ${bag.id}. The driver can load it.`, clientEventId);
  }
  if (set.status !== "ready_unallocated") {
    return deny(state, user, "STATE_CONFLICT", "Scan a ready set that is not already in a bag.", clientEventId);
  }
  const bagBlock = cleanBagBlock(bag);
  if (bagBlock) return deny(state, user, bagBlock.code, bagBlock.message, clientEventId);
  const next = updateBag(updateSet(state, { ...set, status: "packed_in_bag", version: set.version + 1 }), {
    ...bag,
    status: "packed_clean",
    cargoSetId: set.id,
    cargoType: "clean_set",
    visitId: null,
    version: bag.version + 1,
  });
  return save(next, user, `${set.id} is in ${bag.id}. It is ready for delivery and the driver can load it.`, clientEventId);
}

export function assignCollectionBag(state: SandboxState, user: StaffUser, visitId: string, bagRaw: string): Outcome {
  if (user.role !== "warehouse") {
    return deny(state, user, "NOT_AUTHORISED", "Warehouse staff assign a collection bag.");
  }
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.");
  if (visit.deliveryRequired || !visit.collectionRequired || !visit.expectedReturnSetId) {
    return deny(state, user, "STATE_CONFLICT", "An empty collection bag is only for a final pickup.");
  }
  if (visit.bagId) return deny(state, user, "STATE_CONFLICT", "This visit already has a bag.");
  const parsed = parseQr(bagRaw);
  if (!parsed.ok || parsed.kind !== "BAG") return deny(state, user, "WRONG_QR_TYPE", "Scan a BAG tag.");
  const bag = state.bags.find((entry) => entry.id === parsed.id);
  if (!bag) return deny(state, user, "UNKNOWN_QR", "That bag is not in the sandbox.");
  const bagBlock = cleanBagBlock(bag);
  if (bagBlock) return deny(state, user, bagBlock.code, bagBlock.message);
  const next = updateVisit(
    updateBag(state, {
      ...bag,
      cargoType: "empty_collection",
      cargoSetId: null,
      visitId: visit.id,
      version: bag.version + 1,
    }),
    { ...visit, bagId: bag.id },
  );
  return save(next, user, `${bag.id} is assigned empty for the pickup on ${visit.id}. No fresh set is packed.`);
}

export function loadBag(state: SandboxState, user: StaffUser, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "driver") {
    return deny(state, user, "NOT_AUTHORISED", "The driver scans bags onto the van.", clientEventId);
  }
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "BAG") return deny(state, user, "WRONG_QR_TYPE", "Scan a BAG tag to load it.", clientEventId);
  const bag = state.bags.find((entry) => entry.id === parsed.id);
  if (!bag) return deny(state, user, "UNKNOWN_QR", "That bag is not in the sandbox.", clientEventId);
  if (!bag.visitId) {
    if (bag.status === "loaded_outbound") return note(state, user, `${bag.id} is already on the van.`, clientEventId);
    if (!(bag.cargoType === "clean_set" && bag.status === "packed_clean" && bag.cargoSetId)) {
      return deny(state, user, "STATE_CONFLICT", "This bag is not ready to load. Pack a set into it first.", clientEventId);
    }
    const set = state.sets.find((entry) => entry.id === bag.cargoSetId);
    if (!set) return deny(state, user, "STATE_CONFLICT", "The packed set is missing.", clientEventId);
    let next = updateBag(state, { ...bag, status: "loaded_outbound", version: bag.version + 1 });
    next = updateSet(next, { ...set, status: "loaded", version: set.version + 1 });
    next = withMembers(next, set.memberIds, (item) => ({ ...item, status: "in_transit_clean", custody: "vehicle" }));
    return save(next, user, `${bag.id} is on the van with ${set.id}. It is not allocated to a customer yet.`, clientEventId);
  }
  const visit = findVisit(state, bag.visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "This bag is not on your route.", clientEventId);
  if (user.role === "driver" && user.teamId !== visit.teamId) {
    return deny(state, user, "WRONG_VISIT", "This bag is not on your route.", clientEventId);
  }
  if (bag.status === "loaded_outbound" || bag.status === "at_visit" || bag.status === "carrying_dirty_expected") {
    return note(state, user, `${bag.id} is already loaded for ${visit.id}.`, clientEventId);
  }
  const clean = bag.cargoType === "clean_set" && bag.status === "packed_clean";
  const emptyPickup = bag.cargoType === "empty_collection";
  if (!clean && !emptyPickup) {
    return deny(state, user, "STATE_CONFLICT", "Only a packed clean bag, or an empty collection bag, can be loaded.", clientEventId);
  }
  let next = updateBag(state, { ...bag, status: "loaded_outbound", version: bag.version + 1 });
  if (clean && bag.cargoSetId) {
    const set = next.sets.find((entry) => entry.id === bag.cargoSetId);
    if (!set) return deny(state, user, "STATE_CONFLICT", "The packed set is missing.", clientEventId);
    next = updateSet(next, { ...set, status: "loaded", version: set.version + 1 });
    next = withMembers(next, set.memberIds, (item) => ({ ...item, status: "in_transit_clean", custody: "vehicle" }));
  }
  return save(next, user, `${bag.id} is on ${visit.vehicleId} for ${visit.id}.`, clientEventId);
}

export function departRoute(state: SandboxState, user: StaffUser): Outcome {
  if (user.role !== "driver") return deny(state, user, "NOT_AUTHORISED", "The driver marks the van as left.");
  const mine = state.visits.filter((visit) => visit.teamId === user.teamId && visit.status === "assigned");
  const waiting = mine.filter((visit) => {
    if (!visit.bagId) return true;
    const bag = state.bags.find((entry) => entry.id === visit.bagId);
    return !bag || (bag.status !== "loaded_outbound" && bag.status !== "at_visit");
  });
  if (waiting.length > 0) {
    return deny(state, user, "INCOMPLETE_MANIFEST", "Every visit on this route needs a loaded bag before the van leaves.");
  }
  return note(state, user, "Every bag for today's visits is on the vehicle.");
}

export function arrive(state: SandboxState, user: StaffUser, visitId: string, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.", clientEventId);
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock, clientEventId);
  if (visit.status === "completed" || visit.status === "failed" || visit.status === "partially_completed") {
    return deny(state, user, "VISIT_ALREADY_COMPLETED", "This visit is already closed.", clientEventId);
  }
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "BAG") return deny(state, user, "WRONG_QR_TYPE", "Scan the BAG for this visit.", clientEventId);
  if (!visit.bagId || parsed.id !== visit.bagId) {
    return deny(state, user, "WRONG_VISIT", "This is not the bag for this visit.", clientEventId);
  }
  const bag = state.bags.find((entry) => entry.id === visit.bagId);
  if (!bag) return deny(state, user, "STATE_CONFLICT", "The bag for this visit is missing.", clientEventId);
  if (visit.arrived && bag.status === "at_visit") return note(state, user, `Arrival is already recorded for ${visit.id}.`, clientEventId);
  if (bag.status !== "loaded_outbound") {
    return deny(state, user, "STATE_CONFLICT", "Load this bag onto the vehicle before arrival.", clientEventId);
  }
  let next = updateBag(updateVisit(state, { ...visit, arrived: true, status: "in_progress" }), {
    ...bag,
    status: "at_visit",
    version: bag.version + 1,
  });
  if (bag.cargoSetId) {
    const set = next.sets.find((entry) => entry.id === bag.cargoSetId);
    if (set && set.status === "loaded") next = updateSet(next, { ...set, status: "at_visit", version: set.version + 1 });
  }
  return save(next, user, `Arrived for ${visit.id} with ${bag.id}. The fresh set is not delivered yet.`, clientEventId);
}

export function installSet(state: SandboxState, user: StaffUser, visitId: string, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.", clientEventId);
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock, clientEventId);
  if (!visit.deliveryRequired) return deny(state, user, "STATE_CONFLICT", "This visit has no fresh set to deliver.", clientEventId);
  if (visit.deliveryStatus === "success") return note(state, user, "The fresh set is already delivered. Collection is unchanged.", clientEventId);
  if (visit.deliveryStatus === "failed") return deny(state, user, "STATE_CONFLICT", "Delivery was already recorded as failed.", clientEventId);
  if (!visit.arrived) return deny(state, user, "STATE_CONFLICT", "Scan the delivery bag before marking the set delivered.", clientEventId);
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "SET") {
    return deny(state, user, "WRONG_QR_TYPE", "Scan the fresh SET to mark it delivered.", clientEventId);
  }
  if (parsed.id !== visit.outboundSetId) {
    return deny(state, user, "WRONG_VISIT", `Scan ${visit.outboundSetId}.`, clientEventId);
  }
  const set = state.sets.find((entry) => entry.id === visit.outboundSetId);
  const bag = state.bags.find((entry) => entry.id === visit.bagId);
  if (!set || !bag || bag.cargoSetId !== set.id || set.status !== "at_visit") {
    return deny(state, user, "STATE_CONFLICT", "The fresh set is not at this visit.");
  }
  let next = withMembers(state, set.memberIds, (item) => ({
    ...item,
    status: "with_customer_inferred",
    custody: "with_customer",
    verification: "inferred",
  }));
  next = updateSet(next, {
    ...set,
    status: "installed_at_customer",
    customerLabel: visit.customerLabel,
    version: set.version + 1,
  });
  const emptyBag = visit.collectionRequired
    ? { ...bag, status: "at_visit" as const, cargoSetId: null, cargoType: "none" as const, version: bag.version + 1 }
    : { ...bag, status: "returning_empty" as const, cargoSetId: null, cargoType: "none" as const, version: bag.version + 1 };
  next = updateBag(next, emptyBag);
  next = updateVisit(next, { ...visit, deliveryStatus: "success", status: "in_progress" });
  const tail = visit.collectionRequired
    ? ` Put the old set into ${bag.id}. Pieces are counted at the warehouse.`
    : " There is no old set to collect.";
  return save(next, user, `${set.id} is delivered. The bag is empty.${tail}`, clientEventId);
}

export function collectSet(state: SandboxState, user: StaffUser, visitId: string, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.", clientEventId);
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock, clientEventId);
  if (!visit.collectionRequired || !visit.expectedReturnSetId) {
    return deny(state, user, "STATE_CONFLICT", "This visit has no previous set to collect.", clientEventId);
  }
  if (visit.collectionStatus === "success") {
    return note(state, user, "Collection is already recorded. Delivery was not changed.", clientEventId);
  }
  if (visit.collectionStatus === "failed") return deny(state, user, "STATE_CONFLICT", "Collection was already recorded as failed.", clientEventId);
  if (!visit.arrived) return deny(state, user, "STATE_CONFLICT", "Scan the arrival bag first.", clientEventId);
  if (visit.deliveryRequired && visit.deliveryStatus === "pending") {
    return deny(state, user, "STATE_CONFLICT", "Install the fresh linen, or record that delivery failed, before collecting.", clientEventId);
  }
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "BAG") return deny(state, user, "WRONG_QR_TYPE", "Scan the BAG that now holds the dirty linen.", clientEventId);
  if (parsed.id !== visit.bagId) return deny(state, user, "WRONG_VISIT", "This is not the bag for this visit.", clientEventId);
  const bag = state.bags.find((entry) => entry.id === visit.bagId);
  const previous = state.sets.find((entry) => entry.id === visit.expectedReturnSetId);
  if (!bag || !previous || previous.status !== "installed_at_customer") {
    return deny(state, user, "STATE_CONFLICT", "The previous set is not with the customer.", clientEventId);
  }
  let next = state;
  if (bag.cargoType === "clean_set" && bag.cargoSetId) {
    const fresh = next.sets.find((entry) => entry.id === bag.cargoSetId);
    if (fresh && fresh.status !== "installed_at_customer") {
      next = updateSet(next, { ...fresh, status: "exception", version: fresh.version + 1 });
    }
  }
  next = withMembers(next, previous.memberIds, (item) => ({
    ...item,
    status: "expected_dirty_return",
    custody: "return_unverified",
    verification: "inferred",
  }));
  next = updateSet(next, { ...previous, status: "dirty_collected_unverified", version: previous.version + 1 });
  next = updateBag(next, {
    ...bag,
    status: "carrying_dirty_expected",
    cargoSetId: previous.id,
    cargoType: "expected_dirty_return",
    version: bag.version + 1,
  });
  next = updateVisit(next, { ...visit, collectionStatus: "success", status: "in_progress" });
  const freshNote = visit.outboundSetId ? ` ${visit.outboundSetId} stays delivered.` : "";
  return save(
    next,
    user,
    `${previous.id} is in ${bag.id} for return to the warehouse. Its pieces are not counted yet.${freshNote}`,
    clientEventId,
  );
}

export function failAccess(state: SandboxState, user: StaffUser, visitId: string): Outcome {
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.");
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock);
  if (visit.deliveryStatus === "success" || visit.collectionStatus === "success") {
    return deny(state, user, "STATE_CONFLICT", "Part of this visit is already saved. Record the other outcome on its own.");
  }
  if (visit.status === "failed") return note(state, user, "No access is already recorded. Nothing was installed or collected.");
  const next = updateVisit(state, {
    ...visit,
    status: "failed",
    deliveryStatus: visit.deliveryRequired ? "failed" : visit.deliveryStatus,
    collectionStatus: visit.collectionRequired ? "failed" : visit.collectionStatus,
  });
  return save(next, user, `No access for ${visit.id}. The fresh set was not installed and nothing was collected.`);
}

export function failDelivery(state: SandboxState, user: StaffUser, visitId: string): Outcome {
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.");
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock);
  if (!visit.deliveryRequired) return deny(state, user, "STATE_CONFLICT", "This visit has no delivery.");
  if (!visit.arrived) return deny(state, user, "STATE_CONFLICT", "Scan the arrival bag first.");
  if (visit.deliveryStatus === "success") return deny(state, user, "STATE_CONFLICT", "Delivery is already marked installed.");
  if (visit.deliveryStatus === "failed") return note(state, user, "Delivery is already marked failed. Collection is unchanged.");
  const next = updateVisit(state, { ...visit, deliveryStatus: "failed", status: "in_progress" });
  return save(next, user, `Delivery failed for ${visit.id}. The fresh set is not installed. Collection is unchanged.`);
}

export function failCollection(state: SandboxState, user: StaffUser, visitId: string): Outcome {
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.");
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock);
  if (!visit.collectionRequired) return deny(state, user, "STATE_CONFLICT", "This visit has no collection.");
  if (visit.deliveryRequired && visit.deliveryStatus === "pending") {
    return deny(state, user, "STATE_CONFLICT", "Record delivery on its own before closing collection.");
  }
  if (visit.collectionStatus === "success") return deny(state, user, "STATE_CONFLICT", "Collection is already recorded.");
  if (visit.collectionStatus === "failed") return note(state, user, "Collection is already marked failed. The old set stays where it was.");
  let next = updateVisit(state, { ...visit, collectionStatus: "failed", status: "in_progress" });
  const bag = next.bags.find((entry) => entry.id === visit.bagId);
  if (bag && bag.cargoType === "none") {
    next = updateBag(next, { ...bag, status: "returning_empty", version: bag.version + 1 });
  }
  return save(next, user, `Collection failed for ${visit.id}. The previous set was not collected.`);
}

export function completeVisit(state: SandboxState, user: StaffUser, visitId: string): Outcome {
  const visit = findVisit(state, visitId);
  if (!visit) return deny(state, user, "WRONG_VISIT", "That visit is not in the sandbox.");
  const roleBlock = teamRole(user, visit, ["maid"]);
  if (roleBlock) return deny(state, user, "NOT_AUTHORISED", roleBlock);
  if (visit.status === "completed" || visit.status === "partially_completed" || visit.status === "failed") {
    return note(state, user, "This visit is already closed.");
  }
  const deliveryOpen = visit.deliveryRequired && visit.deliveryStatus === "pending";
  const collectionOpen = visit.collectionRequired && visit.collectionStatus === "pending";
  if (deliveryOpen || collectionOpen) {
    return deny(state, user, "INCOMPLETE_MANIFEST", "Delivery and collection are still separate. Finish each one first.");
  }
  const deliveryOk = !visit.deliveryRequired || visit.deliveryStatus === "success";
  const collectionOk = !visit.collectionRequired || visit.collectionStatus === "success";
  const status = deliveryOk && collectionOk ? "completed" : deliveryOk || collectionOk ? "partially_completed" : "failed";
  let next = updateVisit(state, { ...visit, status });
  const bag = next.bags.find((entry) => entry.id === visit.bagId);
  if (bag && bag.status === "at_visit" && bag.cargoType === "none") {
    next = updateBag(next, { ...bag, status: "returning_empty", version: bag.version + 1 });
  }
  const delivery = visit.deliveryRequired ? outcomeLabel("delivery", visit.deliveryStatus) : "Not this visit";
  const collection = visit.collectionRequired ? outcomeLabel("collection", visit.collectionStatus) : "Not this visit";
  return save(next, user, `${visit.id} is closed. Delivery: ${delivery}. Collection: ${collection}.`);
}

export function receiveBag(state: SandboxState, user: StaffUser, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") {
    return deny(state, user, "NOT_AUTHORISED", "Warehouse staff scan bags back in.", clientEventId);
  }
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "BAG") return deny(state, user, "WRONG_QR_TYPE", "Scan a returned BAG.", clientEventId);
  const bag = state.bags.find((entry) => entry.id === parsed.id);
  if (!bag) return deny(state, user, "UNKNOWN_QR", "That bag is not in the sandbox.", clientEventId);
  if (bag.cargoType === "expected_dirty_return" && bag.cargoSetId) {
    const existing = state.intakes.find((intake) => intake.bagId === bag.id && intake.status === "open");
    if (existing || bag.status === "received_dirty") {
      return note(state, user, `${bag.id} is already at the warehouse. Scan each piece before counting it.`, clientEventId);
    }
    const set = state.sets.find((entry) => entry.id === bag.cargoSetId);
    if (!set) return deny(state, user, "STATE_CONFLICT", "The expected set on this bag is missing.", clientEventId);
    const intakeId = `RET-${String(state.nextIntake).padStart(6, "0")}`;
    const next: SandboxState = {
      ...updateBag(updateSet(state, { ...set, status: "bag_returned", version: set.version + 1 }), {
        ...bag,
        status: "received_dirty",
        version: bag.version + 1,
      }),
      nextIntake: state.nextIntake + 1,
      intakes: [
        ...state.intakes,
        {
          id: intakeId,
          bagId: bag.id,
          visitId: bag.visitId ?? "",
          expectedSetId: set.id,
          expectedItemIds: [...set.memberIds],
          scannedItemIds: [],
          unexpectedItemIds: [],
          damagedItemIds: [],
          status: "open",
        },
      ],
    };
    return save(next, user, `${bag.id} arrived. None of the ${set.memberIds.length} expected pieces were marked received.`, clientEventId);
  }
  if (bag.status === "returning_empty" || bag.status === "received_empty") {
    const next = updateBag(state, {
      ...bag,
      status: "sanitisation_required",
      cargoSetId: null,
      cargoType: "none",
      version: bag.version + 1,
    });
    return save(next, user, `${bag.id} came back empty. Sanitise it before the next clean load.`, clientEventId);
  }
  if (bag.cargoType === "clean_set" && bag.cargoSetId && bag.status !== "empty_available_sanitised") {
    const owner = bag.visitId ? findVisit(state, bag.visitId) : undefined;
    const broughtBack = owner && (owner.status === "failed" || owner.deliveryStatus === "failed");
    const set = state.sets.find((entry) => entry.id === bag.cargoSetId);
    if (broughtBack && set && set.status !== "installed_at_customer") {
      const next = withMembers(
        updateBag(updateSet(state, { ...set, status: "packed_in_bag", version: set.version + 1 }), {
          ...bag,
          status: "packed_clean",
          version: bag.version + 1,
        }),
        set.memberIds,
        (item) => ({ ...item, status: "packed_in_set", custody: "warehouse_laundry_site", verification: "verified" }),
      );
      return save(next, user, `${set.id} is back at the warehouse and was not installed.`, clientEventId);
    }
  }
  return deny(state, user, "STATE_CONFLICT", "This bag is not waiting to be received.", clientEventId);
}

export function receiveUninstalledSet(state: SandboxState, user: StaffUser, raw: string): Outcome {
  if (user.role !== "warehouse") {
    return deny(state, user, "NOT_AUTHORISED", "Warehouse staff accept an uninstalled set back into clean storage.");
  }
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "SET") return deny(state, user, "WRONG_QR_TYPE", "Scan the SET tag.");
  const set = state.sets.find((entry) => entry.id === parsed.id);
  if (!set || set.status !== "exception") {
    return deny(state, user, "STATE_CONFLICT", "Only an uninstalled set that came back from a failed delivery can be restocked here.");
  }
  const next = withMembers(updateSet(state, { ...set, status: "ready_unallocated", visitId: null, customerLabel: null, version: set.version + 1 }), set.memberIds, (item) => ({
    ...item,
    status: "packed_in_set",
    custody: "warehouse_laundry_site",
    verification: "verified",
  }));
  return save(next, user, `${set.id} is ready again. It has no bag and no customer.`);
}

export function scanReturnItem(
  state: SandboxState,
  user: StaffUser,
  intakeId: string,
  raw: string,
  damaged: boolean,
  clientEventId?: string,
): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff scan dirty pieces.", clientEventId);
  const intake = state.intakes.find((entry) => entry.id === intakeId);
  if (!intake || intake.status !== "open") return deny(state, user, "STATE_CONFLICT", "Open a returned bag before scanning pieces.", clientEventId);
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "ITEM") return deny(state, user, "WRONG_QR_TYPE", "Scan an ITEM tag.", clientEventId);
  const item = state.items.find((entry) => entry.id === parsed.id);
  if (!item) return deny(state, user, "UNKNOWN_QR", "This tag is not in the sandbox.", clientEventId);
  if (intake.scannedItemIds.includes(item.id)) {
    return deny(state, user, "ALREADY_SCANNED", `${item.id} is already counted in this return.`, clientEventId);
  }
  if (!intake.expectedItemIds.includes(item.id)) {
    const exceptionId = `EX-${String(state.nextException).padStart(6, "0")}`;
    const next: SandboxState = {
      ...state,
      nextException: state.nextException + 1,
      intakes: state.intakes.map((entry) =>
        entry.id === intake.id ? { ...entry, unexpectedItemIds: [...entry.unexpectedItemIds, item.id] } : entry,
      ),
      exceptions: [
        ...state.exceptions,
        {
          id: exceptionId,
          type: "unexpected_item",
          message: `${item.id} is not part of ${intake.expectedSetId}. It was not added to the return.`,
          itemId: item.id,
          setId: intake.expectedSetId,
          bagId: intake.bagId,
          visitId: intake.visitId,
        },
      ],
    };
    return denyTracked(next, user, "UNEXPECTED_ITEM", `${item.id} is not part of the expected set. It was not added to the return.`, clientEventId);
  }
  const status = damaged ? "quarantined" : "dirty_received_verified";
  let next = withMembers(state, [item.id], (entry) => ({
    ...entry,
    status,
    custody: "warehouse_laundry_site",
    verification: "verified",
  }));
  next = {
    ...next,
    sets: next.sets.map((set) =>
      set.id === intake.expectedSetId && set.status === "bag_returned"
        ? { ...set, status: "reconciling", version: set.version + 1 }
        : set,
    ),
    intakes: next.intakes.map((entry) =>
      entry.id === intake.id
        ? {
            ...entry,
            scannedItemIds: [...entry.scannedItemIds, item.id],
            damagedItemIds: damaged ? [...entry.damagedItemIds, item.id] : entry.damagedItemIds,
          }
        : entry,
    ),
  };
  if (damaged) {
    next = addException(next, {
      type: "damaged_item",
      message: `${item.id} was scanned dirty and marked damaged. It stays out of clean stock.`,
      itemId: item.id,
      setId: intake.expectedSetId,
      bagId: intake.bagId,
      visitId: intake.visitId,
    });
  }
  const counted = intake.scannedItemIds.length + 1;
  return save(
    next,
    user,
    damaged
      ? `${item.id} is received and quarantined. ${counted} of ${intake.expectedItemIds.length} expected pieces scanned.`
      : `${item.id} is received dirty. ${counted} of ${intake.expectedItemIds.length} expected pieces scanned.`,
    clientEventId,
  );
}

export function finaliseIntake(state: SandboxState, user: StaffUser, intakeId: string): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff finish a return.");
  const intake = state.intakes.find((entry) => entry.id === intakeId);
  if (!intake || intake.status !== "open") return deny(state, user, "STATE_CONFLICT", "That return is not open.");
  const missing = intake.expectedItemIds.filter((id) => !intake.scannedItemIds.includes(id));
  let next = withMembers(state, missing, (item) => ({
    ...item,
    status: "missing_pending_investigation",
  }));
  const washed = intake.scannedItemIds.filter((id) => !intake.damagedItemIds.includes(id));
  next = withMembers(next, washed, (item) => ({ ...item, status: "in_laundry" }));
  for (const itemId of missing) {
    next = addException(next, {
      type: "missing_item",
      message: `Missing ${itemId} from ${intake.expectedSetId}. It was not marked returned.`,
      itemId,
      setId: intake.expectedSetId,
      bagId: intake.bagId,
      visitId: intake.visitId,
    });
  }
  const needsReview = missing.length > 0 || intake.damagedItemIds.length > 0 || intake.unexpectedItemIds.length > 0;
  next = {
    ...next,
    intakes: next.intakes.map((entry) => (entry.id === intake.id ? { ...entry, status: "closed" } : entry)),
    sets: next.sets.map((set) =>
      set.id === intake.expectedSetId
        ? { ...set, status: needsReview ? "exception" : "closed", version: set.version + 1 }
        : set,
    ),
  };
  const summary = missing.length
    ? `Missing ${missing.join(", ")}. Those pieces were not marked returned.`
    : "Every expected piece was scanned.";
  return save(next, user, `${intake.expectedSetId} reconciliation finished. ${summary}`);
}

export function startBatch(state: SandboxState, user: StaffUser): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff open a wash batch.");
  const already = new Set(state.batches.flatMap((batch) => batch.itemIds));
  const waiting = state.items.filter((item) => item.status === "in_laundry" && !already.has(item.id)).map((item) => item.id);
  if (waiting.length === 0) return deny(state, user, "STATE_CONFLICT", "No reconciled pieces are waiting for a wash batch.");
  const id = `WASH-${String(state.nextBatch).padStart(5, "0")}`;
  const next: SandboxState = {
    ...state,
    nextBatch: state.nextBatch + 1,
    batches: [...state.batches, { id, itemIds: waiting, status: "open" }],
  };
  return save(next, user, `${id} holds ${waiting.length} scanned pieces. A piece leaves the batch only when it is scanned clean, or stays out if it was never scanned in.`);
}

export function releaseCleanItem(state: SandboxState, user: StaffUser, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff scan a piece clean.", clientEventId);
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "ITEM") return deny(state, user, "WRONG_QR_TYPE", "Scan an ITEM tag.", clientEventId);
  const item = state.items.find((entry) => entry.id === parsed.id);
  if (!item) return deny(state, user, "UNKNOWN_QR", "This tag is not in the sandbox.", clientEventId);
  if (item.status === "missing_pending_investigation") {
    return deny(state, user, "STATE_CONFLICT", `${item.id} is missing. A finished wash does not make it clean.`, clientEventId);
  }
  if (item.status === "quarantined") {
    return deny(state, user, "STATE_CONFLICT", `${item.id} is quarantined and cannot be released.`, clientEventId);
  }
  const batch = state.batches.find((entry) => entry.status === "open" && entry.itemIds.includes(item.id));
  if (item.status !== "in_laundry" || !batch) {
    return deny(state, user, "STATE_CONFLICT", "Scan this piece at clean QC. A finished wash does not release it.", clientEventId);
  }
  let next = withMembers(state, [item.id], (entry) => ({
    ...entry,
    status: "clean_available",
    setId: null,
    custody: "warehouse_laundry_site",
    verification: "verified",
  }));
  const stillWashing = batch.itemIds.some((id) => next.items.find((entry) => entry.id === id)?.status === "in_laundry");
  next = {
    ...next,
    batches: next.batches.map((entry) => (entry.id === batch.id ? { ...entry, status: stillWashing ? "open" : "closed" } : entry)),
  };
  return save(next, user, `${item.id} is clean and available. It is not in a set.`, clientEventId);
}

export function quarantineItem(state: SandboxState, user: StaffUser, raw: string): Outcome {
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff mark a piece damaged.");
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "ITEM") return deny(state, user, "WRONG_QR_TYPE", "Scan an ITEM tag.");
  const item = state.items.find((entry) => entry.id === parsed.id);
  if (!item) return deny(state, user, "UNKNOWN_QR", "This tag is not in the sandbox.");
  if (item.status === "missing_pending_investigation") {
    return deny(state, user, "STATE_CONFLICT", "A missing piece cannot be quarantined into clean stock.");
  }
  if (item.status !== "in_laundry" && item.status !== "clean_available" && item.status !== "dirty_received_verified") {
    return deny(state, user, "STATE_CONFLICT", "This piece is not in laundry QC.");
  }
  const next = withMembers(state, [item.id], (entry) => ({ ...entry, status: "quarantined", setId: null }));
  return save(next, user, `${item.id} is quarantined and cannot be packed.`);
}

export function sanitiseBag(state: SandboxState, user: StaffUser, raw: string, clientEventId?: string): Outcome {
  const replayed = replay(state, clientEventId);
  if (replayed) return replayed;
  if (user.role !== "warehouse") return deny(state, user, "NOT_AUTHORISED", "Warehouse staff record bag sanitation.", clientEventId);
  const parsed = parseQr(raw);
  if (!parsed.ok || parsed.kind !== "BAG") return deny(state, user, "WRONG_QR_TYPE", "Scan a BAG tag.", clientEventId);
  const bag = state.bags.find((entry) => entry.id === parsed.id);
  if (!bag) return deny(state, user, "UNKNOWN_QR", "That bag is not in the sandbox.", clientEventId);
  if (bag.status === "empty_available_sanitised" && bag.cargoType === "none" && !bag.visitId) {
    return note(state, user, `${bag.id} is already sanitised and empty.`, clientEventId);
  }
  const openIntake = state.intakes.find((intake) => intake.bagId === bag.id && intake.status === "open");
  if (bag.status === "received_dirty" && openIntake) {
    return deny(state, user, "STATE_CONFLICT", "Reconcile the linen before sanitising this bag.", clientEventId);
  }
  const allowed = bag.status === "sanitisation_required" || bag.status === "received_empty" || bag.status === "received_dirty";
  if (!allowed) return deny(state, user, "STATE_CONFLICT", "This bag is not waiting for sanitation.", clientEventId);
  const next = updateBag(state, {
    ...bag,
    status: "empty_available_sanitised",
    cargoSetId: null,
    cargoType: "none",
    visitId: null,
    version: bag.version + 1,
  });
  return save(next, user, `${bag.id} is sanitised and can carry a clean set.`, clientEventId);
}

function enoughLoose(state: SandboxState, size: BedSize): boolean {
  const loose = state.items.filter((item) => item.status === "clean_available" && item.size === size && !item.setId);
  return KING_LINES.every((line) => loose.filter((item) => item.category === line.category).length >= line.count);
}

function categoriesOf(state: SandboxState, ids: string[]): string[] {
  return ids.map((id) => state.items.find((item) => item.id === id)?.category ?? "");
}

function heldByActiveSet(state: SandboxState, item: InventoryItem): boolean {
  if (!item.setId) return false;
  const set = state.sets.find((entry) => entry.id === item.setId);
  return Boolean(set && ACTIVE_SET.has(set.status));
}

function cleanBagBlock(bag: SandboxState["bags"][number]): { code: ActionError; message: string } | null {
  if (bag.status === "sanitisation_required" || bag.status === "received_dirty" || bag.status === "received_empty") {
    return { code: "BAG_NOT_SANITISED", message: "This bag has not been sanitised. Choose another clean bag." };
  }
  if (bag.status !== "empty_available_sanitised" || bag.cargoType !== "none" || bag.visitId || bag.cargoSetId) {
    return { code: "BAG_NOT_AVAILABLE", message: "This bag is already carrying linen or is assigned. Choose an empty bag." };
  }
  return null;
}

function teamRole(user: StaffUser, visit: ServiceVisit, roles: Role[]): string | null {
  if (!roles.includes(user.role)) return "You cannot do that from this role.";
  if (user.teamId !== visit.teamId) return "This visit is not assigned to you.";
  return null;
}

function findVisit(state: SandboxState, visitId: string): ServiceVisit | undefined {
  return state.visits.find((visit) => visit.id === visitId);
}

function updateSet(state: SandboxState, set: SandboxState["sets"][number]): SandboxState {
  return { ...state, sets: state.sets.map((entry) => (entry.id === set.id ? set : entry)) };
}

function updateBag(state: SandboxState, bag: SandboxState["bags"][number]): SandboxState {
  return { ...state, bags: state.bags.map((entry) => (entry.id === bag.id ? bag : entry)) };
}

function updateVisit(state: SandboxState, visit: ServiceVisit): SandboxState {
  return { ...state, visits: state.visits.map((entry) => (entry.id === visit.id ? visit : entry)) };
}

function withMembers(state: SandboxState, ids: string[], patch: (item: InventoryItem) => InventoryItem): SandboxState {
  const wanted = new Set(ids);
  return { ...state, items: state.items.map((item) => (wanted.has(item.id) ? patch(item) : item)) };
}

function addException(
  state: SandboxState,
  body: Omit<SandboxState["exceptions"][number], "id">,
): SandboxState {
  return {
    ...state,
    nextException: state.nextException + 1,
    exceptions: [...state.exceptions, { ...body, id: `EX-${String(state.nextException).padStart(6, "0")}` }],
  };
}

function replay(state: SandboxState, clientEventId?: string): Outcome | null {
  if (!clientEventId || !state.applied[clientEventId]) return null;
  return { state, response: state.applied[clientEventId] };
}

function save(state: SandboxState, user: StaffUser, message: string, clientEventId?: string): Outcome {
  return finish(state, user, clientEventId, { result: "applied", message, inventoryChanged: true });
}

function note(state: SandboxState, user: StaffUser, message: string, clientEventId?: string): Outcome {
  return finish(state, user, clientEventId, { result: "applied", message, inventoryChanged: false });
}

function deny(state: SandboxState, user: StaffUser, errorCode: ActionError, message: string, clientEventId?: string): Outcome {
  return finish(state, user, clientEventId, { result: "rejected", errorCode, message, inventoryChanged: false });
}

function denyTracked(state: SandboxState, user: StaffUser, errorCode: ActionError, message: string, clientEventId?: string): Outcome {
  return finish(state, user, clientEventId, { result: "rejected", errorCode, message, inventoryChanged: true });
}

function finish(state: SandboxState, user: StaffUser, clientEventId: string | undefined, response: ActionResponse): Outcome {
  const logged = record(state, user, response.result === "applied" ? "saved" : "blocked", response.message, null, response.inventoryChanged);
  if (!clientEventId) return { state: logged, response };
  return { state: { ...logged, applied: { ...logged.applied, [clientEventId]: response } }, response };
}
