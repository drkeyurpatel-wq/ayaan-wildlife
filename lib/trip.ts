/** Everything about a trip across several parks that is not drawing: the best order, the dates, the warnings, the link.
    Only plain functions here, so they can be tested without a browser. */
import { drive, inIndia, type Drive } from "./drive";
import { CITIES, distanceKm, isIsland, type Spot } from "./geo";
import { isKnown, knownRank } from "./known";
import { MONTHS, MONTHS_LONG, monthList } from "./labels";
import { status, type Season, type Status } from "./season";
export { inIndia };

/** What the trip page knows about a park. Kept small: about 560 of these are sent with the page. */
export interface Place extends Season, Spot {
  slug: string; name: string; short: string; state: string;
  /** The first gate's nearest station and airport, each with its distance in km when we know it. Left out when it is too far away to be of use. */
  rail?: [string, number?]; air?: [string, number?];
  warn?: string; weekly?: string; book?: string;
  /** Days shut every year, both ends included: [["06-16", "10-15"]]. */
  closed_dates?: [string, string][];
  /** A note about closing, for a park whose exact dates we do not have. */
  closing?: string;
  high_m?: number; last_part?: string;
  /** Holi, Diwali: the festivals on which the park says it closes. */
  festivals?: string[];
  /** Not a park: a town to sleep in, so that a family gets used to thin air before going higher. */
  town?: boolean;
}
const town = (slug: string, name: string, state: string, high_m: number, lat: number, lng: number): Place => ({ slug, name, short: name, state, high_m, lat, lng, town: true, open_months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], best_months: [] });
export const TOWNS: Place[] = [
  { ...town("town-leh", "Leh", "Ladakh", 3500, 34.16, 77.58), air: ["Kushok Bakula Rimpochee Airport"] }, town("town-sarahan", "Sarahan", "Himachal Pradesh", 2300, 31.51, 77.79), town("town-kalpa", "Kalpa", "Himachal Pradesh", 2960, 31.54, 78.26),
  town("town-tabo", "Tabo", "Himachal Pradesh", 3280, 32.09, 78.38), town("town-kaza", "Kaza", "Himachal Pradesh", 3650, 32.23, 78.07),
];
/** 0 nights is a day visit: you look around and drive on the same day. */
export interface Stop { slug: string; nights: number }
export interface Trip {
  /** A city such as "ahmedabad", a position such as "23.02,72.57", or "" when not chosen yet. */
  from: string;
  on: string; // the day you leave, as YYYY-MM-DD
  back: boolean; // come back to the start
  stops: Stop[];
  own: boolean; // the order was chosen by hand, so leave it alone
}
export const MOST = 8, LONGEST = 7;
/** How many days ahead a trip may start. */
export const LAST_DAY = 730;
/** More driving than this does not fit in one day. A family also needs to eat, rest and arrive before dark. */
export const LONG_DRIVE = 8;
/** In the hills even this much fills the day. */
const HILL_DAY = 6;
/** A flight to the islands costs about a working day, however short the time in the air: airport, wait, boat. */
const FLIGHT_COST = 10, PLANE_SPEED = 600;

// ---------------------------------------------------------------- Dates
// Dates are text such as "2027-02-06". Sums are done in UTC, so a change of time zone can never shift a day.
const DAY = 86400000, DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const num = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number) => new Date(num(iso) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((num(b) - num(a)) / DAY);
export const monthOf = (iso: string) => +iso.slice(5, 7);
const weekday = (iso: string) => new Date(num(iso)).getUTCDay();
/** "Sat 6 Feb", or "Saturday 6 February" when `long`. The year is added when it is not this year. */
export const dateText = (iso: string, long = false, now = today()) => `${long ? DAYS[weekday(iso)] : DAYS[weekday(iso)].slice(0, 3)} ${+iso.slice(8)} ${(long ? MONTHS_LONG : MONTHS)[monthOf(iso) - 1]}${iso.slice(0, 4) === now.slice(0, 4) ? "" : ` ${iso.slice(0, 4)}`}`;
/** "11 to 21 January 2027", leaving out what both dates share. */
export function spanText(a: string, b: string): string {
  const [d, m, y] = [+a.slice(8), ` ${MONTHS_LONG[monthOf(a) - 1]}`, ` ${a.slice(0, 4)}`], end = `${+b.slice(8)} ${MONTHS_LONG[monthOf(b) - 1]} ${b.slice(0, 4)}`;
  return a === b ? end : `${d}${a.slice(0, 7) === b.slice(0, 7) ? "" : m}${a.slice(0, 4) === b.slice(0, 4) ? "" : y} to ${end}`;
}
export const isDate = (t: unknown): t is string => typeof t === "string" && /^20\d\d-\d\d-\d\d$/.test(t) && !Number.isNaN(num(t)) && addDays(t, 0) === t;
export function today(now = new Date()) { return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10); }
export const nextSaturday = (iso: string) => addDays(iso, (6 - weekday(iso) + 7) % 7 || 7);
/** The first Saturday that leaves at least a week to book. */
export const firstDay = (now: string) => nextSaturday(addDays(now, 6));

// ---------------------------------------------------------------- Where the trip starts
export const cityId = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
export interface Start extends Spot { name: string }
const nearestCity = (s: Spot) => [...CITIES].sort((a, b) => distanceKm(s, a) - distanceKm(s, b))[0];
export function startOf(from: string): Start | null {
  const city = CITIES.find((c) => cityId(c.name) === from);
  if (city) return { name: city.name, lat: city.lat, lng: city.lng };
  const m = from.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const spot = { lat: +m[1], lng: +m[2] };
  return inIndia(spot) ? { ...spot, name: `near ${nearestCity(spot).name}` } : null;
}
/** True when the start is the visitor's own position, which must not go into a link or stay behind in a copy. */
export const isPosition = (from: string) => from.includes(",");
const asCity = (from: string) => { const s = isPosition(from) ? startOf(from) : null; return s ? cityId(nearestCity(s).name) : from; };
/** The same trip without the visitor's own position. */
export const forget = (t: Trip): Trip => (isPosition(t.from) ? { ...t, from: "" } : t);

// ---------------------------------------------------------------- Getting from one place to the next
/** road: a drive of one day at most. long: further than that. fly: to or from the islands. boat: from island to island, by ferry, bus or a short flight. */
export interface Leg {
  how: "road" | "long" | "fly" | "boat"; km: number; hours: number; hills?: boolean;
  /** Nights you sleep on the way. */
  nights: number;
  /** The better way to go when it is too far to drive and there is a station or an airport near both ends. */
  ride?: "train" | "flight" | "train or flight" | "flight and train";
}
const PORT_BLAIR: Spot = { lat: 11.64, lng: 92.73 };
/** An island park so far from the airport that the flight and the way there do not fit in one day. */
const farFromPlane = (s: Spot) => isIsland(s) && s.lng > 90 && distanceKm(s, PORT_BLAIR) > 60;
/** A park where the drive from the airport needs a day of its own, such as Changthang, 220 km from Leh. */
const farFromAirport = (s: Partial<Place>) => (s.air?.[1] ?? 0) > 150;

// Snow shuts two roads for the whole winter: Manali to Leh, and Manali to Spiti over the Kunzum pass.
const inLadakh = (s: Spot) => (s.lat > 33.6 && s.lng > 76) || (s.lat > 32.6 && s.lng > 77.7);
const inSpiti = (s: Spot) => s.lat > 31.9 && s.lat < 32.6 && s.lng > 77.7;
const inKinnaur = (s: Spot) => s.lat > 31.2 && s.lat <= 31.9 && s.lng > 77.7;
const SHIMLA: Spot = { lat: 31.1, lng: 77.17 };
const isWinter = (month: number) => month > 10 || month < 5;
/** From November to May the only way into Spiti is by Shimla and Kinnaur. */
const byShimla = (month: number, a: Spot, b: Spot) => (month > 10 || month < 6) && inSpiti(a) !== inSpiti(b) && !inKinnaur(a) && !inKinnaur(b) && distanceKm(inSpiti(a) ? b : a, SHIMLA) > 30;
/** The drive in that month. Null when snow has shut the only road, or when there is none. */
export function driveIn(month: number, a: Spot, b: Spot): Drive | null {
  if (isWinter(month) && inLadakh(a) !== inLadakh(b)) return null;
  if (!byShimla(month, a, b)) return drive(a, b);
  const one = drive(a, SHIMLA), two = drive(SHIMLA, b);
  return one && two && { km: one.km + two.km, hours: one.hours + two.hours, hills: true };
}

/** A train goes about this many km in a day and a night. For more than that a family flies, if it can. */
const TRAIN_DAY = 1500;
/** How to go when it is too far to drive. Every city in our list has a station and an airport in reach, but no train goes to Leh. A park says so itself. */
function rideBetween(a: Spot & Partial<Place>, b: Spot & Partial<Place>, km: number): Pick<Leg, "ride" | "nights"> | null {
  const train = [a, b].filter((s) => (s.slug ? s.rail : !inLadakh(s))).length, plane = [a, b].filter((s) => !s.slug || s.air).length;
  const extra = [a, b].filter(farFromAirport).length, any = [a, b].every((s) => !s.slug || s.rail || s.air);
  if (!any || (a.air && a.air[0] === b.air?.[0])) return null; // nobody flies from an airport to the same airport
  if (plane === 2 && (train < 2 || km > TRAIN_DAY)) return { ride: "flight", nights: 1 + extra };
  if (train === 2 && plane < 2) return { ride: "train", nights: Math.ceil(km / TRAIN_DAY) };
  // What is left: both at both ends, or a station at one end and an airport at the other.
  return { ride: plane === 2 ? "train or flight" : "flight and train", nights: Math.ceil(km / TRAIN_DAY) + extra };
}
/** `month` is when you go. Without it, the roads are taken to be open. */
export function legBetween(a: Spot, b: Spot, month = 7): Leg {
  const d = driveIn(month, a, b);
  if (d && d.hours <= LONG_DRIVE) return { how: "road", nights: 0, ...d };
  if (d) return { how: "long", ...d, ...(rideBetween(a, b, d.km) ?? { nights: Math.max(1, Math.ceil(d.hours / (d.hills ? 7 : 9)) - 1) }) };
  const line = distanceKm(a, b), near = isIsland(a) && isIsland(b) && line < 700;
  return { how: near ? "boat" : "fly", km: Math.round(line / 10) * 10, hours: FLIGHT_COST + line / PLANE_SPEED, nights: !near && (farFromPlane(a) || farFromPlane(b)) ? 2 : 1 + [a, b].filter(farFromAirport).length };
}
/** The number the best order makes as small as possible: hours. Times are rounded, so a tiny amount
    per km is added to choose the shorter of two orders that take the same time. */
export const costOf = (a: Spot, b: Spot) => { const l = legBetween(a, b); return l.hours + l.km / 100000; };

// ---------------------------------------------------------------- The best order
/** Which order of stops needs the least travelling? Trying them all works for 3 stops (6 orders) but not for 8 (40,320).
    This is the "travelling salesman" problem, and this way of solving it was found by Held and Karp in 1962.

    The idea: suppose you have been to A, B and C, and you are now at C. Whether you went A, B, C or B, A, C no longer
    matters for the rest of the trip. Only the cheaper of the two is worth remembering. So for each GROUP of stops and
    each LAST stop in that group we keep one number: the least travelling that visits the whole group and ends there.
    Big groups are worked out from smaller ones, until the group is everybody.

    A group is stored as a number, one binary digit per stop: 0b101 (which is 5) means "stop 0 and stop 2".
    `1 << 2` is the group with only stop 2. `group & (1 << 2)` asks "is stop 2 in it?". `group ^ (1 << 2)` takes it out.

    cost[i][j] is the travelling from i to j. Place 0 is the start, and stop k is place k + 1. Returns the stops in order. */
export function bestOrder(cost: number[][], back: boolean): number[] {
  const n = cost.length - 1;
  if (n < 1) return [];
  const groups = 1 << n; // every possible group, from "nobody" (0) to "everybody" (groups - 1)
  const least = Array.from({ length: groups }, () => new Array<number>(n).fill(Infinity));
  const cameFrom = Array.from({ length: groups }, () => new Array<number>(n).fill(-1));

  // The smallest groups: go straight from the start to one stop.
  for (let k = 0; k < n; k++) least[1 << k][k] = cost[0][k + 1];

  // Bigger groups. Taking a stop out always gives a smaller number, so that answer is already known.
  for (let group = 1; group < groups; group++) for (let last = 0; last < n; last++) {
    if (!(group & (1 << last))) continue;
    const before = group ^ (1 << last);
    for (let prev = 0; prev < n; prev++) {
      if (!(before & (1 << prev))) continue;
      const total = least[before][prev] + cost[prev + 1][last + 1];
      if (total < least[group][last]) { least[group][last] = total; cameFrom[group][last] = prev; }
    }
  }

  // Everybody has been visited. Which last stop is cheapest, once the way home is added?
  let group = groups - 1, last = 0;
  const whole = (k: number) => least[groups - 1][k] + (back ? cost[k + 1][0] : 0);
  for (let k = 1; k < n; k++) if (whole(k) < whole(last)) last = k;

  // Walk backwards through the notes we kept to read out the order.
  const order: number[] = [];
  while (last !== -1) {
    order.unshift(last);
    const prev = cameFrom[group][last];
    group ^= 1 << last;
    last = prev;
  }
  return order;
}

/** All the travelling in one order, in the same units as the best order uses. */
export function totalCost(start: Spot | null, spots: Spot[], back: boolean): number {
  const line = [...(start ? [start] : []), ...spots, ...(start && back ? [start] : [])];
  return line.slice(1).reduce((sum, b, i) => sum + costOf(line[i], b), 0);
}
/** The stops in the best order. With no starting place yet, getting to the first stop costs nothing. */
export function sortStops<T extends Stop>(stops: T[], start: Spot | null, back: boolean, at: (slug: string) => Spot): T[] {
  // Two orders can take equally long, such as a round trip and the same trip backwards. Always beginning
  // from the same list means the answer never flips between them.
  const list = [...stops].sort((a, b) => (a.slug < b.slug ? -1 : 1)), all = [start, ...list.map((s) => at(s.slug))];
  const cost = all.map((a) => all.map((b) => (a && b && a !== b ? costOf(a, b) : 0)));
  return bestOrder(cost, back).map((i) => list[i]);
}

// ---------------------------------------------------------------- Dates for every stop
export interface Stay { place: Place; nights: number; arrive: string; leave: string }
/** One leg on its day. `total` is all the driving of that day, when a day visit makes it too much.
    `snow`: it can close this road, or it has shut the short road for the whole winter. */
export interface Way extends Leg { on: string; total?: number; snow?: "can" | "shut" }
/** `legs[i]` is the way to stop i. One more leg at the end goes home. A leg is null when there is no start yet. */
export interface Timetable { stays: Stay[]; legs: (Way | null)[]; end: string; days: number; km: number; hours: number; flights: number; boats: number }
export function timetable(trip: Trip, start: Start | null, at: (slug: string) => Place): Timetable {
  const stays: Stay[] = [], legs: (Way | null)[] = [];
  let day = trip.on, here: (Spot & Partial<Place>) | null = start, driven = 0; // hours already driven today
  const go = (to: (Spot & Partial<Place>) | null) => {
    if (!here || !to) { legs.push(null); return; }
    const month = monthOf(day), l = legBetween(here, to, month), high = Math.max(here.high_m ?? 0, to.high_m ?? 0) >= 3000;
    driven = l.nights ? 0 : driven + l.hours;
    legs.push({ ...l, on: day, ...(driven > LONG_DRIVE && { total: driven }), ...(byShimla(month, here, to) || (isWinter(month) && inLadakh(here) !== inLadakh(to)) ? { snow: "shut" } : l.hills && high && isWinter(month) ? { snow: "can" } : {}) });
    day = addDays(day, l.nights);
  };
  for (const s of trip.stops) {
    const place = at(s.slug);
    go(place);
    const leave = addDays(day, s.nights);
    stays.push({ place, nights: s.nights, arrive: day, leave });
    if (s.nights) driven = 0;
    day = leave; here = place;
  }
  if (trip.back && start && stays.length) go(start);
  const road = legs.filter((l) => l && (l.how === "road" || l.how === "long")) as Way[];
  return { stays, legs, end: day, days: daysBetween(trip.on, day) + 1, km: road.reduce((n, l) => n + l.km, 0), hours: road.reduce((n, l) => n + l.hours, 0), flights: legs.filter((l) => l?.how === "fly").length, boats: legs.filter((l) => l?.how === "boat").length };
}

const big = (n: number) => n.toLocaleString("en-IN");
export const aboutKm = (km: number) => `about ${big(km)} km`;
export const aboutHours = (h: number) => `about ${h === 1 ? "1 hour" : h === 0.5 ? "half an hour" : `${h} hours`}`;
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** "2 nights", or "Day visit" */
export const nightsText = (n: number) => (n ? plural(n, "night") : "Day visit");
export const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** "about 330 km, about 6.5 hours by road" */
export const legText = (l: Leg) => l.how === "fly" ? `a flight, ${aboutKm(l.km)}` : l.how === "boat" ? `between the islands, ${aboutKm(l.km)}` : `${aboutKm(l.km)}, ${aboutHours(l.hours)} by road`;

/** What to do about a leg that is not a simple drive. `b` is where you are going. On the way home there is none, and then it is where you come from.
    `again` is true when the trip has already said it once. */
export function rideAdvice(l: Way, a: Place | null, b: Place | null, again = false): string {
  const p = b ?? a, near = (what: string, x?: [string, number?]) => (x ? `The nearest ${what} to ${p!.short} is ${x[0]}${x[1] ? `, about ${x[1]} km away` : ""}.` : ""), out: string[] = [];
  // Far from the airport, the drive at the end needs a day as well.
  const far = [a, b].find((x) => x && farFromAirport(x)), airport = far ? `${far.short} is about ${far.air![1]} km from ${far.air![0]}. Keep an extra day for that drive.` : near("airport", p?.air);
  if (l.how === "road") {
    if (l.total) out.push(`With the drive before it, that is ${aboutHours(l.total)} on the road in one day. Stay a night before you go on.`);
    else if (l.hills && l.hours > HILL_DAY) out.push("This mountain drive takes the whole day. Start early and stop before dark.");
  } else if (l.how === "long") {
    const by = `a ${l.ride?.replace(/(or|and) /, "$1 a ")}`, slow = l.ride === "train" && l.nights > 1;
    if (slow) out.push(`Too far to drive. Take a train, and plan ${plural(l.nights, "night")} on it. Or fly to a city near ${p!.short} and go on by road.`);
    else if (l.ride) out.push(again ? `A travel day: take ${by}.` : `Too far to drive in a day. Take ${by}, and keep a day for it.`);
    else out.push(`Too far for one day. Plan ${plural(l.nights, "night")} on the way, and ask if the road is open.`);
    if (l.ride) out.push(l.ride !== "flight" ? near("station", p?.rail) : "", l.ride !== "train" ? airport : "");
  } else if (l.how === "fly" && l.snow) out.push("Snow shuts the road from Manali to Leh all winter, and can shut the road from Srinagar too. Fly to or from Leh, and keep a day for it.", airport);
  else if (l.how === "fly") out.push(l.nights > 1 ? `The park is a long way from the airport. ${b ? "Sleep" : "On the way back, sleep"} in Sri Vijaya Puram (Port Blair), and keep two days for the journey.` : `No road goes there. Keep a day for the flight.${p?.air ? ` ${near("airport", p.air)}` : ""}`);
  else out.push("You go by ferry, and by bus on the bigger islands. Keep a whole day: ferries fill up and wait for the weather.");
  if (l.snow === "shut" && l.how !== "fly") out.push("The Kunzum pass from Manali to Spiti is shut in winter, so this is the long way round by Shimla and Kinnaur.");
  if (l.snow && l.how !== "fly") out.push("Snow can close this road from November to April. Ask before you set out.");
  return out.filter(Boolean).join(" ");
}

export interface Day { date: string; title: string; text: string; stop: number | null }
/** The whole trip, one line for each day. A day with a day visit in it has more than one. */
export function dayByDay(t: Timetable, start: Start | null): Day[] {
  const out: Day[] = [], last = t.stays.length - 1;
  const night = (s: Stay, k: number) => (!s.nights ? "Day visit." : s.nights === 1 ? "1\u00a0night here." : `Night\u00a0${k}\u00a0of\u00a0${s.nights}.`);
  const means = (l: Way) => (l.how === "long" && !l.ride ? `${capital(legText(l))}.` : l.how === "long" ? `${capital(aboutKm(l.km))} by ${l.ride!.replace("flight", "plane")}.` : `${capital(legText(l))}.`);
  /** The days on the way, when it takes more than one. */
  const travel = (l: Way, from: string, to: string) => { for (let k = 0; k < l.nights; k++) out.push({ date: addDays(l.on, k), stop: null, title: k ? `On the way to ${to}` : `Travel day: ${from} to ${to}`, text: `${k ? "" : `${means(l)} `}${l.how === "boat" ? "Sleep near the harbour." : "Sleep on the way."}` }); };
  t.stays.forEach((s, i) => {
    const from = i ? t.stays[i - 1].place.short : start?.name, l = t.legs[i], to = s.place.short, permit = PERMITS[s.place.state]?.must && t.stays.findIndex((x) => x.place.state === s.place.state) === i ? " Carry your entry permit." : "";
    if (l?.nights) travel(l, from!, to);
    const drove = l && !l.nights && l.km > 0;
    out.push({ date: s.arrive, stop: i, title: drove ? `${capital(from!)} to ${to}` : `Arrive at ${to}`, text: `${drove ? `${capital(legText(l))}. ` : ""}${night(s, 1)}${permit}` });
    for (let k = 2; k <= s.nights; k++) out.push({ date: addDays(s.arrive, k - 1), stop: i, title: s.place.town ? `Rest at ${to}` : `All day at ${to}`, text: night(s, k) });
  });
  if (last < 0) return out;
  const s = t.stays[last], home = t.legs[last + 1];
  if (!home || !start) out.push({ date: s.leave, stop: null, title: `Leave ${s.place.short}`, text: "The trip ends here." });
  else {
    if (home.nights) travel(home, s.place.short, start.name);
    out.push({ date: t.end, stop: null, title: home.nights ? `Back ${where(start)}` : `${s.place.short} to ${start.name}`, text: `${home.nights ? "" : `${capital(legText(home))}. `}The trip ends here.` });
  }
  return out;
}
/** "in Delhi", or "near Delhi" for the visitor's own position */
export const where = (s: Start) => (s.name.startsWith("near ") ? s.name : `in ${s.name}`);

// ---------------------------------------------------------------- Warnings
/** What the months of the stay are like, with the first day in each. A day visit counts as one day. */
export function monthsOf(s: Stay): { month: number; first: string; status: Status }[] {
  const out: { month: number; first: string; status: Status }[] = [];
  for (const first of daysOf(s)) { const month = monthOf(first); if (out[out.length - 1]?.month !== month) out.push({ month, first, status: status(s.place, month) }); }
  return out;
}
const daysOf = (s: { arrive: string; nights: number }) => Array.from({ length: Math.max(1, s.nights) }, (_, k) => addDays(s.arrive, k));
/** The yearly closure this date falls in, if any. Both ends are shut days, and a closure can run over New Year. */
export function shutOn(p: Place, iso: string): [string, string] | undefined {
  const d = iso.slice(5);
  return p.closed_dates?.find(([a, b]) => (a <= b ? d >= a && d <= b : d >= a || d <= b));
}
/** We know that this park closes, but not on which day. Then the first and the last open month are the doubtful ones. */
const mayBeShut = (p: Place, month: number) => !!p.closing && p.open_months.includes(month) && !(p.open_months.includes((month % 12) + 1) && p.open_months.includes(((month + 10) % 12) + 1));
const dayMonth = (md: string) => `${+md.slice(3)} ${MONTHS_LONG[+md.slice(0, 2) - 1]}`;

/** The days of the week a free-text note plainly says are closed. "Open Monday to Sunday" and "runs Friday only" are not. */
export function closedDays(note: string): number[] {
  if (/^none\b/i.test(note)) return [];
  const parts = note.split(/[.;]\s/).filter((s) => !/\b(opens?|runs?|boats?)\b[^,]*?\b(mon|tues|wednes|thurs|fri|satur|sun)day/i.test(s) || /\bclosed\b/i.test(s));
  return DAYS.map((d, i) => (parts.some((s) => new RegExp(`\\b${d}s?\\b`, "i").test(s)) ? i : -1)).filter((i) => i >= 0);
}
/** The days of the stay, from the day you arrive to the day you leave, that fall on a weekly closing day. */
export const clashes = (s: Stay) => { const days = s.place.weekly ? closedDays(s.place.weekly) : []; return Array.from({ length: s.nights + 1 }, (_, k) => addDays(s.arrive, k)).filter((d) => days.includes(weekday(d))); };

/** The days of Holi and Diwali. They move every year, so add the next years here. Holi is two days: the bonfire at night, then the colours.
    Checked on public holiday lists on 1 January 2027. */
const FESTIVALS: Record<string, string[]> = {
  Holi: ["2027-03-22", "2027-03-23", "2028-03-10", "2028-03-11", "2029-02-28", "2029-03-01"],
  Diwali: ["2027-10-29", "2028-10-17", "2029-11-05"],
};
/** The festival on that day, if the park says it closes for it. */
export const festivalOn = (p: Place, iso: string) => p.festivals?.find((f) => FESTIVALS[f].includes(iso));
/** The festivals that a note plainly says the park is closed on. "Closed for a day or two around Holi" is too vague. */
export const festivalsIn = (note: string) => { const plain = note.split(/[.;]/).filter((s) => /\bclose[sd]?\b.*\bon\b/i.test(s)).join(" "); return [/\bHoli\b/.test(plain) ? "Holi" : "", /\b(Diwali|Deepawali)\b/.test(plain) ? "Diwali" : ""].filter(Boolean); };

/** How many days ahead booking opens, when a note says so plainly. Doubtful notes give null. */
export function daysAhead(note: string): number | null {
  if (/\b(was|were|not confirm|could not|may now|blocks|earlier)\b/i.test(note)) return null;
  const m = note.match(/\b(?:opens?|up to|about|\d+ to)\b[^.]{0,40}?\b(\d+|one|two|three) (day|month)s? (?:ahead|before the visit)/i) ?? note.match(/^(?:\d+ to )?(\d+) (day)s ahead/i);
  if (!m || /\bclose/i.test(m[0])) return null;
  const n = { one: 1, two: 2, three: 3 }[m[1].toLowerCase()] ?? +m[1];
  return m[2].toLowerCase() === "month" ? n * 30 : n;
}

/** What each state asks of visitors. One rule per state, checked on the official pages named here on 1 January 2027.
    `must`: nobody from outside the state gets in without it. */
export const PERMITS: Record<string, { must?: boolean; lead: string; text: string }> = {
  "Arunachal Pradesh": { must: true, lead: "You need an entry permit.", text: "Everyone from outside Arunachal Pradesh needs an Inner Line Permit. Get it before you travel, at eilp.arunachal.gov.in. Visitors from other countries need a different, stricter permit." },
  Nagaland: { must: true, lead: "You need an entry permit.", text: "Everyone from outside Nagaland needs an Inner Line Permit, in Dimapur too. Get it before you travel, at ilp.nagaland.gov.in. Visitors from other countries need one more permit." },
  Mizoram: { must: true, lead: "You need an entry permit.", text: "Everyone from outside Mizoram needs an Inner Line Permit. Get it before you travel, at ilp.mizoram.gov.in. Visitors from other countries need a different, stricter permit." },
  Manipur: { must: true, lead: "You need an entry permit.", text: "Everyone from outside Manipur needs an Inner Line Permit. Get it before you travel, at manipurilponline.mn.gov.in. Visitors from other countries need a different, stricter permit." },
  Lakshadweep: { must: true, lead: "You need an entry permit.", text: "Everyone from outside the islands needs one. Ask for it at lak.e-permit.utl.gov.in before you book anything. Visitors from other countries have stricter rules." },
  Sikkim: { lead: "Some places need a permit.", text: "Indian visitors need none for towns such as Gangtok and Pelling. North Sikkim, Nathula, other border areas and the high treks need one, and a registered travel agent gets it for you. Visitors from other countries need a permit to enter Sikkim at all." },
  Ladakh: { lead: "Pay the visitor fee first.", text: "Indian visitors need no Inner Line Permit here now. Register and pay the fee at lahdclehpermit.in, and carry the receipt. Visitors from other countries need a permit for areas such as Tso Moriri." },
};

export interface Warning { kind: "stop" | "closed" | "off" | "part" | "unsure" | "permit" | "alert" | "high" | "last" | "festival" | "weekly" | "booking"; lead: string; text: string }
const stopped = (t: string) => t.trim().replace(/[.\s]*$/, ".");
/** What is said in full only once in a trip: the rule of a state, and the advice about thin air. */
export const firstOf = (stays: Stay[], i: number) => ({ state: !stays.slice(0, i).some((x) => x.place.state === stays[i].place.state), high: !stays.slice(0, i).some((x) => (x.place.high_m ?? 0) > 2900) });
/** Everything to know about one stop, the most important first. */
export function warningsFor(s: Stay, now: string, first = { state: true, high: true }): Warning[] {
  const p = s.place, out: Warning[] = [], months = monthsOf(s), days = daysOf(s);
  const add = (kind: Warning["kind"], lead: string, text: string) => out.push({ kind, lead, text });
  if (p.alert_stop) add("stop", "Do not go for now.", stopped(p.warn ?? ""));
  else {
    const hit = days.find((d) => shutOn(p, d)), range = hit && shutOn(p, hit);
    if (range) add("closed", `Closed from ${dayMonth(range[0])} to ${dayMonth(range[1])} every year.`, hit === s.arrive ? "" : `You would still be here on ${dateText(hit!)}.`);
    for (const { month, first: day, status: st } of months) {
      const M = MONTHS_LONG[month - 1], from = day === s.arrive ? "" : ` You would still be here on ${dateText(day)}.`;
      if (st === "closed" && !range) add("closed", `Closed in ${M}.`, `${p.open_months.length ? `It is open ${monthList(p.open_months)}.` : ""}${from}`.trim());
      if (st === "off") add("off", `${M} is off season here.`, `We found no official closing date, so ask before you go.${from}`);
      if (st === "part") add("part", `Partly open in ${M}.`, `Only ${p.partly_open!.what} can be visited.${from}`);
    }
    if (months.some((m) => mayBeShut(p, m.month))) add("part", "Check the exact closing dates.", stopped(p.closing!));
    if (p.warn) add("alert", "Check before you go.", stopped(p.warn));
  }
  if (first.state && PERMITS[p.state]) add("permit", PERMITS[p.state].lead, PERMITS[p.state].text);
  if (p.access === "permission") add("permit", first.state && PERMITS[p.state]?.must ? "The park asks for a permit too." : "You need a permit.", "The guide says how to ask for one.");
  if (p.access === "unclear") add("unsure", "Visits not confirmed.", "We could not confirm that visitors are let in. Ask the forest office before you travel.");
  else if (months.some((m) => m.status === "unknown")) add("unsure", "Season dates not confirmed.", "Ask the park before you travel.");
  if (p.high_m && p.high_m > 2900) add("high", `${p.town ? "A town to rest in, high up" : "High up"}, at about ${big(Math.round(p.high_m / 100) * 100)} m.`, first.high
    ? "The air is thin and can make you ill. Take it slowly, and rest for a day or two before you go much higher. Ask a doctor first about small children, older people and anyone with a heart or lung illness."
    : "If anyone has a bad headache or feels sick, do not go higher.");
  if (p.last_part) add("last", "The last part:", stopped(p.last_part));
  if (p.alert_stop || shutOn(p, s.arrive) || months[0].status === "closed") return out; // nothing to book
  const feast = Array.from({ length: s.nights + 1 }, (_, k) => addDays(s.arrive, k)).filter((d) => festivalOn(p, d));
  if (feast.length) add("festival", `You are here at ${festivalOn(p, feast[0])}, ${spanText(feast[0], feast[feast.length - 1])}.`, "The park closes for it. Ask on which day, and plan your safari for another day.");
  if (p.weekly && !/^none\b/i.test(p.weekly)) {
    const shut = clashes(s);
    add("weekly", shut.length ? `You are here on ${shut.length > 2 ? "weekly closing days" : shut.map((d) => `${DAYS[weekday(d)]} ${+d.slice(8)}`).join(" and ")}.` : "Weekly closing:", `${shut.length ? "Weekly closing: " : ""}${stopped(p.weekly)}`);
  }
  const left = daysBetween(now, s.arrive);
  if (p.book && left >= 0) {
    const n = daysAhead(p.book), opens = n ? addDays(s.arrive, -n) : "", needed = !/^(none|no |not needed)/i.test(p.book);
    const when = !needed ? "" : left <= 3 ? "This is very soon. Online booking may be closed, so phone first." : opens > now ? `For your dates, booking opens about ${dateText(opens).slice(4)}.` : left < 14 ? "Popular dates may be full by now. Look for free places first." : opens ? "It is already open, and popular dates fill up. Check for free places before you plan the rest." : "";
    add("booking", "Booking:", `${when} ${stopped(p.book)}`.trim());
  }
  return out;
}

// ---------------------------------------------------------------- Suggestions
/** Open on every day of a stay, going by the month and the exact dates. A place we are unsure of does not count, nor one that people are told to keep away from. */
export const openFor = (p: Place, arrive: string, nights: number) => !p.access && !p.alert_stop && monthsOf({ place: p, nights, arrive, leave: arrive }).every((m) => (m.status === "best" || m.status === "open") && !mayBeShut(p, m.month)) && !daysOf({ arrive, nights }).some((d) => shutOn(p, d));

/** Parks near a closed one that are open on those dates: nearest first, with a head start for the well-known ones. */
export function swapsFor(s: Stay, places: Place[], taken: string[]): { place: Place; km: number }[] {
  return places.filter((p) => !p.town && !taken.includes(p.slug) && !p.warn && openFor(p, s.arrive, s.nights))
    .map((place) => ({ place, km: driveIn(monthOf(s.arrive), s.place, place)?.km ?? (isIsland(s.place) && isIsland(place) ? Math.round(distanceKm(s.place, place) / 10) * 10 : Infinity) }))
    .filter((x) => x.km <= 250).sort((a, b) => a.km + (isKnown(a.place.slug) ? 0 : 80) - (b.km + (isKnown(b.place.slug) ? 0 : 80))).slice(0, 2);
}

/** `to`: the stop number where it fits best, for a trip whose order is fixed. */
export interface Tip { place: Place; text: string; nights: number; to?: number }
/** What to add next. With no stops: parks at their best then, near the start. Later: open parks that add little travel. */
export function suggestions(trip: Trip, start: Start | null, places: Place[], at: (slug: string) => Place, many = 4): Tip[] {
  const month = monthOf(trip.on), stops = trip.stops.map((s) => at(s.slug)), taken = new Set(trip.stops.map((s) => s.slug));
  // Open from the first day to the last, because we do not know on which of them you will be there.
  const nights = Math.max(1, daysBetween(trip.on, timetable(trip, start, at).end));
  const pool = places.filter((p) => !p.town && !taken.has(p.slug) && !p.warn && openFor(p, trip.on, nights));
  /** Hours of driving, or null when it cannot be done in a day. */
  const hours = (a: Spot, b: Spot) => { const d = driveIn(month, a, b); return d && d.hours <= LONG_DRIVE ? d.hours : null; };
  const top = (p: Place) => (isKnown(p.slug) ? 0 : 1) + (status(p, month) === "best" ? 0 : 1);
  if (!stops.length) {
    const best = pool.filter((p) => status(p, month) === "best");
    if (!start) return best.sort((a, b) => knownRank(a.slug) - knownRank(b.slug)).slice(0, many).map((place) => ({ place, text: place.state, nights: 2 }));
    return best.map((place) => ({ place, d: driveIn(month, start, place) })).filter((x) => x.d && x.d.hours <= LONG_DRIVE).sort((a, b) => a.d!.hours + top(a.place) * 6 - b.d!.hours - top(b.place) * 6).slice(0, many).map(({ place, d }) => ({ place, text: `${capital(aboutKm(d!.km))} from ${start.name}`, nights: 2 }));
  }
  const line: Spot[] = [...(start ? [start] : []), ...stops, ...(start && trip.back ? [start] : [])];
  const extra = (p: Place) => {
    let least = Infinity, to = 0, day = 0; // day: hours at the wheel if you only look in and drive on
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[i + 1], ap = hours(a, p), pb = b ? hours(p, b) : 0, ab = b ? hours(a, b) : 0;
      if (ap === null || pb === null || ab === null) continue;
      // Between two places: the way round through the park, less the direct way. At the end of the line: just the way there.
      if (ap + pb - ab < least) { least = ap + pb - ab; to = i + (start ? 0 : 1); day = ap + pb; }
    }
    return { more: Math.max(0, least), to, day };
  };
  return pool.map((place) => ({ place, ...extra(place) })).filter((x) => x.more <= 5).sort((a, b) => a.more + top(a.place) * 1.5 - b.more - top(b.place) * 1.5).slice(0, many)
    .map(({ place, more, to, day }) => (more < 0.5 && day <= LONG_DRIVE ? { place, text: "On the way, for a day visit", nights: 0, to } : { place, text: `Adds ${aboutHours(more)} of driving`, nights: 2, to }));
}

// ---------------------------------------------------------------- Ready-made trips
/** `months`: go only then. `fixed`: keep this order, because the nights at the start are there to get used to thin air.
    `also`: months when it is not at its best but still a good trip. Without it, a trip is shown only at its best: open is not enough when it is 45 degrees in June. */
interface Ready { title: string; from: string; stops: [string, number][]; months?: number[]; also?: number[]; fixed?: boolean }
/** Trips we would send our own family on: no day of more than about 8 hours on the road, and no park with an alert. */
const READY: Ready[] = [
  { title: "Lions, blackbuck and wild asses", from: "ahmedabad", stops: [["gir", 2], ["velavadar", 1], ["little-rann-of-kutch", 2]] },
  { title: "Two tiger forests from Jabalpur", from: "jabalpur", stops: [["kanha", 3], ["bandhavgarh", 2]] },
  { title: "Rhinos and wild elephants in Assam", from: "guwahati", stops: [["manas", 2], ["kaziranga", 3]] },
  { title: "Forests and green hills of Kerala", from: "kochi", stops: [["periyar", 2], ["eravikulam", 2], ["thattekad", 0]] },
  { title: "Tigers and birds near Jaipur", from: "jaipur", stops: [["ranthambore", 2], ["keoladeo", 1]] },
  { title: "Crocodiles and a lake full of birds", from: "bhubaneswar", stops: [["bhitarkanika", 2], ["chilika", 2]] },
  { title: "Forests below the eastern Himalaya", from: "siliguri", stops: [["gorumara", 2], ["jaldapara", 2]] },
  { title: "River birds and forest elephants", from: "mysuru", also: [6, 7, 8, 9], stops: [["ranganathittu", 0], ["bandipur", 2], ["mudumalai", 1]] },
  // Three nights in Leh before going up, as Changthang's own guide asks. By June the roads are clear, and by October it is too cold.
  { title: "A high lake in Ladakh", from: "leh", months: [6, 7, 8, 9], fixed: true, stops: [["town-leh", 3], ["changthang", 2]] },
  // Goes up slowly through Kinnaur, and rests two nights in Kaza before Kibber. Not in July and August, when rain brings rocks down on this road.
  { title: "Cold desert valleys of Spiti", from: "shimla", months: [6, 9], fixed: true, stops: [["town-sarahan", 1], ["town-kalpa", 1], ["town-tabo", 1], ["pin-valley", 0], ["town-kaza", 2], ["kibber", 1]] },
];
export interface ReadyTrip { title: string; trip: Trip }
/** Up to three trips that start in the next three to twelve weeks, which leaves time to book. Those at their best come first, in list order. */
export function readyTrips(now: string, at: (slug: string) => Place | undefined, many = 3): ReadyTrip[] {
  const first = nextSaturday(addDays(now, 20)), found: { title: string; trip: Trip; rank: number }[] = [];
  for (const r of READY) {
    if (r.stops.some(([s]) => !at(s) || at(s)!.warn)) continue;
    const start = startOf(r.from)!, get = at as (s: string) => Place, listed = r.stops.map(([slug, nights]) => ({ slug, nights }));
    const stops = r.fixed ? listed : sortStops(listed, start, true, get);
    let open: Trip | null = null, best: Trip | null = null;
    for (let week = 0; week < 10 && !best; week++) {
      const trip: Trip = { from: r.from, on: addDays(first, week * 7), back: true, stops, own: !!r.fixed }, { stays, end } = timetable(trip, start, get);
      if (r.months && ![trip.on, end].every((d) => r.months!.includes(monthOf(d)))) continue;
      if (!stays.every((s) => openFor(s.place, s.arrive, s.nights))) continue;
      if (r.also?.includes(monthOf(trip.on))) open ??= trip;
      if (stays.every((s) => s.place.town || monthsOf(s).every((m) => m.status === "best"))) best = trip;
    }
    if (best ?? open) found.push({ title: r.title, trip: (best ?? open)!, rank: best ? 0 : 1 });
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, many);
}

// ---------------------------------------------------------------- Links
/** The whole trip as an address, such as /trip#from=ahmedabad&on=2027-02-06&stops=gir.2,velavadar.1.
    A browser never sends the part behind the # to a website, so our server does not see who goes where and when.
    A start from the visitor's own position becomes the nearest city, so sharing a trip never gives away someone's home. */
export function toLink(t: Trip): string {
  const at = asCity(t.from);
  return `/trip#${[at && `from=${at}`, `on=${t.on}`, `stops=${t.stops.map((s) => `${s.slug}.${s.nights}`).join(",")}`, !t.back && "back=0"].filter(Boolean).join("&")}`;
}
/** Reads such an address, and the older kind with a ? in place of the #. Anything we do not understand is left out. Null when it holds no trip.
    `lost` says, in words, what did not fit or is not in our list. */
export function fromLink(part: string, at: (slug: string) => Place | undefined, now: string): { trip: Trip; lost: string } | null {
  const q = new URLSearchParams(part.replace(/^[?#]/, "")), asked = [...new Map((q.get("stops") ?? "").split(",").filter(Boolean).map((x) => { const [slug, n] = x.split("."); return [slug, { slug, nights: n ? +n : NaN }]; })).values()];
  const trip = tidyTrip({ from: asCity(q.get("from") ?? ""), on: q.get("on"), back: q.get("back") !== "0", stops: asked }, at, now);
  if (!trip) return null;
  const known = asked.filter((s) => at(s.slug)).length, strange = asked.length - known, over = known - trip.stops.length;
  const lost = [over ? `This link had ${asked.length} stops. A trip can hold ${MOST}, so the last ${over === 1 ? "one was" : `${over} were`} left out.` : "", strange ? `${strange === 1 ? "One place in this link is" : `${strange} places in this link are`} not in our list, and had to be left out.` : ""].filter(Boolean).join(" ");
  return { trip, lost };
}
/** Makes a trip from a link or from this device's memory safe to use. */
export function tidyTrip(raw: any, at: (slug: string) => Place | undefined, now: string): Trip | null {
  const seen = new Set<string>(), nights = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.min(LONGEST, Math.max(0, Math.round(n))) : 2);
  const stops: Stop[] = (Array.isArray(raw?.stops) ? raw.stops : []).filter((s: any) => s && at(s.slug) && !seen.has(s.slug) && seen.add(s.slug)).slice(0, MOST).map((s: any) => ({ slug: s.slug, nights: nights(s.nights) }));
  if (!stops.length) return null;
  const from = typeof raw.from === "string" && startOf(raw.from) ? raw.from : "", start = startOf(from), back = raw.back !== false;
  const spots = (l: Stop[]) => l.map((s) => at(s.slug)!);
  // A link does not say who chose the order. If another order is quicker, someone chose this one. A town to rest in always comes before the climb.
  const own = raw.own ?? (stops.some((s) => at(s.slug)!.town) || totalCost(start, spots(stops), back) > totalCost(start, spots(sortStops(stops, start, back, (s) => at(s)!)), back) + 1e-9);
  return { from, on: isDate(raw.on) && raw.on <= addDays(now, LAST_DAY) ? raw.on : firstDay(now), back, stops, own: !!own };
}

/** Google Maps, from gate to gate. Null when part of the trip has no road. */
export function googleRoute(trip: Trip, start: Start | null, at: (slug: string) => Place): string | null {
  const line: Spot[] = [...(start ? [start] : []), ...trip.stops.map((s) => at(s.slug)), ...(start && trip.back ? [start] : [])];
  if (line.length < 2 || line.slice(1).some((b, i) => !drive(line[i], b))) return null;
  const p = (s: Spot) => `${s.lat},${s.lng}`, mid = line.slice(1, -1);
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: p(line[0]), destination: p(line[line.length - 1]), ...(mid.length && { waypoints: mid.map(p).join("|") }), travelmode: "driving" })}`;
}

// ---------------------------------------------------------------- Used when the site is built
/** The first two sentences of a long note, or one if two are too long. The guide has the rest. */
export function shorten(t: string | null | undefined, most = 220): string | undefined {
  const all = t?.trim();
  if (!all || all.length <= most) return all || undefined;
  const parts = all.match(/[^.]+(?:\.(?=\S)[^.]+)*\.?\s*/g) ?? [all];
  let out = parts[0];
  for (const x of parts.slice(1)) { if ((out + x).length > most) break; out += x; }
  return out.trim();
}
/** "16 June – 15 October every year" as [["06-16", "10-15"]]. Only when the note begins with the dates. */
export function closureDates(note: string | null | undefined): [string, string][] | undefined {
  const m = note?.match(/^(?:usually |about |closed (?:from )?)?(\d{1,2}) ([A-Z][a-z]+)\s*(?:–|-|to)\s*(\d{1,2}) ([A-Z][a-z]+)/i), month = (t: string) => MONTHS_LONG.findIndex((x) => x.toLowerCase() === t.toLowerCase()) + 1;
  const two = (n: number | string) => String(n).padStart(2, "0");
  return m && month(m[2]) && month(m[4]) ? [[`${two(month(m[2]))}-${two(m[1])}`, `${two(month(m[4]))}-${two(m[3])}`]] : undefined;
}
