/** Everything about a trip across several parks that is not drawing: the best order, the dates, the warnings, the link.
    Only plain functions here, so they can be tested without a browser. */
import { CITIES, distanceKm, drive, isIsland, type Spot } from "./geo";
import { isKnown, knownRank } from "./known";
import { MONTHS, MONTHS_LONG, monthList } from "./labels";
import { status, type Season, type Status } from "./season";

/** What the trip page knows about a park. Kept small: about 560 of these are sent with the page. */
export interface Place extends Season, Spot {
  slug: string; name: string; short: string; state: string;
  /** The first gate's nearest station and airport, each with its distance in km when we know it. */
  rail?: [string, number?]; air?: [string, number?];
  warn?: string; weekly?: string; book?: string;
  /** The yearly closure as [month, day, month, day], when our notes begin with plain dates. */
  shut?: number[];
}
export interface Stop { slug: string; nights: number }
export interface Trip {
  /** A city such as "ahmedabad", a position such as "23.02,72.57", or "" when not chosen yet. */
  from: string;
  on: string; // the day you leave, as YYYY-MM-DD
  back: boolean; // come back to the start
  stops: Stop[];
  own: boolean; // the person chose the order by hand, so leave it alone
}
export const MOST = 8, LONGEST = 7;
/** More driving than this in one go takes a day of its own. */
export const LONG_DRIVE = 8;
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
/** "Sat 6 Feb", or "Saturday 6 February" when `long`. */
export const dateText = (iso: string, long = false) => `${long ? DAYS[weekday(iso)] : DAYS[weekday(iso)].slice(0, 3)} ${+iso.slice(8)} ${(long ? MONTHS_LONG : MONTHS)[monthOf(iso) - 1]}`;
export const isDate = (t: unknown): t is string => typeof t === "string" && /^20\d\d-\d\d-\d\d$/.test(t) && !Number.isNaN(num(t)) && addDays(t, 0) === t;
export function today(now = new Date()) { return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10); }
export const nextSaturday = (iso: string) => addDays(iso, (6 - weekday(iso) + 7) % 7 || 7);

// ---------------------------------------------------------------- Where the trip starts
export const cityId = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
export interface Start extends Spot { name: string }
const nearestCity = (s: Spot) => [...CITIES].sort((a, b) => distanceKm(s, a) - distanceKm(s, b))[0];
/** True when a position is in or close to India. Our rough driving times mean nothing elsewhere. */
export const inIndia = (s: Spot) => distanceKm(s, nearestCity(s)) < 400;
export function startOf(from: string): Start | null {
  const city = CITIES.find((c) => cityId(c.name) === from);
  if (city) return { name: city.name, lat: city.lat, lng: city.lng };
  const m = from.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const spot = { lat: +m[1], lng: +m[2] };
  return inIndia(spot) ? { ...spot, name: `near ${nearestCity(spot).name}` } : null;
}

// ---------------------------------------------------------------- Getting from one place to the next
/** road: a drive. long: too far to drive in a day. fly: to or from the islands. boat: from island to island, by ferry, bus or a short flight. */
export interface Leg { how: "road" | "long" | "fly" | "boat"; km: number; hours: number }
export function legBetween(a: Spot, b: Spot): Leg {
  const d = drive(a, b);
  if (d) return { how: d.hours > LONG_DRIVE ? "long" : "road", ...d };
  const line = distanceKm(a, b), near = isIsland(a) && isIsland(b) && line < 700;
  return { how: near ? "boat" : "fly", km: Math.round(line / 10) * 10, hours: FLIGHT_COST + line / PLANE_SPEED };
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
/** `legs[i]` is the way to stop i. One more leg at the end goes home. A leg is null when there is no start yet. */
export interface Timetable { stays: Stay[]; legs: (Leg | null)[]; end: string; days: number; km: number; hours: number; flights: number; boats: number }
export function timetable(trip: Trip, start: Start | null, at: (slug: string) => Place): Timetable {
  const stays: Stay[] = [], legs: (Leg | null)[] = [];
  let day = trip.on, here: Spot | null = start;
  const go = (to: Spot | null) => {
    const l = here && to ? legBetween(here, to) : null;
    legs.push(l);
    // You travel on the day you leave. When the way is long, you arrive the day after.
    if (l && l.how !== "road") day = addDays(day, 1);
  };
  for (const s of trip.stops) {
    const place = at(s.slug);
    go(place);
    const leave = addDays(day, s.nights);
    stays.push({ place, nights: s.nights, arrive: day, leave });
    day = leave; here = place;
  }
  if (trip.back && start && stays.length) go(start);
  const road = legs.filter((l) => l && (l.how === "road" || l.how === "long")) as Leg[];
  return { stays, legs, end: day, days: daysBetween(trip.on, day) + 1, km: road.reduce((n, l) => n + l.km, 0), hours: road.reduce((n, l) => n + l.hours, 0), flights: legs.filter((l) => l?.how === "fly").length, boats: legs.filter((l) => l?.how === "boat").length };
}

const big = (n: number) => n.toLocaleString("en-IN");
export const aboutKm = (km: number) => `about ${big(km)} km`;
export const aboutHours = (h: number) => `about ${h === 1 ? "1 hour" : h === 0.5 ? "half an hour" : `${h} hours`}`;
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
export const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** "about 330 km, about 6.5 hours by road" */
export const legText = (l: Leg) => l.how === "fly" ? `a flight, ${aboutKm(l.km)}` : l.how === "boat" ? `between the islands, ${aboutKm(l.km)}` : `${aboutKm(l.km)}, ${aboutHours(l.hours)} by road`;

/** For a leg that is too far to drive: which station and airport to look for at each end that is a park. */
export function rideTips(l: Leg, a: Place | null, b: Place | null): string[] {
  if (l.how === "road") return [];
  const spot = (x?: [string, number?]) => (x ? `${x[0]}${x[1] ? `, about ${x[1]} km away` : ""}` : "");
  return [a, b].flatMap((p) => {
    if (!p) return [];
    const rail = l.how === "long" && p.rail ? `the nearest station is ${spot(p.rail)}` : "", air = p.air ? `the nearest airport is ${spot(p.air)}` : "";
    return rail || air ? [`For ${p.short}, ${[rail, air].filter(Boolean).join(", and ")}.`] : [`We have no station or airport for ${p.short} yet.`];
  });
}

export interface Day { date: string; title: string; text: string; stop: number | null }
/** The whole trip, one line for each day. */
export function dayByDay(t: Timetable, start: Start | null): Day[] {
  const out: Day[] = [], last = t.stays.length - 1;
  const night = (s: Stay, k: number) => (s.nights === 1 ? "1\u00a0night here." : `Night\u00a0${k}\u00a0of\u00a0${s.nights}.`);
  t.stays.forEach((s, i) => {
    const from = i ? t.stays[i - 1].place.short : start?.name, leg = t.legs[i];
    if (leg && leg.how !== "road") {
      out.push({ date: addDays(s.arrive, -1), stop: null, title: `Travel day: ${from} to ${s.place.short}`, text: travelDay(leg) });
      out.push({ date: s.arrive, stop: i, title: `Arrive at ${s.place.short}`, text: night(s, 1) });
    } else out.push({ date: s.arrive, stop: i, title: leg ? `${capital(from!)} to ${s.place.short}` : `Arrive at ${s.place.short}`, text: `${leg ? `${capital(legText(leg))}. ` : ""}${night(s, 1)}` });
    for (let k = 2; k <= s.nights; k++) out.push({ date: addDays(s.arrive, k - 1), stop: i, title: `All day at ${s.place.short}`, text: night(s, k) });
  });
  if (last < 0) return out;
  const s = t.stays[last], home = t.legs[last + 1];
  if (!home || !start) out.push({ date: s.leave, stop: null, title: `Leave ${s.place.short}`, text: "The trip ends here." });
  else if (home.how === "road") out.push({ date: s.leave, stop: null, title: `${s.place.short} to ${start.name}`, text: `${capital(legText(home))}. The trip ends here.` });
  else out.push({ date: s.leave, stop: null, title: `Travel day: ${s.place.short} to ${start.name}`, text: travelDay(home) }, { date: t.end, stop: null, title: `Back ${start.name.startsWith("near ") ? start.name : `in ${start.name}`}`, text: "The trip ends here." });
  return out;
}
const travelDay = (l: Leg) => l.how === "long" ? `${capital(aboutKm(l.km))}, too far to drive in a day. Take a train or a flight, and sleep on the way or near the station.` : l.how === "fly" ? `${capital(legText(l))}. Keep the whole day for it, and sleep near the airport.` : `${capital(legText(l))}. Keep the whole day for it: ferries fill up and wait for the weather.`;

// ---------------------------------------------------------------- Warnings
/** What the months of the stay are like, with the first night in each. */
export function monthsOf(s: Stay): { month: number; first: string; status: Status }[] {
  const out: { month: number; first: string; status: Status }[] = [];
  for (let k = 0; k < s.nights; k++) { const first = addDays(s.arrive, k), month = monthOf(first); if (out[out.length - 1]?.month !== month) out.push({ month, first, status: status(s.place, month) }); }
  return out;
}
/** Is this date inside the park's yearly closure? The closure can run over New Year. */
function isShut(p: Place, iso: string) {
  if (!p.shut) return false;
  const [m1, d1, m2, d2] = p.shut, at = monthOf(iso) * 100 + +iso.slice(8), a = m1 * 100 + d1, b = m2 * 100 + d2;
  return a <= b ? at >= a && at <= b : at >= a || at <= b;
}
/** The days of the week a free-text note plainly says are closed. "Open Monday to Sunday" and "runs Friday only" are not. */
export function closedDays(note: string): number[] {
  if (/^none\b/i.test(note)) return [];
  const parts = note.split(/[.;]\s/).filter((s) => !/\b(opens?|runs?|boats?)\b[^,]*?\b(mon|tues|wednes|thurs|fri|satur|sun)day/i.test(s) || /\bclosed\b/i.test(s));
  return DAYS.map((d, i) => (parts.some((s) => new RegExp(`\\b${d}s?\\b`, "i").test(s)) ? i : -1)).filter((i) => i >= 0);
}
/** The days of the stay, from the day you arrive to the day you leave, that fall on a weekly closing day. */
export const clashes = (s: Stay) => { const days = s.place.weekly ? closedDays(s.place.weekly) : []; return Array.from({ length: s.nights + 1 }, (_, k) => addDays(s.arrive, k)).filter((d) => days.includes(weekday(d))); };

/** How many days ahead booking opens, when a note says so plainly. Doubtful notes give null. */
export function daysAhead(note: string): number | null {
  if (/\b(was|were|not confirm|could not|may now|blocks|earlier)\b/i.test(note)) return null;
  const m = note.match(/\b(?:opens?|up to|about|\d+ to)\b[^.]{0,40}?\b(\d+|one|two|three) (day|month)s? (?:ahead|before the visit)/i) ?? note.match(/^(?:\d+ to )?(\d+) (day)s ahead/i);
  if (!m || /\bclose/i.test(m[0])) return null;
  const n = { one: 1, two: 2, three: 3 }[m[1].toLowerCase()] ?? +m[1];
  return m[2].toLowerCase() === "month" ? n * 30 : n;
}

export interface Warning { kind: "closed" | "off" | "part" | "unsure" | "permit" | "alert" | "weekly" | "booking"; lead: string; text: string }
const stopped = (t: string) => t.trim().replace(/[.\s]*$/, ".");
export function warningsFor(s: Stay, now: string): Warning[] {
  const p = s.place, out: Warning[] = [], months = monthsOf(s);
  const add = (kind: Warning["kind"], lead: string, text: string) => out.push({ kind, lead, text });
  for (const { month, first, status: st } of months) {
    const M = MONTHS_LONG[month - 1], from = first === s.arrive ? "" : ` You would still be here on ${dateText(first)}.`;
    if (st === "closed") add("closed", `Closed in ${M}.`, `${p.open_months.length ? `It is open ${monthList(p.open_months)}.` : ""}${from}`.trim());
    if (st === "off") add("off", `${M} is off season here.`, `We found no official closing date, so ask before you go.${from}`);
    if (st === "part") add("part", `Partly open in ${M}.`, `Only ${p.partly_open!.what} can be visited.${from}`);
  }
  if (!out.length && p.shut) {
    const hit = Array.from({ length: s.nights }, (_, k) => addDays(s.arrive, k)).find((d) => isShut(p, d)), [m1, d1, m2, d2] = p.shut;
    if (hit) add("closed", `Closed on ${dateText(hit)}.`, `The yearly closure is usually ${d1} ${MONTHS_LONG[m1 - 1]} to ${d2} ${MONTHS_LONG[m2 - 1]}.`);
  }
  if (p.access === "unclear") add("unsure", "Visits not confirmed.", "We could not confirm that visitors are let in. Ask the forest office before you travel.");
  else if (months.some((m) => m.status === "unknown")) add("unsure", "Season dates not confirmed.", "Ask the park before you travel.");
  if (p.access === "permission") add("permit", "You need a permit.", "The guide says how to ask for one.");
  if (p.warn) add("alert", "Check before you go.", stopped(p.warn));
  if (p.weekly && !/^none\b/i.test(p.weekly)) {
    const days = clashes(s);
    add("weekly", days.length ? `You are here on ${days.length > 2 ? "weekly closing days" : days.map((d) => `${DAYS[weekday(d)]} ${+d.slice(8)}`).join(" and ")}.` : "Weekly closing:", `${days.length ? "Weekly closing: " : ""}${stopped(p.weekly)}`);
  }
  if (p.book) {
    const n = daysAhead(p.book), opens = n ? addDays(s.arrive, -n) : "";
    add("booking", "Booking:", `${stopped(p.book)}${n ? (opens <= now ? " Your dates should be open for booking now." : ` For your dates, booking opens about ${+opens.slice(8)} ${MONTHS_LONG[monthOf(opens) - 1]}.`) : ""}`);
  }
  return out;
}

// ---------------------------------------------------------------- Suggestions
/** Open on every night of a stay, going by the month and the yearly closure. Places we are unsure of do not count. */
export const openFor = (p: Place, arrive: string, nights: number) => !p.access && monthsOf({ place: p, nights, arrive, leave: arrive }).every((m) => m.status === "best" || m.status === "open") && !Array.from({ length: nights }, (_, k) => addDays(arrive, k)).some((d) => isShut(p, d));

/** Parks near a closed one that are open on those dates: nearest first, with a head start for the well-known ones. */
export function swapsFor(s: Stay, places: Place[], taken: string[]): { place: Place; km: number }[] {
  return places.filter((p) => !taken.includes(p.slug) && !p.warn && openFor(p, s.arrive, s.nights))
    .map((place) => ({ place, km: drive(s.place, place)?.km ?? (isIsland(s.place) && isIsland(place) ? Math.round(distanceKm(s.place, place) / 10) * 10 : Infinity) }))
    .filter((x) => x.km <= 400).sort((a, b) => a.km + (isKnown(a.place.slug) ? 0 : 80) - (b.km + (isKnown(b.place.slug) ? 0 : 80))).slice(0, 2);
}

export interface Tip { place: Place; text: string }
/** What to add next. With no stops: parks at their best then, near the start. Later: open parks that add little travel. */
export function suggestions(trip: Trip, start: Start | null, places: Place[], at: (slug: string) => Place, many = 4): Tip[] {
  const month = monthOf(trip.on), stops = trip.stops.map((s) => at(s.slug)), taken = new Set(trip.stops.map((s) => s.slug));
  // Open from the first day to the last, because we do not know on which of them you will be there.
  const nights = Math.max(1, daysBetween(trip.on, timetable(trip, start, at).end));
  const pool = places.filter((p) => !taken.has(p.slug) && !p.warn && openFor(p, trip.on, nights));
  const top = (p: Place) => (isKnown(p.slug) ? 0 : 1) + (status(p, month) === "best" ? 0 : 1);
  if (!stops.length) {
    const best = pool.filter((p) => status(p, month) === "best");
    if (!start) return best.sort((a, b) => knownRank(a.slug) - knownRank(b.slug)).slice(0, many).map((place) => ({ place, text: place.state }));
    return best.map((place) => ({ place, d: drive(start, place) })).filter((x) => x.d && x.d.hours <= 12).sort((a, b) => a.d!.hours + top(a.place) * 6 - b.d!.hours - top(b.place) * 6).slice(0, many).map(({ place, d }) => ({ place, text: `${capital(aboutKm(d!.km))} from ${start.name}` }));
  }
  const line: Spot[] = [...(start ? [start] : []), ...stops, ...(start && trip.back ? [start] : [])];
  const extra = (p: Place) => {
    let least = Infinity;
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[i + 1], ap = drive(a, p), pb = b ? drive(p, b) : null;
      if (!ap || (b && !pb)) continue;
      // Between two places: the way round through the park, less the direct way. At the end of the line: just the way there.
      if (b && !drive(a, b)) continue;
      const more = b ? ap.hours + pb!.hours - drive(a, b)!.hours : ap.hours;
      least = Math.min(least, more);
    }
    return Math.max(0, least);
  };
  return pool.map((place) => ({ place, more: extra(place) })).filter((x) => x.more <= 5).sort((a, b) => a.more + top(a.place) * 1.5 - b.more - top(b.place) * 1.5).slice(0, many)
    .map(({ place, more }) => ({ place, text: more < 0.5 ? "On the way, hardly any extra driving" : `Adds ${aboutHours(more)} of driving` }));
}

// ---------------------------------------------------------------- Ready-made trips
interface Ready { title: string; from: string; stops: [string, number][] }
const READY: Ready[] = [
  { title: "Lions, blackbuck and wild asses", from: "ahmedabad", stops: [["gir", 2], ["velavadar", 1], ["little-rann-of-kutch", 2]] },
  { title: "Tiger forests of central India", from: "nagpur", stops: [["pench", 2], ["kanha", 2], ["bandhavgarh", 2]] },
  { title: "Three forests by the Nilgiri hills", from: "mysuru", stops: [["bandipur", 2], ["nagarhole", 2], ["mudumalai", 1]] },
  { title: "Rhinos and wild elephants in Assam", from: "guwahati", stops: [["manas", 2], ["kaziranga", 3]] },
  { title: "Tigers and birds near Jaipur", from: "jaipur", stops: [["ranthambore", 2], ["keoladeo", 1]] },
  { title: "High valleys around Leh", from: "leh", stops: [["hemis", 2], ["changthang", 3]] },
  { title: "Cold desert valleys of Spiti", from: "shimla", stops: [["pin-valley", 2], ["kibber", 2]] },
  { title: "River birds and forest elephants", from: "mysuru", stops: [["ranganathittu", 1], ["nagarhole", 2], ["bandipur", 1]] },
  { title: "Forests and lakes of Kerala", from: "kochi", stops: [["periyar", 2], ["eravikulam", 1], ["parambikulam", 1]] },
];
export interface ReadyTrip { title: string; trip: Trip }
/** Three trips that start in three weeks or more, which leaves time to book, and where every park is open. In list order, those at their best in the next ten weeks come first. */
export function readyTrips(now: string, at: (slug: string) => Place | undefined, many = 3): ReadyTrip[] {
  const first = nextSaturday(addDays(now, 20)), found: { title: string; trip: Trip; rank: number }[] = [];
  for (const r of READY) {
    if (r.stops.some(([s]) => !at(s))) continue;
    const start = startOf(r.from)!, get = at as (s: string) => Place;
    const stops = sortStops(r.stops.map(([slug, nights]) => ({ slug, nights })), start, true, get);
    let open: Trip | null = null, best: Trip | null = null;
    for (let week = 0; week < 10 && !best; week++) {
      const trip: Trip = { from: r.from, on: addDays(first, week * 7), back: true, stops, own: false }, stays = timetable(trip, start, get).stays;
      if (!stays.every((s) => openFor(s.place, s.arrive, s.nights))) continue;
      open ??= trip;
      if (stays.every((s) => monthsOf(s).every((m) => m.status === "best"))) best = trip;
    }
    if (best ?? open) found.push({ title: r.title, trip: (best ?? open)!, rank: best ? 0 : 1 });
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, many);
}

// ---------------------------------------------------------------- Links
/** The whole trip as an address, such as /trip?from=ahmedabad&on=2027-02-06&stops=gir.2,velavadar.1.
    A position is rounded to about 10 km, so sharing a trip never gives away someone's home. */
export function toLink(t: Trip): string {
  const at = t.from.includes(",") ? t.from.split(",").map((x) => (+x).toFixed(1)).join(",") : t.from;
  return `/trip?${[at && `from=${at}`, `on=${t.on}`, `stops=${t.stops.map((s) => `${s.slug}.${s.nights}`).join(",")}`, !t.back && "back=0"].filter(Boolean).join("&")}`;
}
/** Reads such an address. Anything we do not understand is left out. Null when it holds no trip. */
export function fromLink(search: string, at: (slug: string) => Place | undefined, now: string): Trip | null {
  const q = new URLSearchParams(search);
  return tidyTrip({ from: q.get("from"), on: q.get("on"), back: q.get("back") !== "0", stops: (q.get("stops") ?? "").split(",").map((x) => { const [slug, n] = x.split("."); return { slug, nights: +n }; }) }, at, now);
}
/** Makes a trip from a link or from the phone's memory safe to use. */
export function tidyTrip(raw: any, at: (slug: string) => Place | undefined, now: string): Trip | null {
  const seen = new Set<string>();
  const stops: Stop[] = (Array.isArray(raw?.stops) ? raw.stops : []).filter((s: any) => s && at(s.slug) && !seen.has(s.slug) && seen.add(s.slug)).slice(0, MOST).map((s: any) => ({ slug: s.slug, nights: Math.min(LONGEST, Math.max(1, Math.round(+s.nights) || 2)) }));
  if (!stops.length) return null;
  const from = typeof raw.from === "string" && startOf(raw.from) ? raw.from : "", start = startOf(from), back = raw.back !== false;
  const spots = (l: Stop[]) => l.map((s) => at(s.slug)!);
  // A link does not say who chose the order. If another order is quicker, someone chose this one.
  const own = raw.own ?? totalCost(start, spots(stops), back) > totalCost(start, spots(sortStops(stops, start, back, (s) => at(s)!)), back) + 1e-9;
  return { from, on: isDate(raw.on) ? raw.on : nextSaturday(now), back, stops, own: !!own };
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
/** "16 June – 15 October every year" as [6, 16, 10, 15]. Only when the note begins with the dates. */
export function closureDates(note: string | null | undefined): number[] | undefined {
  const m = note?.match(/^(?:usually |about |closed (?:from )?)?(\d{1,2}) ([A-Z][a-z]+)\s*(?:–|-|to)\s*(\d{1,2}) ([A-Z][a-z]+)/i), month = (t: string) => MONTHS_LONG.findIndex((x) => x.toLowerCase() === t.toLowerCase()) + 1;
  return m && month(m[2]) && month(m[4]) ? [month(m[2]), +m[1], month(m[4]), +m[3]] : undefined;
}
