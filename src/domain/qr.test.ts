import assert from "node:assert/strict";
import test from "node:test";
import { parseQr } from "./qr.ts";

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

test("rejects an empty scan", () => {
  assert.equal(parseQr("   ").ok, false);
});
