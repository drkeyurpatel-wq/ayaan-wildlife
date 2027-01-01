import TripPlanner from "@/components/trip/TripPlanner";
import { railOf } from "@/lib/labels";
import { allParks, shortOf } from "@/lib/parks";
import { closureLabel } from "@/lib/season";
import { closureDates, shorten, type Place } from "@/lib/trip";

export const metadata = { title: "Plan a trip to several parks", description: "Choose where you start, the day you leave and up to eight parks. See the best order, a route map, dates, and what is closed on your days.", alternates: { canonical: "/trip" } };

/** Empty values are left out, which keeps the page small. */
const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false)) as T;
const near = (s?: { name?: string | null; distance_km?: number | null } | null): [string, number?] | undefined => (s?.name ? (typeof s.distance_km === "number" && s.distance_km >= 1 ? [s.name, Math.round(s.distance_km)] : [s.name]) : undefined);
const round = (n: number) => Math.round(n * 1000) / 1000;

export default function TripPage() {
  const places = allParks().filter((p) => p.access?.status !== "no_visits").map((p): Place => {
    const gate = p.gates.find((g) => typeof g.lat === "number" && typeof g.lng === "number"), first = p.gates[0], s = p.season;
    return only({
      slug: p.slug, name: p.name, short: shortOf(p), state: p.state, lat: round(gate?.lat ?? p.center.lat), lng: round(gate?.lng ?? p.center.lng),
      open_months: s.open_months, best_months: s.best_months, no_official_closure: s.no_official_closure, partly_open: s.partly_open, access: p.access?.status, alert: !!p.alert,
      rail: near(first && railOf(first)), air: near(first?.nearest_airport), warn: shorten(p.alert), weekly: s.weekly_closure ?? undefined, book: shorten(p.safari.advance_booking_window, 160),
      shut: closureLabel({ ...s, access: p.access?.status }) === "Closed" ? closureDates(s.closed_period) : undefined,
    });
  }).sort((a, b) => a.short.localeCompare(b.short));
  return <TripPlanner places={places} />;
}
