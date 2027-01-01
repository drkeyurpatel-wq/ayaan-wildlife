import TripPlanner from "@/components/trip/TripPlanner";
import { drive } from "@/lib/drive";
import { CITIES, distanceKm, type Spot } from "@/lib/geo";
import { railOf } from "@/lib/labels";
import { allParks, shortOf } from "@/lib/parks";
import { TOWNS } from "@/lib/roads";
import { closureLabel } from "@/lib/season";
import { closureDates, festivalsIn, shorten, type Place } from "@/lib/trip";

export const metadata = { title: "Plan a trip to several parks", description: "Choose where you start, the day you leave and up to eight parks. See the best order, a route map, dates, and what is closed on your days.", alternates: { canonical: "/trip" } };

/** Empty values are left out, which keeps the page small. */
const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false)) as T;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Stations and airports in places that are not in our lists of towns. Only needed where the record gives no distance. */
const MORE: Record<string, [number, number]> = {
  Bathinda: [30.27, 74.76], Cochin: [10.15, 76.4], Pantnagar: [29.03, 79.47], Porbandar: [21.65, 69.66], Belagavi: [15.86, 74.62], Goa: [15.38, 73.83], Kannur: [11.92, 75.55], Dhubri: [26.14, 89.91], Gaggal: [32.17, 76.26], Diu: [20.71, 70.92], Keshod: [21.32, 70.27],
  Ambikapur: [22.99, 83.19], Jagdalpur: [19.07, 82.04], Shivamogga: [13.85, 75.61], Bhogapuram: [17.98, 83.49], Calicut: [11.14, 75.95], Deoghar: [24.45, 86.7], Solapur: [17.63, 75.93], Rajahmundry: [17.11, 81.82], Bareilly: [28.42, 79.45], Kadapa: [14.51, 78.77], Kurnool: [15.71, 78.16],
  Rewa: [24.5, 81.22], Khajuraho: [24.82, 79.92], Jalgaon: [20.96, 75.63], Vidyanagar: [15.17, 76.63], Jharsuguda: [21.91, 84.05], "Joginder Nagar": [31.99, 76.79], "New Tinsukia": [27.49, 95.37], "New Jalpaiguri": [26.68, 88.44], Ambala: [30.34, 76.83], Mendipathar: [25.92, 90.58], Murkongselek: [27.82, 95.23], Bhadrak: [21.06, 86.5],
};
const SPOTS: [string, Spot][] = [...CITIES.map((c): [string, Spot] => [c.name.replace(/.*\((.*)\)/, "$1"), c]), ...[...Object.entries(MORE), ...Object.entries(TOWNS)].map(([n, [lat, lng]]): [string, Spot] => [n, { lat, lng }])];
/** The nearest station or airport, with its distance. More than `most` km away it is no help, so it is left out, and the trip then never says "take a train". */
function near(s: { name?: string | null; distance_km?: number | null } | null | undefined, park: Spot, most = 150): [string, number?] | undefined {
  if (!s?.name) return undefined;
  const at = typeof s.distance_km === "number" ? null : SPOTS.find(([n]) => new RegExp(`\\b${n}\\b`).test(s.name!))?.[1];
  const km = s.distance_km ?? (at ? drive(at, park)?.km ?? distanceKm(at, park) * 1.4 : null);
  // A distance that we worked out ourselves is used to judge, but not shown.
  return km !== null && km > most ? undefined : typeof s.distance_km === "number" && s.distance_km >= 1 ? [s.name, Math.round(s.distance_km)] : [s.name];
}

export default function TripPage() {
  const places = allParks().filter((p) => p.access?.status !== "no_visits").map((p): Place => {
    const gate = p.gates.find((g) => typeof g.lat === "number" && typeof g.lng === "number"), first = p.gates[0], s = p.season, festivals = festivalsIn(`${s.weekly_closure ?? ""}. ${s.closed_period ?? ""}`), spot = { lat: round(gate?.lat ?? p.center.lat), lng: round(gate?.lng ?? p.center.lng) };
    // closed_dates comes from the record. An empty list there means: looked at, and there is no yearly closure of the whole park.
    const closes = closureLabel({ ...s, access: p.access?.status }) === "Closed", dates = s.closed_dates ?? (closes ? closureDates(s.closed_period) : undefined);
    return only({
      slug: p.slug, name: p.name, short: shortOf(p), state: p.state, ...spot,
      open_months: s.open_months, best_months: s.best_months, no_official_closure: s.no_official_closure, partly_open: s.partly_open, access: p.access?.status, alert: !!p.alert, alert_stop: p.alert_stop,
      // Ladakh has one airport and everybody flies there, so a long drive from it is fine.
      rail: near(first && railOf(first), spot), air: near(first?.nearest_airport, spot, p.state === "Ladakh" ? 300 : 150), warn: p.alert, weekly: s.weekly_closure ?? undefined, book: shorten(p.safari.advance_booking_window, 160),
      closed_dates: dates?.length ? dates : undefined, closing: closes && !dates ? shorten(s.closed_period) : undefined, high_m: p.high_m, last_part: p.last_part, festivals: festivals.length ? festivals : undefined,
    });
  }).sort((a, b) => a.short.localeCompare(b.short));
  return <TripPlanner places={places} />;
}
