import fs from "node:fs";
import path from "node:path";
import { ANIMALS, CHANCE_RANK } from "./labels";
import type { Chance, Park, ParkIndex } from "./types";

const DIR = path.join(process.cwd(), "data", "parks");
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x !== null && x !== undefined) : []);
const months = (v: unknown): number[] => arr<number>(v).map(Number).filter((n) => n >= 1 && n <= 12);

/** Researched records can have gaps. Fill every list so pages never have to check. */
function tidy(raw: any): Park {
  const b = raw.birds ?? {}, s = raw.season ?? {}, sf = raw.safari ?? {}, st = raw.stays ?? {};
  return {
    ...raw,
    designations: arr(raw.designations), districts: arr(raw.districts),
    forest_types: arr(raw.forest_types), flagship_species: arr(raw.flagship_species),
    mammals: arr(raw.mammals), reptiles_and_others: arr<any>(raw.reptiles_and_others).map((x) => (typeof x === "string" ? x : x.name)),
    birds: { ...b, resident: arr(b.resident), migratory: arr<any>(b.migratory).map((m) => ({ ...m, months_present: months(m.months_present) })), best_birding_months: months(b.best_birding_months), sources: arr(b.sources) },
    season: { ...s, open_months: months(s.open_months), best_months: months(s.best_months), sources: arr(s.sources) },
    gates: arr(raw.gates),
    safari: { ...sf, types: arr(sf.types), slots: arr(sf.slots), prices: arr(sf.prices), booking: sf.booking ?? {}, sources: arr(sf.sources) },
    stays: { premium: arr(st.premium), budget: arr(st.budget), homestay_or_government: arr(st.homestay_or_government), sources: arr(st.sources) },
    rules: arr(raw.rules),
  };
}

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

export function animalsIn(p: Park): Record<string, Chance> {
  const out: Record<string, Chance> = {};
  const note = (name: string, chance: Chance) => {
    for (const a of ANIMALS) {
      if (!a.match.test(name) || a.not?.test(name)) continue;
      if (!out[a.key] || CHANCE_RANK[chance] > CHANCE_RANK[out[a.key]]) out[a.key] = chance;
    }
  };
  p.mammals.forEach((m) => note(m.name, (m.sighting_chance as Chance) || "low"));
  p.reptiles_and_others.forEach((n) => note(n, "medium"));
  [...p.birds.resident, ...p.birds.migratory].forEach((b) => note(b.name, "low"));
  return out;
}

export function parkIndex(): ParkIndex[] {
  return allParks().map((p) => ({
    slug: p.slug, name: p.name, state: p.state, type: p.type, lat: p.center.lat, lng: p.center.lng,
    forest_types: p.forest_types, flagship: p.flagship_species.slice(0, 4), animals: animalsIn(p),
    species: [...p.mammals.map((m) => m.name), ...p.reptiles_and_others, ...p.birds.resident.map((b) => b.name), ...p.birds.migratory.map((b) => b.name)],
    open_months: p.season.open_months, best_months: p.season.best_months, birding_months: p.birds.best_birding_months,
    migrants: p.birds.migratory.length, bird_count: p.birds.species_count ?? null, summary: p.summary,
  }));
}
