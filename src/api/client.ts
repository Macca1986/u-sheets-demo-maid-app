import { presentVisit, resolveQr, visibleAudit, workQueue } from "./mockServer.ts";
import { createSeed } from "./seed.ts";
import type { QrKind, SandboxState, StaffUser } from "../domain/types.ts";

const STORAGE_KEY = "uber-sheets-sandbox-v1";

type Persisted = {
  sessionUserId: string | null;
  audit: SandboxState["audit"];
  nextAudit: number;
};

let state = loadState();
const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState(): SandboxState {
  return state;
}

export function currentUser(): StaffUser | null {
  return state.staff.find((person) => person.id === state.sessionUserId) ?? null;
}

export function signIn(userId: string): void {
  if (!state.staff.some((person) => person.id === userId)) return;
  commit({ ...state, sessionUserId: userId });
}

export function signOut(): void {
  commit({ ...createSeed(), sessionUserId: null });
}

export function identify(raw: string, expectedKind?: QrKind) {
  const user = currentUser();
  if (!user) {
    return {
      result: "rejected" as const,
      errorCode: "NOT_AUTHORISED" as const,
      message: "Sign in before scanning.",
      inventoryChanged: false as const,
    };
  }
  const outcome = resolveQr(state, user, raw, expectedKind);
  commit(outcome.state);
  return outcome.response;
}

export function queueFor(user: StaffUser) {
  return workQueue(state, user);
}

export function visitFor(user: StaffUser) {
  return presentVisit(state, user);
}

export function activityFor(user: StaffUser) {
  return visibleAudit(state, user);
}

function commit(next: SandboxState) {
  state = next;
  persist(next);
  listeners.forEach((listener) => listener());
}

function loadState(): SandboxState {
  const seed = createSeed();
  if (typeof sessionStorage === "undefined") return seed;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return seed;
    const saved = JSON.parse(raw) as Persisted;
    return {
      ...seed,
      sessionUserId: saved.sessionUserId,
      audit: Array.isArray(saved.audit) ? saved.audit : [],
      nextAudit: typeof saved.nextAudit === "number" ? saved.nextAudit : 1,
    };
  } catch {
    return seed;
  }
}

function persist(next: SandboxState) {
  if (typeof sessionStorage === "undefined") return;
  const body: Persisted = {
    sessionUserId: next.sessionUserId,
    audit: next.audit,
    nextAudit: next.nextAudit,
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(body));
}
