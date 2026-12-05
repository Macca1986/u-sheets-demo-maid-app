export type LinenStatus = "ready" | "in_use" | "soiled" | "in_laundry";

export type LinenItem = {
  id: string;
  type: string;
  status: LinenStatus;
  location: string;
  washCount: number;
};

export type ScanEvent = {
  id: string;
  itemId: string;
  type: string;
  at: number;
  note: string;
};

export type Tab = "scan" | "today" | "tags";
