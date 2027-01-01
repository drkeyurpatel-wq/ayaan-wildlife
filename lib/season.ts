import { MONTHS_LONG } from "./labels";
import type { Access, PartlyOpen } from "./types";

/** What a month is like at a park. "unknown" is never shown as open, and "off" is never called closed:
    it means people seldom go then, but we found no official closing date.
    "never" is a place the public is not let into at all. */
export type Status = "best" | "open" | "part" | "off" | "closed" | "unknown" | "never" | "any";
export interface Season { open_months: number[]; best_months: number[]; no_official_closure?: boolean; partly_open?: PartlyOpen; access?: Access["status"]; alert?: boolean; alert_stop?: boolean; closed_period?: string | null; closed_dates?: [string, string][] }

export function status(p: Season, month: number): Status {
  if (p.access === "no_visits") return "never";
  // Good weather is no use if nobody will let you in.
  if (p.access === "unclear") return "unknown";
  // Told not to go for now: shown like a closed park, so it sorts last and is never suggested.
  if (p.alert_stop) return "closed";
  if (!month) return "any";
  if (p.best_months.includes(month)) return "best";
  if (p.open_months.length === 0) return "unknown";
  if (p.open_months.includes(month)) return "open";
  if (p.partly_open?.months.includes(month)) return "part";
  return p.no_official_closure ? "off" : "closed";
}
export const STATUS_LABEL: Record<Status, string> = {
  best: "Best time to go", open: "Open", part: "Partly open", off: "Off season", closed: "Closed", unknown: "Season dates not confirmed", never: "Not open to visitors", any: "",
};
/** For a month that is open only in part: "until 15 June", "from 16 October". */
export function partOfMonth(p: Season, month: number): string {
  for (const [first, last] of p.closed_dates ?? []) {
    const [m1, d1] = first.split("-").map(Number), [m2, d2] = last.split("-").map(Number);
    if (m1 === month && d1 > 1) return `until ${d1 - 1} ${MONTHS_LONG[month - 1]}`;
    if (m2 === month && d2 < new Date(2027, month, 0).getDate()) return `from ${d2 + 1} ${MONTHS_LONG[month - 1]}`;
  }
  return "";
}
/** The same, with what a visitor needs to know about getting in. */
export const say = (p: Season, month: number) => {
  const s = status(p, month);
  if (p.alert_stop && p.access !== "no_visits") return "Do not go for now";
  if (p.access === "unclear") return "Visits not confirmed";
  return [[STATUS_LABEL[s], s === "best" || s === "open" ? partOfMonth(p, month) : ""].filter(Boolean).join(" "), p.access === "permission" ? "permit needed" : "", p.alert && (s === "best" || s === "open" || s === "part") ? "check first" : ""].filter(Boolean).join(", ").replace(/^p/, "P");
};
/** What to call the note about closures. Many of them say there is none, so "Closed" would be wrong. Null when there is nothing to show. */
export function closureLabel(p: Season): "Closed" | "Off season" | "Good to know" | null {
  const note = p.closed_period?.trim();
  if (!note || /^none\.?$/i.test(note) || (p.access && !p.open_months.length && /^No [^.]*published\.$/.test(note))) return null;
  if (p.access === "unclear" || !p.open_months.length) return "Good to know";
  if (p.no_official_closure) return "Off season";
  return p.open_months.length === 12 || /^(open|no|none)\b/i.test(note) ? "Good to know" : "Closed";
}
/** For the colour keys. "part", "off", "unknown" and "never" are listed only when something on screen uses them. */
export const KEY: [Status, string][] = [["best", "Best time"], ["open", "Open"], ["part", "Partly open"], ["closed", "Closed"], ["off", "Off season"], ["unknown", "Not confirmed"], ["never", "No visitors"]];
export const keyFor = (used: Status[]) => KEY.filter(([s]) => !["part", "off", "unknown", "never"].includes(s) || used.includes(s));
export const STATUS_RANK: Record<Status, number> = { best: 4, open: 3, part: 2, unknown: 1, off: 1, closed: 0, any: 2, never: -1 };
