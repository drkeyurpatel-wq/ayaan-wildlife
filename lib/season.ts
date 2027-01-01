import type { Access, PartlyOpen } from "./types";

/** What a month is like at a park. "unknown" is never shown as open, and "off" is never called closed:
    it means people seldom go then, but we found no official closing date.
    "never" is a place the public is not let into at all. */
export type Status = "best" | "open" | "part" | "off" | "closed" | "unknown" | "never" | "any";
export interface Season { open_months: number[]; best_months: number[]; no_official_closure?: boolean; partly_open?: PartlyOpen; access?: Access["status"] }

export function status(p: Season, month: number): Status {
  if (p.access === "no_visits") return "never";
  if (!month) return p.access === "unclear" && p.open_months.length === 0 ? "unknown" : "any";
  if (p.best_months.includes(month)) return "best";
  if (p.open_months.length === 0) return "unknown";
  if (p.open_months.includes(month)) return "open";
  if (p.partly_open?.months.includes(month)) return "part";
  return p.no_official_closure ? "off" : "closed";
}
export const STATUS_LABEL: Record<Status, string> = {
  best: "Best time to go", open: "Open", part: "Partly open", off: "Off season", closed: "Closed", unknown: "Season dates not confirmed", never: "Not open to visitors", any: "",
};
/** The same, with what a visitor needs to know about getting in. */
export const say = (p: Season, month: number) => {
  const s = status(p, month);
  if (p.access === "unclear" && (s === "unknown" || s === "any")) return "Visits not confirmed";
  return [STATUS_LABEL[s], p.access === "permission" ? "permit needed" : ""].filter(Boolean).join(", ").replace(/^p/, "P");
};
/** For the colour keys. "part", "off", "unknown" and "never" are listed only when something on screen uses them. */
export const KEY: [Status, string][] = [["best", "Best time"], ["open", "Open"], ["part", "Partly open"], ["closed", "Closed"], ["off", "Off season"], ["unknown", "Not confirmed"], ["never", "No visitors"]];
export const keyFor = (used: Status[]) => KEY.filter(([s]) => !["part", "off", "unknown", "never"].includes(s) || used.includes(s));
export const STATUS_RANK: Record<Status, number> = { best: 4, open: 3, part: 2, unknown: 1, off: 1, closed: 0, any: 2, never: -1 };
