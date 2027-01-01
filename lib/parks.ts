import fs from "node:fs";
import path from "node:path";
import { ANIMALS, CHANCE_RANK } from "./labels";
import { trackFor } from "./tracks";
import type { Chance, Covered, Park, ParkIndex, PartlyOpen, Photo } from "./types";

const DIR = path.join(process.cwd(), "data", "parks");
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x !== null && x !== undefined) : []);
const named = <T extends { name?: unknown }>(v: unknown): T[] => arr<T>(v).filter((x) => typeof x.name === "string" && x.name);
const months = (v: unknown): number[] => arr<number>(v).map(Number).filter((n) => n >= 1 && n <= 12);

/** Researched records can have gaps. Fill every list so pages never have to check. */
function tidy(raw: any): Park {
  const b = raw.birds ?? {}, s = raw.season ?? {}, sf = raw.safari ?? {}, st = raw.stays ?? {};
  return {
    ...raw,
    designations: arr(raw.designations), districts: arr(raw.districts),
    forest_types: arr(raw.forest_types), flagship_species: arr(raw.flagship_species),
    mammals: named<any>(raw.mammals), reptiles_and_others: arr<any>(raw.reptiles_and_others).map((x) => (typeof x === "string" ? x : x.name)).filter(Boolean),
    birds: { ...b, resident: named(b.resident), migratory: named<any>(b.migratory).map((m) => ({ ...m, months_present: months(m.months_present) })), best_birding_months: months(b.best_birding_months), sources: arr(b.sources) },
    season: { ...s, partly_open: current(s.partly_open), open_months: months(s.open_months), best_months: months(s.best_months), sources: arr(s.sources) },
    gates: named(raw.gates),
    safari: { ...sf, types: arr(sf.types), slots: arr(sf.slots), prices: arr(sf.prices), booking: sf.booking ?? {}, sources: arr(sf.sources) },
    stays: { premium: arr(st.premium), budget: arr(st.budget), homestay_or_government: arr(st.homestay_or_government), sources: arr(st.sources) },
    rules: arr(raw.rules), covers: named(raw.covers),
  };
}

/** An exception that has ended is dropped, so the park goes back to "closed". */
const current = (x?: PartlyOpen) => (x && (!x.until || new Date(`${x.until}T23:59:59+05:30`) >= new Date()) ? x : undefined);

let cache: Park[] | null = null;
export function allParks(): Park[] {
  if (cache) return cache;
  const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];
  cache = files
    .map((f) => tidy(JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))))
    .filter((p) => p.slug && p.name && p.center && typeof p.center.lat === "number")
    .sort((a, b) => a.name.localeCompare(b.name));
  return cache;
}
export const getPark = (slug: string) => allParks().find((p) => p.slug === slug);

/** The track symbol for a place. With no animal to go by, a stretch of sea or coast gets the fish. */
export const trackOf = (p: Park) => (p.flagship_species.length || !p.forest_types.includes("coastal_marine") ? trackFor(p.flagship_species) : "fish");

const CAPTIVE = /\bin enclosures\b|\bprotected enclosure\b/i;
export function animalsIn(p: Park): Record<string, Chance> {
  const out: Record<string, Chance> = {};
  const note = (name: string, chance: Chance) => {
    if (CAPTIVE.test(name)) return; // the finder is for animals in the wild
    for (const a of ANIMALS) {
      if (!a.match.test(name) || a.not?.test(name)) continue;
      const had = out[a.key];
      // A real sighting chance beats "it lives here".
      if (!had || had === "recorded" || (chance !== "recorded" && CHANCE_RANK[chance] > CHANCE_RANK[had])) out[a.key] = chance;
    }
  };
  p.mammals.forEach((m) => note(m.name, m.sighting_chance ?? "recorded"));
  p.reptiles_and_others.forEach((n) => note(n, "recorded"));
  [...p.birds.resident, ...p.birds.migratory].forEach((b) => note(b.name, b.sighting_chance ?? "recorded"));
  for (const a of ANIMALS) if (out[a.key] === "recorded" && p.flagship_species.some((f) => !CAPTIVE.test(f) && a.match.test(f) && !a.not?.test(f))) out[a.key] = "known";
  return out;
}

/** Places people know by another name, or whose name shortens badly. */
const SHORT: Record<string, string> = {
  "brt-hills": "BR Hills", chilika: "Chilika Lake", corbett: "Corbett", "desert-national-park": "Desert National Park", jawai: "Jawai",
  "mahatma-gandhi-marine": "Wandoor Marine Park", "gulf-of-kutch-marine": "Gulf of Kutch Marine Park", mollem: "Mollem", "umred-karhandla": "Umred Karhandla", tadoba: "Tadoba", "nagarjunsagar-srisailam": "Srisailam", "pench-maharashtra": "Pench (Maharashtra)",
  "ambedkar-sagar": "Ambedkar (Sagar)", "ambedkar-bird": "Ambedkar Bird (Kunda)", dhanushkodi: "Dhanushkodi", "dholpur-sanctuaries": "Kesarbagh and Ramsagar", "nicobar-sanctuaries": "Little Nicobar and Menchal",
  "islets-north-andaman": "North Andaman islets", "islets-aerial-bay": "Aerial Bay islets", "islets-stewart-sound": "Stewart Sound islets", "islets-middle-andaman": "Middle Andaman islets", "islets-baratang": "Baratang islets", "islets-south-andaman": "South Andaman islets",
};
export const shortOf = (p: { slug: string; name: string }) => SHORT[p.slug] ?? shortName(p.name);

/** "Gir National Park & Wildlife Sanctuary" is "Gir" on the map and in lists. */
function shortName(name: string): string {
  const base = name.replace(/\s*\([^)]*\)/g, "").trim();
  const place = base.match(/^(?:Wild Ass Sanctuary|Blackbuck National Park|Marine National Park|National Park),\s*(.+)$/);
  if (place) return place[1];
  const cut = base.replace(/(?:\s*[,&]|\s+and(?=\s))?\s+(?:Marine National Park|National Park|Tiger Reserve|Wildlife (?:and Bird )?Sanctuary|Bird Sanctuary|Sloth Bear Sanctuary|(?:Leopard )?Conservation Reserve|Community Reserve|Biosphere Reserve|Wildlife Sanctuaries|Bird Sanctuaries|Sanctuary).*$/i, "").trim();
  return cut || base;
}

const PHOTOS = path.join(process.cwd(), "data", "photos.json");
let photoCache: Record<string, Photo> | null = null;
export function photoOf(slug: string): Photo | null {
  photoCache ??= fs.existsSync(PHOTOS) ? (JSON.parse(fs.readFileSync(PHOTOS, "utf8")) as Record<string, Photo>) : {};
  return photoCache[slug] ?? null;
}

export function parkIndex(): ParkIndex[] {
  return allParks().map((p) => ({
    slug: p.slug, name: p.name, short: shortOf(p), state: p.state, type: p.type, lat: p.center.lat, lng: p.center.lng,
    track: trackOf(p), forest_types: p.forest_types, flagship: p.flagship_species.slice(0, 3).map((s) => s.replace(/\s*\((?!in )[^)]*\)/g, "")),
    animals: animalsIn(p), open_months: p.season.open_months, best_months: p.season.best_months, ...(p.season.no_official_closure && { no_official_closure: true }), ...(p.season.partly_open && { partly_open: p.season.partly_open }), photo: photoOf(p.slug)?.file ?? null, ...(p.access && { access: p.access.status }), ...(p.alert && { alert: true }), ...(p.alert_stop && { alert_stop: true }), ...(p.season.closed_dates?.length && { closed_dates: p.season.closed_dates }), ...(photoOf(p.slug)?.focus && { focus: photoOf(p.slug)!.focus }),
  }));
}

/** How many places on the ministry's table the guides stand for. One guide can stand for several. */
export function covered(kind: Covered["kind"]): number { return allParks().reduce((n, p) => n + p.covers.filter((c) => c.kind === kind && !c.beyond).length, 0); }

/** Every species name per park, for the search box. Fetched only when someone searches. */
export function speciesIndex(): Record<string, string> {
  return Object.fromEntries(allParks().map((p) => [p.slug, [...p.flagship_species, ...p.districts, ...p.covers.map((c) => c.name), ...p.mammals.map((m) => m.name), ...p.reptiles_and_others, ...p.birds.resident.map((b) => b.name), ...p.birds.migratory.map((b) => b.name)].join("|").toLowerCase()]));
}
