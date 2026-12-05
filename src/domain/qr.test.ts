import assert from "node:assert/strict";
import test from "node:test";
import { parseQr, setPayload } from "./qr.ts";

test("parses a typed item code", () => {
  const parsed = parseQr("  us1:item:itm-000101 ");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.kind, "ITEM");
  assert.equal(parsed.id, "ITM-000101");
  assert.equal(parsed.payload, "US1:ITEM:ITM-000101");
});

test("rejects the old demo code", () => {
  const parsed = parseQr("US-KF-000128");
  assert.deepEqual(parsed, { ok: false, reason: "legacy" });
});

test("a finished set uses a printable set tag", () => {
  const payload = setPayload("set-00901");
  assert.equal(payload, "US1:SET:SET-00901");
  const parsed = parseQr(payload);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.kind, "SET");
  assert.equal(parsed.id, "SET-00901");
});

test("rejects an empty scan", () => {
  assert.equal(parseQr("   ").ok, false);
});
