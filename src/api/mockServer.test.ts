import assert from "node:assert/strict";
import test from "node:test";
import { createSeed } from "./seed.ts";
import { presentVisit, resolveQr, visibleAudit, workQueue } from "./mockServer.ts";
import type { StaffUser } from "../domain/types.ts";

function user(id: string): StaffUser {
  const found = createSeed().staff.find((person) => person.id === id);
  if (!found) throw new Error(id);
  return found;
}

test("resolving a set does not change stock", () => {
  const state = createSeed();
  const maid = user("staff-maid");
  const outcome = resolveQr(state, maid, "US1:SET:SET-00287");
  assert.equal(outcome.response.result, "resolved");
  assert.equal(outcome.response.inventoryChanged, false);
  assert.equal(outcome.state.items, state.items);
  assert.equal(outcome.state.sets, state.sets);
  assert.equal(outcome.state.bags, state.bags);
  assert.equal(outcome.state.visits, state.visits);
  assert.equal(outcome.state.sets[1].status, "ready_unallocated");
  assert.equal(outcome.state.audit.length, 1);
});

test("a bag expectation rejects an item without moving it", () => {
  const state = createSeed();
  const outcome = resolveQr(state, user("staff-packer"), "US1:ITEM:ITM-000101", "BAG");
  assert.equal(outcome.response.result, "rejected");
  assert.equal(outcome.response.errorCode, "WRONG_QR_TYPE");
  assert.equal(outcome.state.items, state.items);
  assert.equal(outcome.state.items.find((item) => item.id === "ITM-000101")?.status, "packed_in_set");
});

test("laundry staff do not see the customer name", () => {
  const state = createSeed();
  const outcome = resolveQr(state, user("staff-laundry"), "US1:ITEM:ITM-000001");
  assert.equal(outcome.response.result, "resolved");
  assert.match(outcome.response.entity?.detail ?? "", /hidden/i);
  assert.equal(JSON.stringify(outcome.response).includes("Sarah"), false);
  const queue = workQueue(state, user("staff-laundry"));
  assert.equal(JSON.stringify(queue).includes("Sarah"), false);
});

test("the maid can open the visit and the laundry role cannot", () => {
  const state = createSeed();
  const maid = presentVisit(state, user("staff-maid"));
  assert.equal(maid.ok, true);
  if (maid.ok) assert.equal(maid.visit.customerLabel, "Sarah");
  const laundry = presentVisit(state, user("staff-laundry"));
  assert.equal(laundry.ok, false);
  if (!laundry.ok) assert.equal(laundry.errorCode, "NOT_AUTHORISED");
});

test("an old demo code is rejected and is not stored raw", () => {
  const state = createSeed();
  const outcome = resolveQr(state, user("staff-driver"), "US-KF-000128");
  assert.equal(outcome.response.errorCode, "UNKNOWN_QR");
  assert.equal(outcome.state.audit[0].payload, null);
  assert.equal(outcome.state.items, state.items);
});

test("a dispatcher sees every scan and a maid sees only her own", () => {
  let state = createSeed();
  state = resolveQr(state, user("staff-maid"), "US1:BAG:BAG-0002").state;
  state = resolveQr(state, user("staff-driver"), "US1:SET:SET-00287").state;
  assert.equal(visibleAudit(state, user("staff-dispatcher")).length, 2);
  assert.equal(visibleAudit(state, user("staff-maid")).length, 1);
});
