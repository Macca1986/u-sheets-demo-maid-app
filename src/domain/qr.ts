import type { QrKind } from "./types.ts";

const TYPED = /^US1:(ITEM|SET|BAG):([A-Z0-9-]+)$/i;

export type ParsedQr =
  | { ok: true; kind: QrKind; id: string; payload: string }
  | { ok: false; reason: "empty" | "legacy" | "malformed" };

export function parseQr(raw: string): ParsedQr {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  if (/^US-(?!1:)/i.test(trimmed) || /^US-[A-Z]+-\d+$/i.test(trimmed)) {
    return { ok: false, reason: "legacy" };
  }
  const match = trimmed.match(TYPED);
  if (!match) return { ok: false, reason: "malformed" };
  const kind = match[1].toUpperCase() as QrKind;
  const id = match[2].toUpperCase();
  return { ok: true, kind, id, payload: `US1:${kind}:${id}` };
}

export function setPayload(setId: string): string {
  return `US1:SET:${setId.trim().toUpperCase()}`;
}

export function unknownQrMessage(reason: "empty" | "legacy" | "malformed"): string {
  if (reason === "empty") return "Enter a tag code.";
  if (reason === "legacy") return "That code is from the old demo. Sandbox tags start with US1.";
  return "This code is not an Uber Sheets sandbox tag.";
}
