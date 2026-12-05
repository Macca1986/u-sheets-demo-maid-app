import assert from "node:assert/strict";
import test from "node:test";
import { presentVisit, workQueue } from "./mockServer.ts";
import {
  addItemToDraft,
  arrive,
  assignBag,
  assignCollectionBag,
  collectSet,
  completeVisit,
  failAccess,
  departRoute,
  failCollection,
  finaliseIntake,
  finaliseSet,
  installSet,
  loadBag,
  packReadySet,
  receiveBag,
  releaseCleanItem,
  releaseReservation,
  reserveSet,
  sanitiseBag,
  scanReturnItem,
  startAssembly,
  startBatch,
} from "./operations.ts";
import { createSeed } from "./seed.ts";
import type { SandboxState, StaffUser } from "../domain/types.ts";

const SARAH = "VIS-2026-000123";
const NOOR = "VIS-2026-000124";
const LINA = "VIS-2026-000125";
const LOOSE = ["ITM-000201", "ITM-000202", "ITM-000203", "ITM-000204", "ITM-000205", "ITM-000206", "ITM-000207"];

function user(id: string): StaffUser {
  const found = createSeed().staff.find((person) => person.id === id);
  if (!found) throw new Error(id);
  return found;
}

const warehouse = user("staff-warehouse");
const driver = user("staff-driver");
const maid = user("staff-maid");

function item(state: SandboxState, id: string) {
  const found = state.items.find((entry) => entry.id === id);
  if (!found) throw new Error(id);
  return found;
}

function setOf(state: SandboxState, id: string) {
  const found = state.sets.find((entry) => entry.id === id);
  if (!found) throw new Error(id);
  return found;
}

function bagOf(state: SandboxState, id: string) {
  const found = state.bags.find((entry) => entry.id === id);
  if (!found) throw new Error(id);
  return found;
}

function visitOf(state: SandboxState, id: string) {
  const found = state.visits.find((entry) => entry.id === id);
  if (!found) throw new Error(id);
  return found;
}

function assembleKing(state: SandboxState): SandboxState {
  let next = startAssembly(state, warehouse).state;
  for (const id of LOOSE) {
    const outcome = addItemToDraft(next, warehouse, `US1:ITEM:${id}`);
    assert.equal(outcome.response.result, "applied", outcome.response.message);
    next = outcome.state;
  }
  const closed = finaliseSet(next, warehouse);
  assert.equal(closed.response.result, "applied");
  return closed.state;
}

function packSarah(state: SandboxState): SandboxState {
  let next = reserveSet(state, warehouse, SARAH, "SET-00287").state;
  next = assignBag(next, warehouse, SARAH, "US1:SET:SET-00287", "US1:BAG:BAG-0002").state;
  return loadBag(next, driver, "US1:BAG:BAG-0002").state;
}

test("a king set closes ready, with no bag and no customer", () => {
  const state = assembleKing(createSeed());
  const created = state.sets.find((set) => set.id === "SET-00901");
  assert.ok(created);
  assert.equal(created.status, "ready_unallocated");
  assert.equal(created.visitId, null);
  assert.equal(created.customerLabel, null);
  assert.equal(created.memberIds.length, 7);
  assert.equal(state.bags.some((bag) => bag.cargoSetId === "SET-00901"), false);
  assert.equal(item(state, "ITM-000201").status, "packed_in_set");
});

test("assembly rejects the wrong piece, a duplicate, a quarantined piece, and a short set", () => {
  let state = startAssembly(createSeed(), warehouse).state;
  const queen = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000260");
  assert.equal(queen.response.errorCode, "INVALID_PACKAGE_CONTENTS");
  assert.equal(queen.state.items, state.items);
  const quarantined = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000251");
  assert.equal(quarantined.response.errorCode, "INVALID_PACKAGE_CONTENTS");
  const taken = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000101");
  assert.equal(taken.response.errorCode, "ITEM_ALREADY_ASSIGNED");
  const bag = addItemToDraft(state, warehouse, "US1:BAG:BAG-0002");
  assert.equal(bag.response.errorCode, "WRONG_QR_TYPE");
  state = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000201").state;
  const again = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000201", "other-scan");
  assert.equal(again.response.errorCode, "ALREADY_SCANNED");
  assert.equal(again.state.sets.find((set) => set.status === "assembling")?.memberIds.length, 1);
  const short = finaliseSet(state, warehouse);
  assert.equal(short.response.errorCode, "INVALID_PACKAGE_CONTENTS");
  assert.equal(short.state.sets.find((set) => set.status === "assembling")?.status, "assembling");
});

test("a fifth pillowcase does not fit, and a replayed scan does not add twice", () => {
  let state = startAssembly(createSeed(), warehouse).state;
  for (const id of LOOSE) state = addItemToDraft(state, warehouse, `US1:ITEM:${id}`).state;
  const extra = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000208");
  assert.equal(extra.response.errorCode, "INVALID_PACKAGE_CONTENTS");
  const draft = startAssembly(createSeed(), warehouse).state;
  const once = addItemToDraft(draft, warehouse, "US1:ITEM:ITM-000201", "scan-1");
  const twice = addItemToDraft(once.state, warehouse, "US1:ITEM:ITM-000201", "scan-1");
  assert.equal(twice.state, once.state);
  assert.equal(twice.response.inventoryChanged, true);
  assert.equal(once.state.sets.find((set) => set.status === "assembling")?.memberIds.length, 1);
});

test("one ready set can be reserved once, and a bag cannot be packed before that", () => {
  const state = createSeed();
  const early = assignBag(state, warehouse, SARAH, "US1:SET:SET-00287", "US1:BAG:BAG-0002");
  assert.equal(early.response.errorCode, "SET_NOT_RESERVED");
  assert.equal(early.state.bags, state.bags);
  const stale = reserveSet(state, warehouse, SARAH, "SET-00287", 99);
  assert.equal(stale.response.errorCode, "STATE_CONFLICT");
  assert.equal(stale.state.sets, state.sets);
  const first = reserveSet(state, warehouse, SARAH, "SET-00287");
  const second = reserveSet(first.state, warehouse, NOOR, "SET-00287");
  assert.equal(first.response.result, "applied");
  assert.equal(setOf(first.state, "SET-00287").status, "reserved_for_visit");
  assert.equal(state.bags.some((bag) => bag.cargoSetId === "SET-00287"), false);
  assert.equal(second.response.result, "rejected");
  assert.equal(visitOf(second.state, NOOR).outboundSetId, null);
  const dirtyBag = assignBag(first.state, warehouse, SARAH, "US1:SET:SET-00287", "US1:BAG:BAG-0003");
  assert.equal(dirtyBag.response.errorCode, "BAG_NOT_SANITISED");
  assert.match(dirtyBag.response.message, /sanitis/i);
  const packed = assignBag(first.state, warehouse, SARAH, "US1:SET:SET-00287", "US1:BAG:BAG-0002");
  assert.equal(bagOf(packed.state, "BAG-0002").status, "packed_clean");
  assert.equal(setOf(packed.state, "SET-00287").status, "packed_in_bag");
  const released = releaseReservation(first.state, warehouse, SARAH);
  assert.equal(setOf(released.state, "SET-00287").status, "ready_unallocated");
  assert.equal(visitOf(released.state, SARAH).outboundSetId, null);
});

test("the driver loads the right bag and cannot leave with an unpacked route", () => {
  const state = createSeed();
  assert.equal(loadBag(state, driver, "US1:BAG:BAG-0004").response.errorCode, "STATE_CONFLICT");
  const packed = packSarah(state);
  assert.equal(setOf(packed, "SET-00287").status, "loaded");
  assert.equal(item(packed, "ITM-000101").status, "in_transit_clean");
  assert.equal(item(packed, "ITM-000101").custody, "vehicle");
  const blocked = loadBag(packed, warehouse, "US1:BAG:BAG-0002");
  assert.equal(blocked.response.errorCode, "NOT_AUTHORISED");
  assert.equal(departRoute(packed, driver).response.errorCode, "INCOMPLETE_MANIFEST");
});

test("week 2 installs the fresh set and collects the old one without counting pieces", () => {
  let state = packSarah(createSeed());
  assert.equal(installSet(state, driver, SARAH, "US1:SET:SET-00287").response.errorCode, "NOT_AUTHORISED");
  assert.equal(installSet(state, maid, SARAH, "US1:SET:SET-00287").response.errorCode, "STATE_CONFLICT");
  state = arrive(state, maid, SARAH, "US1:BAG:BAG-0002").state;
  const wrong = installSet(state, maid, SARAH, "US1:BAG:BAG-0002");
  assert.equal(wrong.response.errorCode, "WRONG_QR_TYPE");
  assert.equal(visitOf(wrong.state, SARAH).deliveryStatus, "pending");
  const installed = installSet(state, maid, SARAH, "US1:SET:SET-00287");
  state = installed.state;
  assert.match(installed.response.message, /Put the old set into BAG-0002/);
  assert.equal(setOf(state, "SET-00287").status, "installed_at_customer");
  assert.equal(item(state, "ITM-000101").status, "with_customer_inferred");
  assert.equal(item(state, "ITM-000101").verification, "inferred");
  assert.equal(setOf(state, "SET-00261").status, "installed_at_customer");
  assert.equal(bagOf(state, "BAG-0002").cargoSetId, null);
  const collected = collectSet(state, maid, SARAH, "US1:BAG:BAG-0002");
  state = collected.state;
  assert.match(collected.response.message, /not counted/);
  assert.equal(visitOf(state, SARAH).deliveryStatus, "success");
  assert.equal(visitOf(state, SARAH).collectionStatus, "success");
  assert.equal(setOf(state, "SET-00287").status, "installed_at_customer");
  assert.equal(setOf(state, "SET-00261").status, "dirty_collected_unverified");
  assert.equal(bagOf(state, "BAG-0002").cargoSetId, "SET-00261");
  assert.equal(item(state, "ITM-000001").status, "expected_dirty_return");
  assert.notEqual(item(state, "ITM-000001").status, "dirty_received_verified");
  state = completeVisit(state, maid, SARAH).state;
  const received = receiveBag(state, warehouse, "US1:BAG:BAG-0002");
  state = received.state;
  assert.match(received.response.message, /None of the 7 expected pieces were marked received/);
  assert.equal(item(state, "ITM-000001").status, "expected_dirty_return");
  assert.equal(item(state, "ITM-000007").status, "expected_dirty_return");
  const earlyWash = sanitiseBag(state, warehouse, "US1:BAG:BAG-0003");
  assert.equal(earlyWash.response.result, "applied");
  const blockedWash = sanitiseBag(state, warehouse, "US1:BAG:BAG-0002");
  assert.match(blockedWash.response.message, /Reconcile/);
  for (const id of ["ITM-000001", "ITM-000002", "ITM-000003", "ITM-000004", "ITM-000005", "ITM-000006", "ITM-000007"]) {
    const scanned = scanReturnItem(state, warehouse, "RET-000001", `US1:ITEM:${id}`, false);
    assert.equal(scanned.response.result, "applied", scanned.response.message);
    state = scanned.state;
  }
  state = finaliseIntake(state, warehouse, "RET-000001").state;
  assert.equal(setOf(state, "SET-00261").status, "closed");
  assert.equal(item(state, "ITM-000001").status, "in_laundry");
  assert.equal(item(state, "ITM-000101").status, "with_customer_inferred");
  const washed = sanitiseBag(state, warehouse, "US1:BAG:BAG-0002");
  assert.equal(bagOf(washed.state, "BAG-0002").status, "empty_available_sanitised");
  assert.equal(bagOf(washed.state, "BAG-0002").cargoSetId, null);
});

test("a short return keeps the missing piece missing", () => {
  let state = packSarah(createSeed());
  state = arrive(state, maid, SARAH, "US1:BAG:BAG-0002").state;
  state = installSet(state, maid, SARAH, "US1:SET:SET-00287").state;
  state = collectSet(state, maid, SARAH, "US1:BAG:BAG-0002").state;
  state = receiveBag(state, warehouse, "US1:BAG:BAG-0002").state;
  const stranger = scanReturnItem(state, warehouse, "RET-000001", "US1:ITEM:ITM-000101", false);
  assert.equal(stranger.response.errorCode, "UNEXPECTED_ITEM");
  assert.equal(item(stranger.state, "ITM-000101").status, "with_customer_inferred");
  assert.equal(item(stranger.state, "ITM-000101").setId, "SET-00287");
  for (const id of ["ITM-000001", "ITM-000002", "ITM-000003", "ITM-000004", "ITM-000005", "ITM-000006"]) {
    state = scanReturnItem(state, warehouse, "RET-000001", `US1:ITEM:${id}`, false).state;
  }
  state = finaliseIntake(state, warehouse, "RET-000001").state;
  assert.equal(item(state, "ITM-000007").status, "missing_pending_investigation");
  assert.match(state.exceptions.map((entry) => entry.message).join(" "), /ITM-000007/);
  state = startBatch(state, warehouse).state;
  const skipped = releaseCleanItem(state, warehouse, "US1:ITEM:ITM-000007");
  assert.match(skipped.response.message, /missing/i);
  assert.equal(item(skipped.state, "ITM-000007").status, "missing_pending_investigation");
  const released = releaseCleanItem(state, warehouse, "US1:ITEM:ITM-000001");
  assert.equal(item(released.state, "ITM-000001").status, "clean_available");
  assert.equal(item(released.state, "ITM-000001").setId, null);
  assert.equal(setOf(released.state, "SET-00261").memberIds.includes("ITM-000001"), true);
});

test("delivery can succeed while collection fails", () => {
  let state = packSarah(createSeed());
  state = arrive(state, maid, SARAH, "US1:BAG:BAG-0002").state;
  state = installSet(state, maid, SARAH, "US1:SET:SET-00287").state;
  state = failCollection(state, maid, SARAH).state;
  assert.equal(visitOf(state, SARAH).deliveryStatus, "success");
  assert.equal(visitOf(state, SARAH).collectionStatus, "failed");
  assert.equal(setOf(state, "SET-00261").status, "installed_at_customer");
  assert.equal(item(state, "ITM-000001").status, "with_customer_inferred");
  assert.equal(bagOf(state, "BAG-0002").cargoType, "none");
  state = completeVisit(state, maid, SARAH).state;
  assert.equal(visitOf(state, SARAH).status, "partially_completed");
});

test("a first visit leaves the bag empty and a final visit collects without a fresh set", () => {
  let state = assembleKing(createSeed());
  state = reserveSet(state, warehouse, NOOR, "SET-00901").state;
  state = assignBag(state, warehouse, NOOR, "US1:SET:SET-00901", "US1:BAG:BAG-0004").state;
  state = loadBag(state, driver, "US1:BAG:BAG-0004").state;
  state = arrive(state, maid, NOOR, "US1:BAG:BAG-0004").state;
  state = installSet(state, maid, NOOR, "US1:SET:SET-00901").state;
  assert.equal(setOf(state, "SET-00901").customerLabel, "Noor");
  assert.equal(bagOf(state, "BAG-0004").status, "returning_empty");
  assert.equal(setOf(state, "SET-00261").status, "installed_at_customer");
  state = receiveBag(state, warehouse, "US1:BAG:BAG-0004").state;
  state = sanitiseBag(state, warehouse, "US1:BAG:BAG-0004").state;
  assert.equal(bagOf(state, "BAG-0004").status, "empty_available_sanitised");

  state = assignCollectionBag(state, warehouse, LINA, "US1:BAG:BAG-0005").state;
  assert.equal(visitOf(state, LINA).outboundSetId, null);
  state = loadBag(state, driver, "US1:BAG:BAG-0005").state;
  state = arrive(state, maid, LINA, "US1:BAG:BAG-0005").state;
  state = collectSet(state, maid, LINA, "US1:BAG:BAG-0005").state;
  assert.equal(visitOf(state, LINA).deliveryStatus, "not_required");
  assert.equal(visitOf(state, LINA).collectionStatus, "success");
  assert.equal(setOf(state, "SET-00310").status, "dirty_collected_unverified");
  assert.equal(item(state, "ITM-000301").status, "expected_dirty_return");
  assert.notEqual(item(state, "ITM-000301").status, "dirty_received_verified");
});

test("no access does not install the fresh set", () => {
  let state = packSarah(createSeed());
  state = arrive(state, maid, SARAH, "US1:BAG:BAG-0002").state;
  state = failAccess(state, maid, SARAH).state;
  assert.equal(visitOf(state, SARAH).status, "failed");
  assert.equal(visitOf(state, SARAH).deliveryStatus, "failed");
  assert.equal(visitOf(state, SARAH).collectionStatus, "failed");
  assert.equal(setOf(state, "SET-00287").status, "at_visit");
  assert.notEqual(item(state, "ITM-000101").status, "with_customer_inferred");
  const stranger: StaffUser = { id: "staff-other", name: "Maid 9", role: "maid", teamId: "team-9", siteId: "dubai-pilot" };
  const hidden = arrive(createSeed(), stranger, SARAH, "US1:BAG:BAG-0002");
  assert.equal(hidden.response.errorCode, "NOT_AUTHORISED");
  assert.equal(hidden.response.message.includes("Sarah"), false);
});

test("a queen briefcase takes seven queen pieces", () => {
  let state = startAssembly(createSeed(), warehouse, "queen").state;
  const kingPiece = addItemToDraft(state, warehouse, "US1:ITEM:ITM-000201");
  assert.equal(kingPiece.response.errorCode, "INVALID_PACKAGE_CONTENTS");
  for (const id of ["ITM-000260", "ITM-000261", "ITM-000262", "ITM-000263", "ITM-000264", "ITM-000265", "ITM-000266"]) {
    const outcome = addItemToDraft(state, warehouse, `US1:ITEM:${id}`);
    assert.equal(outcome.response.result, "applied", outcome.response.message);
    state = outcome.state;
  }
  const closed = finaliseSet(state, warehouse);
  const created = closed.state.sets.find((set) => set.packageLabel === "Queen");
  assert.ok(created);
  assert.equal(created.status, "ready_unallocated");
  assert.equal(created.memberIds.length, 7);
});

test("a ready set packs into an empty bag and the driver can load it", () => {
  const state = createSeed();
  const dirty = packReadySet(state, warehouse, "US1:SET:SET-00287", "US1:BAG:BAG-0003");
  assert.equal(dirty.response.errorCode, "BAG_NOT_SANITISED");
  assert.equal(dirty.state.bags, state.bags);
  const packed = packReadySet(state, warehouse, "US1:SET:SET-00287", "US1:BAG:BAG-0002");
  assert.equal(packed.response.result, "applied");
  assert.equal(setOf(packed.state, "SET-00287").status, "packed_in_bag");
  assert.equal(bagOf(packed.state, "BAG-0002").cargoSetId, "SET-00287");
  assert.equal(bagOf(packed.state, "BAG-0002").visitId, null);
  const loaded = loadBag(packed.state, driver, "US1:BAG:BAG-0002");
  assert.equal(loaded.response.result, "applied");
  assert.equal(setOf(loaded.state, "SET-00287").status, "loaded");
  assert.equal(item(loaded.state, "ITM-000101").custody, "vehicle");
});

test("warehouse allocates by customer, and the driver only loads bags", () => {
  const state = createSeed();
  const floor = JSON.stringify(workQueue(state, warehouse));
  assert.equal(floor.includes("Sarah"), true);
  assert.equal(floor.includes("Noor"), true);
  assert.equal(floor.includes("Lina"), true);
  const van = JSON.stringify(workQueue(state, driver));
  assert.equal(van.includes("Load bags onto the van"), true);
  assert.equal(van.includes("Sarah"), false);
  const maidVisit = presentVisit(state, maid, SARAH);
  assert.equal(maidVisit.ok, true);
  if (maidVisit.ok) assert.equal(maidVisit.visit.accessNote, "Entry instructions stay off this phone.");
  const warehouseVisit = presentVisit(state, warehouse, SARAH);
  assert.equal(warehouseVisit.ok, true);
  if (warehouseVisit.ok) {
    assert.equal(warehouseVisit.visit.customerLabel, "Sarah");
    assert.equal(warehouseVisit.visit.accessNote, null);
  }
});
