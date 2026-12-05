export type BedSize = "king" | "queen";

export function sizeLabel(size: BedSize): string {
  return size === "king" ? "King" : "Queen";
}

export function labelSize(label: string): BedSize {
  return label.toLowerCase().startsWith("queen") ? "queen" : "king";
}

export const KING_LINES = [
  { category: "fitted", label: "Fitted sheet", count: 1 },
  { category: "flat", label: "Flat sheet", count: 1 },
  { category: "duvet", label: "Duvet cover", count: 1 },
  { category: "pillowcase", label: "Pillowcase", count: 4 },
] as const;

export function lineProgress(categories: string[]) {
  return KING_LINES.map((line) => ({
    category: line.category,
    label: line.label,
    count: line.count,
    have: categories.filter((category) => category === line.category).length,
  }));
}

export function packageComplete(categories: string[]): boolean {
  return lineProgress(categories).every((line) => line.have === line.count);
}

export function categoryDecision(categories: string[], category: string): "ok" | "unknown" | "full" {
  const line = KING_LINES.find((entry) => entry.category === category);
  if (!line) return "unknown";
  const have = categories.filter((entry) => entry === category).length;
  if (have >= line.count) return "full";
  return "ok";
}
