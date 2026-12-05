import type { LinenItem, LinenStatus, ScanEvent } from "./types.ts";

export const PIECE_TYPES = [
  "King flat sheet",
  "Queen flat sheet",
  "King fitted sheet",
  "Standard pillowcase",
  "King duvet cover",
  "Bath towel",
] as const;

const CATALOG: Record<string, string> = {
  "King flat sheet": "One of 500 king flats",
  "Queen flat sheet": "One of 320 queen flats",
  "King fitted sheet": "One of 480 king fitteds",
  "Standard pillowcase": "One of 1,200 pillowcases",
  "King duvet cover": "One of 180 king duvets",
  "Bath towel": "One of 900 bath towels",
};

const SEED: LinenItem[] = [
  {
    id: "US-KF-000128",
    type: "King flat sheet",
    status: "in_use",
    location: "The Marcel · Room 1208",
    washCount: 22,
  },
  {
    id: "US-KF-000341",
    type: "King flat sheet",
    status: "ready",
    location: "Linen room",
    washCount: 8,
  },
  {
    id: "US-KF-000887",
    type: "King flat sheet",
    status: "soiled",
    location: "The Marcel · Room 904",
    washCount: 41,
  },
  {
    id: "US-QF-000056",
    type: "Queen flat sheet",
    status: "ready",
    location: "Linen closet B",
    washCount: 5,
  },
  {
    id: "US-KFT-000019",
    type: "King fitted sheet",
    status: "in_laundry",
    location: "Laundry · Route 4",
    washCount: 17,
  },
  {
    id: "US-PC-000772",
    type: "Standard pillowcase",
    status: "in_use",
    location: "The Marcel · Room 1208",
    washCount: 29,
  },
  {
    id: "US-DK-000014",
    type: "King duvet cover",
    status: "ready",
    location: "Linen room",
    washCount: 11,
  },
  {
    id: "US-BT-000203",
    type: "Bath towel",
    status: "soiled",
    location: "The Marcel · Room 510",
    washCount: 63,
  },
];

const STORAGE_KEY = "uber-sheets-maid-v1";

export function createSeed(): LinenItem[] {
  return SEED.map((item) => ({ ...item }));
}

export function catalogLine(type: string): string | null {
  return CATALOG[type] ?? null;
}

export function statusLabel(status: LinenStatus): string {
  switch (status) {
    case "ready":
      return "Ready";
    case "in_use":
      return "On the bed";
    case "soiled":
      return "Soiled";
    case "in_laundry":
      return "At the laundry";
  }
}

export function washLabel(count: number): string {
  if (count === 0) return "Not washed yet";
  if (count === 1) return "1 wash";
  return `${count} washes`;
}

export type NextStep = {
  label: string;
  next: LinenStatus;
  note: string;
  detail: string;
  bumpWash: boolean;
};

export function nextStep(status: LinenStatus): NextStep {
  switch (status) {
    case "ready":
      return {
        label: "Place on bed",
        next: "in_use",
        note: "Placed on the bed",
        detail: "Marks it in use at The Marcel, room 1208.",
        bumpWash: false,
      };
    case "in_use":
      return {
        label: "Strip and bag",
        next: "soiled",
        note: "Stripped and bagged",
        detail: "Leaves it soiled in the room, ready for pickup.",
        bumpWash: false,
      };
    case "soiled":
      return {
        label: "Send to laundry",
        next: "in_laundry",
        note: "Sent to laundry",
        detail: "Moves it onto laundry route 4.",
        bumpWash: false,
      };
    case "in_laundry":
      return {
        label: "Mark clean and ready",
        next: "ready",
        note: "Back from laundry",
        detail: "Counts one more wash and returns it to the linen room.",
        bumpWash: true,
      };
  }
}

export function locationFor(next: LinenStatus, current: string): string {
  if (next === "in_use") {
    return current.includes("Room") ? current : "The Marcel · Room 1208";
  }
  if (next === "soiled") return current;
  if (next === "in_laundry") return "Laundry · Route 4";
  return "Linen room";
}

export function loadState(): { items: LinenItem[]; events: ScanEvent[] } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { items: createSeed(), events: [] };
    const parsed = JSON.parse(raw) as { items?: unknown; events?: unknown };
    if (!Array.isArray(parsed.items) || !parsed.items.every(isItem)) {
      return { items: createSeed(), events: [] };
    }
    const events = Array.isArray(parsed.events) ? parsed.events.filter(isEvent) : [];
    return { items: parsed.items, events };
  } catch {
    return { items: createSeed(), events: [] };
  }
}

export function saveState(state: { items: LinenItem[]; events: ScanEvent[] }) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function isItem(value: unknown): value is LinenItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LinenItem>;
  return (
    typeof item.id === "string" &&
    typeof item.type === "string" &&
    (item.status === "ready" ||
      item.status === "in_use" ||
      item.status === "soiled" ||
      item.status === "in_laundry") &&
    typeof item.location === "string" &&
    typeof item.washCount === "number"
  );
}

function isEvent(value: unknown): value is ScanEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<ScanEvent>;
  return (
    typeof event.id === "string" &&
    typeof event.itemId === "string" &&
    typeof event.type === "string" &&
    typeof event.at === "number" &&
    typeof event.note === "string"
  );
}
