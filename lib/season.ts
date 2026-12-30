import type { PartlyOpen } from "./types";

/** What a month is like at a park. "unknown" is never shown as open, and "off" is never called closed:
    it means people seldom go then, but we found no official closing date. */
export type Status = "best" | "open" | "part" | "off" | "closed" | "unknown" | "any";
export interface Season { open_months: number[]; best_months: number[]; no_official_closure?: boolean; partly_open?: PartlyOpen }

export function status(p: Season, month: number): Status {
  if (!month) return "any";
  if (p.best_months.includes(month)) return "best";
  if (p.open_months.length === 0) return "unknown";
  if (p.open_months.includes(month)) return "open";
  if (p.partly_open?.months.includes(month)) return "part";
  return p.no_official_closure ? "off" : "closed";
}
export const STATUS_LABEL: Record<Status, string> = {
  best: "Best time to go", open: "Open", part: "Partly open", off: "Off season", closed: "Closed", unknown: "Season dates not confirmed", any: "",
};
/** For the colour keys. "part", "off" and "unknown" are listed only when something on screen uses them. */
export const KEY: [Status, string][] = [["best", "Best time"], ["open", "Open"], ["part", "Partly open"], ["closed", "Closed"], ["off", "Off season"], ["unknown", "Not confirmed"]];
export const keyFor = (used: Status[]) => KEY.filter(([s]) => !["part", "off", "unknown"].includes(s) || used.includes(s));
export const STATUS_RANK: Record<Status, number> = { best: 4, open: 3, part: 2, unknown: 1, off: 1, closed: 0, any: 0 };
