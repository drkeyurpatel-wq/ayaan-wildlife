/** How far and how long a drive is, worked out on the phone. The roads themselves are in roads.ts. */
import { distanceKm, isIsland, type Spot } from "./geo";
import { HILLS, LOW_HILLS, MAINLAND, ONE_WAY_IN, ROADS, TOWNS, WALLS } from "./roads";

/** The one big island with a town, an airport and roads to drive: South Andaman, from Chidiya Tapu to Mount Harriet and Wandoor. */
const onSouthAndaman = (p: Spot) => p.lat > 11.45 && p.lat < 11.8 && p.lng > 92.56 && p.lng < 92.745;

/** A drive. `hills` is true when much of it is on slow mountain roads, where a long day is tiring and nobody should drive after dark. */
export interface Drive { km: number; hours: number; hills: boolean }
/** A way being added up. `slow` is how many of its hours are on hill roads. */
interface Way { km: number; hours: number; slow: number }
const join = (a: Way, b: Way): Way => ({ km: a.km + b.km, hours: a.hours + b.hours, slow: a.slow + b.slow });

/** Is the point inside the outline? Draw a line from it to the east: inside, the line crosses the outline an odd number of times. */
function inside(p: Spot, outline: [number, number][]): boolean {
  let odd = false;
  outline.forEach(([lat, lng], i) => {
    const [lat2, lng2] = outline[(i || outline.length) - 1];
    if (lat > p.lat !== lat2 > p.lat && p.lng < ((lng2 - lng) * (p.lat - lat)) / (lat2 - lat) + lng) odd = !odd;
  });
  return odd;
}
/** True when a place is in India, on the mainland or the islands. Our rough driving times mean nothing elsewhere. */
export const inIndia = (p: Spot) => inside(p, MAINLAND) || (p.lat > 6.5 && p.lat < 14 && p.lng > 92 && p.lng < 94.5) || (p.lat > 8 && p.lat < 12.6 && p.lng > 71.5 && p.lng < 74.2);
const inHills = (p: Spot) => HILLS.some((h) => inside(p, h));

/** Every short line we must not cross: the walls, and for a straight line over the plains also the edges of the high hills. */
const pieces = (lines: [number, number][][]) => lines.flatMap((line) => line.slice(1).map((end, i) => [...line[i], ...end]));
/** A square of about 15 km round a town that has only one way in. */
const fence = (town: string): [number, number][] => { const [lat, lng] = TOWNS[town], r = 0.07; return [[lat - r, lng - r], [lat - r, lng + r], [lat + r, lng + r], [lat + r, lng - r], [lat - r, lng - r]]; };
const LINES = /* @__PURE__ */ [...WALLS.map((line) => line.map((p) => (typeof p === "string" ? TOWNS[p] : p))), ...ONE_WAY_IN.map(fence)];
const WALL = /* @__PURE__ */ pieces(LINES), WALL_OR_HILLS = /* @__PURE__ */ pieces([...LINES, ...HILLS.map((h) => [...h, h[0]])]);
/** Which side of the line a to b is c on? More than 0 is one side, less than 0 is the other. */
const side = (aLat: number, aLng: number, bLat: number, bLng: number, cLat: number, cLng: number) => (bLng - aLng) * (cLat - aLat) - (bLat - aLat) * (cLng - aLng);
/** True when there is sea in between, or when the straight line from a to b meets one of those lines. Two lines cross when each has the other's ends on its two sides. */
function blocked(a: Spot, b: Spot, by = WALL_OR_HILLS): boolean {
  if (isIsland(a) !== isIsland(b)) return true;
  const south = Math.min(a.lat, b.lat), north = Math.max(a.lat, b.lat), west = Math.min(a.lng, b.lng), east = Math.max(a.lng, b.lng);
  for (const [lat, lng, lat2, lng2] of by) {
    if ((lat < south && lat2 < south) || (lat > north && lat2 > north) || (lng < west && lng2 < west) || (lng > east && lng2 > east)) continue;
    if (side(a.lat, a.lng, b.lat, b.lng, lat, lng) * side(a.lat, a.lng, b.lat, b.lng, lat2, lng2) < 0 && side(lat, lng, lat2, lng2, a.lat, a.lng) * side(lat, lng, lat2, lng2, b.lat, b.lng) < 0) return true;
  }
  return false;
}

/** How much longer the road is than the straight line, and how fast it goes, in km an hour. Set by hand until they fitted about 360 real drives. */
const PLAIN = { bends: 1.25, town: 40, highway: 60 }, LOW = { bends: 1.5, speed: 36 }, HIGH = { bends: 1.8, speed: 22 };

/** Plains and low hills: the straight line, made longer for the bends. Short drives are on small roads through towns, long ones are mostly highway. */
function overPlains(a: Spot, b: Spot): Way {
  const line = distanceKm(a, b), STEPS = 8;
  let low = 0;
  for (let i = 0; i <= STEPS; i++) {
    const lat = a.lat + ((b.lat - a.lat) * i) / STEPS, lng = a.lng + ((b.lng - a.lng) * i) / STEPS;
    if (LOW_HILLS.some(([s, n, w, e]) => lat > s && lat < n && lng > w && lng < e)) low++;
  }
  // The first and last few km are never straight: up to 4 km more.
  const hilly = line * (low / (STEPS + 1)), flat = (line - hilly) * PLAIN.bends + Math.min(line, 50) * 0.08, slow = (hilly * LOW.bends) / LOW.speed;
  return { km: flat + hilly * LOW.bends, hours: slow + Math.min(flat, 100) / PLAIN.town + Math.max(0, flat - 100) / PLAIN.highway, slow };
}
/** A short way in the high hills, where we know no road: from the park to the nearest towns on the map. */
const upHill = (line: number): Way => ({ km: line * HIGH.bends, hours: (line * HIGH.bends) / HIGH.speed, slow: (line * HIGH.bends) / HIGH.speed });

/** The towns of roads.ts, each with the roads out of it. Built the first time a drive needs it. */
interface Town extends Spot { high: boolean; roads: [to: number, way: Way][] }
let map: Town[] | null = null;
function townMap(): Town[] {
  if (map) return map;
  const names = Object.keys(TOWNS);
  map = names.map((n) => { const spot = { lat: TOWNS[n][0], lng: TOWNS[n][1] }; return { ...spot, high: inHills(spot), roads: [] }; });
  const add = (i: number, j: number, way: Way) => { map![i].roads.push([j, way]); map![j].roads.push([i, way]); };
  for (const [from, to, km, hours] of ROADS) { const i = names.indexOf(from), j = names.indexOf(to); add(i, j, { km, hours, slow: map[i].high || map[j].high ? hours : 0 }); }
  // Between two towns on the plains the straight line will do, if nothing is in the way.
  map.forEach((a, i) => map!.forEach((b, j) => { if (i < j && !a.high && !b.high && !blocked(a, b)) add(i, j, overPlains(a, b)); }));
  return map;
}

/** What the best way makes as small as possible: the hours, and a little for each km, so that nobody goes 100 km round to save ten minutes. */
const cost = (w: Way) => w.hours + w.km / 200;

/** From a place to the towns it can reach first: the nearest few by hill road, and on the plains every town with nothing in between. */
function firstTowns(p: Spot): [town: number, way: Way][] {
  const towns = townMap(), high = inHills(p), near = towns.map((t, i) => [i, distanceKm(p, t)]).sort((a, b) => a[1] - b[1]).slice(0, 10).filter(([i]) => !blocked(p, towns[i], WALL));
  const close = near.slice(0, 3).filter(([, d]) => d <= near[0][1] * 1.5 + 5 && (high || d < 25));
  // Further than half as far again as the nearest town, there is most likely a mountain in between.
  return [...close.map(([i, d]): [number, Way] => [i, upHill(d)]), ...(high ? [] : towns.flatMap((t, i): [number, Way][] => (t.high || blocked(p, t) ? [] : [[i, overPlains(p, t)]])))];
}

/** The quickest way from a place to every town on the map (Dijkstra's method: always go on from the nearest town not yet done). */
function waysFrom(first: [number, Way][]): (Way | undefined)[] {
  const towns = townMap(), best: (Way | undefined)[] = towns.map(() => undefined), done = towns.map(() => false);
  const costs = towns.map(() => Infinity);
  for (const [i, way] of first) if (cost(way) < costs[i]) { best[i] = way; costs[i] = cost(way); }
  for (;;) {
    let next = -1;
    for (let i = 0; i < costs.length; i++) if (!done[i] && costs[i] < (next < 0 ? Infinity : costs[next])) next = i;
    if (next < 0) return best;
    done[next] = true;
    for (const [to, way] of towns[next].roads) if (!done[to] && costs[next] + cost(way) < costs[to]) { best[to] = join(best[next]!, way); costs[to] = costs[next] + cost(way); }
  }
}

/** The trip page asks about the same few stops with hundreds of parks, so keep what we worked out for each place, and how often it was asked. */
interface Known { asked: number; first: [number, Way][]; ways?: (Way | undefined)[] }
const known = /* @__PURE__ */ new WeakMap<Spot, Known>();
function about(p: Spot): Known {
  let k = known.get(p);
  if (!k) known.set(p, (k = { asked: 0, first: firstTowns(p) }));
  k.asked++;
  return k;
}

/** A rough idea of a drive. On the plains it comes from the straight line. In the high hills, or with a gulf, a cliff, a big river or another country
    in the way, it goes by the real roads in roads.ts. Null when there is no road. Always shown with "about". */
export function drive(a: Spot, b: Spot): Drive | null {
  // Always work from south to north, so that the way back is exactly the way there.
  if (a.lat > b.lat || (a.lat === b.lat && a.lng > b.lng)) [a, b] = [b, a];
  const line = distanceKm(a, b);
  if ((isIsland(a) || isIsland(b)) && !(onSouthAndaman(a) && onSouthAndaman(b))) return null;
  let way: Way | null = null;
  if (!blocked(a, b) && !inHills(a) && !inHills(b)) way = overPlains(a, b);
  else {
    // Close by, the short road between them may be quicker than going down to a town and up again.
    if (line < 12 && !blocked(a, b, WALL)) way = upHill(line);
    // The ways to all the towns take the longest to work out, so do that only for the place that is asked about more often.
    const [from, to] = [about(a), about(b)].sort((x, y) => y.asked - x.asked), ways = (from.ways ??= waysFrom(from.first));
    for (const [i, last] of to.first) if (ways[i] && (!way || cost(ways[i]!) + cost(last) < cost(way))) way = join(ways[i]!, last);
  }
  if (!way) return null;
  // Half way between two steps we always go up, also when the computer has 12.2499999 for 12.25.
  const to = (n: number, step: number) => Math.round(n / step + 1e-6) * step;
  return { km: to(way.km, way.km < 100 ? 5 : 10), hours: Math.max(0.5, to(way.hours, 0.5)), hills: way.slow >= 3 || way.slow > way.hours / 2 };
}
