import type { Booking } from "./types";

export const isWeb = (u?: string | null): boolean => { try { return !!u && /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
export const isGov = (u: string) => /\.(gov|nic)\.in$/.test(new URL(u).hostname);

/** What the site in a record is good for. Only "book" earns a button that promises booking.
    "doubt" means we could not confirm who runs it, so visitors read the warning before the link. */
export function bookingKind(b: Booking): "none" | "doubt" | "info" | "book" {
  if (!isWeb(b.official_url)) return "none";
  if (!isGov(b.official_url!) && !b.confirmed_official) return "doubt";
  return b.online === false ? "info" : "book";
}
