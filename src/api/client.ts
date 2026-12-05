import { presentVisit, resolveQr, visibleAudit, workQueue } from "./mockServer.ts";
import {
  addItemToDraft,
  arrive,
  assignBag,
  assignCollectionBag,
  collectSet,
  completeVisit,
  failAccess,
  failCollection,
  failDelivery,
  finaliseIntake,
  finaliseSet,
  installSet,
  loadBag,
  packReadySet,
  quarantineItem,
  receiveBag,
  receiveUninstalledSet,
  releaseCleanItem,
  releaseReservation,
  removeDraftItem,
  reserveSet,
  sanitiseBag,
  scanReturnItem,
  startAssembly,
  startBatch,
  voidSet,
  departRoute,
} from "./operations.ts";
import { createSeed } from "./seed.ts";
import type { BedSize } from "../domain/package.ts";
import type { ActionResponse, QrKind, SandboxState, StaffUser } from "../domain/types.ts";

const STORAGE_KEY = "uber-sheets-sandbox-v2";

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
  commit({ ...state, sessionUserId: null });
}

export function resetSandbox(): void {
  commit(createSeed());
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

export function visitFor(user: StaffUser, visitId?: string) {
  return presentVisit(state, user, visitId);
}

export function activityFor(user: StaffUser) {
  return visibleAudit(state, user);
}

export const beginAssembly = (size: BedSize = "king") => act((current, user) => startAssembly(current, user, size));
export const scanPiece = (raw: string) => act((current, user) => addItemToDraft(current, user, raw, eventId()));
export const undoPiece = (itemId: string) => act((current, user) => removeDraftItem(current, user, itemId));
export const closeSet = () => act(finaliseSet);
export const voidReadySet = (setId: string) => act((current, user) => voidSet(current, user, setId));
export const reserve = (visitId: string, setId: string) => act((current, user) => reserveSet(current, user, visitId, setId));
export const releaseHold = (visitId: string) => act((current, user) => releaseReservation(current, user, visitId));
export const packBag = (visitId: string, setQr: string, bagQr: string) =>
  act((current, user) => assignBag(current, user, visitId, setQr, bagQr, eventId()));
export const packReady = (setQr: string, bagQr: string) =>
  act((current, user) => packReadySet(current, user, setQr, bagQr, eventId()));
export const packCollectionBag = (visitId: string, bagQr: string) =>
  act((current, user) => assignCollectionBag(current, user, visitId, bagQr));
export const loadVehicle = (raw: string) => act((current, user) => loadBag(current, user, raw, eventId()));
export const leaveDepot = () => act(departRoute);
export const markArrival = (visitId: string, raw: string) => act((current, user) => arrive(current, user, visitId, raw, eventId()));
export const markInstalled = (visitId: string, raw: string) =>
  act((current, user) => installSet(current, user, visitId, raw, eventId()));
export const markCollected = (visitId: string, raw: string) =>
  act((current, user) => collectSet(current, user, visitId, raw, eventId()));
export const markNoAccess = (visitId: string) => act((current, user) => failAccess(current, user, visitId));
export const markDeliveryFailed = (visitId: string) => act((current, user) => failDelivery(current, user, visitId));
export const markCollectionFailed = (visitId: string) => act((current, user) => failCollection(current, user, visitId));
export const closeVisit = (visitId: string) => act((current, user) => completeVisit(current, user, visitId));
export const takeBagBack = (raw: string) => act((current, user) => receiveBag(current, user, raw, eventId()));
export const restockSet = (raw: string) => act((current, user) => receiveUninstalledSet(current, user, raw));
export const scanDirty = (intakeId: string, raw: string, damaged: boolean) =>
  act((current, user) => scanReturnItem(current, user, intakeId, raw, damaged, eventId()));
export const closeIntake = (intakeId: string) => act((current, user) => finaliseIntake(current, user, intakeId));
export const openBatch = () => act(startBatch);
export const scanClean = (raw: string) => act((current, user) => releaseCleanItem(current, user, raw, eventId()));
export const markQuarantine = (raw: string) => act((current, user) => quarantineItem(current, user, raw));
export const cleanBag = (raw: string) => act((current, user) => sanitiseBag(current, user, raw, eventId()));

function act(run: (current: SandboxState, user: StaffUser) => { state: SandboxState; response: ActionResponse }): ActionResponse {
  const user = currentUser();
  if (!user) {
    return { result: "rejected", errorCode: "NOT_AUTHORISED", message: "Sign in before this action.", inventoryChanged: false };
  }
  const outcome = run(state, user);
  commit(outcome.state);
  return outcome.response;
}

function eventId(): string {
  return crypto.randomUUID();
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
    const saved = JSON.parse(raw) as SandboxState;
    if (!Array.isArray(saved.visits) || !Array.isArray(saved.items) || !Array.isArray(saved.staff)) return seed;
    return {
      ...seed,
      ...saved,
      staff: seed.staff,
      items: mergeById(seed.items, saved.items),
      sets: Array.isArray(saved.sets) ? mergeById(seed.sets, saved.sets) : seed.sets,
    };
  } catch {
    return seed;
  }
}

function mergeById<T extends { id: string }>(seedRows: T[], savedRows: T[]): T[] {
  const seen = new Set(savedRows.map((row) => row.id));
  return [...savedRows, ...seedRows.filter((row) => !seen.has(row.id))];
}

function persist(next: SandboxState) {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}
