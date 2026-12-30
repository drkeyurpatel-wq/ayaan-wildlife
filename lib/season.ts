/** What a month is like at a park. "unknown" is never shown as open. */
export type Status = "best" | "open" | "closed" | "unknown" | "any";

export function status(p: { open_months: number[]; best_months: number[] }, month: number): Status {
  if (!month) return "any";
  if (p.best_months.includes(month)) return "best";
  if (p.open_months.length === 0) return "unknown";
  return p.open_months.includes(month) ? "open" : "closed";
}
export const STATUS_LABEL: Record<Status, string> = {
  best: "Best time to go", open: "Open", closed: "Closed", unknown: "Season dates not confirmed", any: "",
};
export const STATUS_RANK: Record<Status, number> = { best: 3, open: 2, unknown: 1, closed: 0, any: 0 };
