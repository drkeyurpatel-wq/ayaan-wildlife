import rules from "@/data/wildlife.json";
import spoken from "@/data/spoken.json";
import { CHANCE_RANK } from "./labels";
import { allParks, shortOf } from "./parks";
import type { Bird, Chance, Park } from "./types";
import type { Checklist, Kind } from "./wildlife-types";

// The tick lists. Server only: it reads every park record.
// The records name one animal in several ways ("Leopard", "Indian Leopard"). data/wildlife.json says which
// names belong together, so that a life list never counts the same animal twice. See data/SCHEMA.md.

type Rule = Omit<Kind, "id" | "said"> & { sci_too?: string[]; names?: string[] };
const KINDS = rules.kinds as Record<string, Rule>;
const TEXTS = rules.texts as Record<string, string[]>;
const CAPTIVE_AT = rules.captive_at as Record<string, string[]>;
const FIRST: string[] = Object.values(rules.first).flat();
/** Amphibians are in with the reptiles. "other" is fish, crabs, butterflies and the like. */
const GROUPS: Kind["group"][] = ["mammal", "bird", "reptile", "other"];

/** "Chital (Spotted Deer)" becomes "chital". */
const plain = (name: string) => name.replace(/\s*\([^)]*\)/g, "").trim().toLowerCase();

const byName = new Map<string, string>(), byPlainName = new Map<string, string>();
for (const [id, k] of Object.entries(KINDS)) for (const n of [k.name, ...(k.names ?? [])]) { byName.set(n, id); byPlainName.set(plain(n), id); }
for (const [text, ids] of Object.entries(TEXTS)) if (ids.length === 1 && !byPlainName.has(plain(text))) byPlainName.set(plain(text), ids[0]);

/** The kinds that a name in a record stands for. None when it is too vague ("Frogs") or the animal is not wild there. */
const kindsOf = (name: string): string[] => TEXTS[name] ?? (byName.has(name) ? [byName.get(name)!] : []);
/** Headline species are written more freely, so they also match without the words in brackets. */
const flagshipKinds = (name: string): string[] => TEXTS[name] ?? [byName.get(name) ?? byPlainName.get(plain(name))].filter((id) => id !== undefined);

interface Found { flagship: boolean; chance?: Chance; months: number }
/** January is bit 1, February bit 2, March bit 4, and so on. */
const mask = (months: number[]) => months.reduce((m, n) => m | (1 << (n - 1)), 0);

function kindsIn(p: Park): Map<string, Found> {
  const out = new Map<string, Found>(), captive = CAPTIVE_AT[p.slug] ?? [];
  const note = (name: string, chance?: Chance | null, months: number[] = []) => {
    for (const id of kindsOf(name)) {
      if (captive.includes(id)) continue;
      const had: Found = out.get(id) ?? { flagship: false, months: 0 };
      if (chance && (!had.chance || CHANCE_RANK[chance] > CHANCE_RANK[had.chance])) had.chance = chance;
      had.months |= mask(months);
      out.set(id, had);
    }
  };
  p.mammals.forEach((m) => note(m.name, m.sighting_chance));
  // A headline bird that is very hard to see has a chance of its own, so that we do not promise it.
  const birds: (Bird & { months_present?: number[] | null })[] = [...p.birds.resident, ...p.birds.migratory];
  birds.forEach((b) => note(b.name, b.sighting_chance, b.months_present ?? []));
  p.reptiles_and_others.forEach((t) => note(t));
  for (const id of p.flagship_species.flatMap(flagshipKinds)) { const f = out.get(id); if (f) { f.flagship = true; f.chance ??= "known"; } }
  return out;
}

/** What to show first in a park: what it is famous for, then what people usually see, then what lives there, then the rare ones. */
const step = (f: Found) => (f.flagship ? 0 : !f.chance ? 2 : CHANCE_RANK[f.chance] > CHANCE_RANK.low ? 1 : 3);

let cache: Checklist | null = null;
export function checklist(): Checklist {
  if (cache) return cache;
  const found = allParks().map((p) => [p, kindsIn(p)] as const), parksWith = new Map<string, number>();
  for (const [, kinds] of found) for (const id of kinds.keys()) parksWith.set(id, (parksWith.get(id) ?? 0) + 1);

  // The animals most people hope to see come first in each group, then the most widespread.
  const wanted = (id: string) => (FIRST.includes(id) ? FIRST.indexOf(id) : FIRST.length);
  // Crows and sparrows live everywhere, so no guide names them. They still belong near the top.
  const spread = (id: string) => parksWith.get(id) ?? 60;
  // Every kind in the rules, even one no park has now: a journal may still hold a sighting of it.
  const ids = Object.keys(KINDS).sort((a, b) =>
    GROUPS.indexOf(KINDS[a].group) - GROUPS.indexOf(KINDS[b].group) || wanted(a) - wanted(b) || spread(b) - spread(a) || KINDS[a].name.localeCompare(KINDS[b].name));
  const at = new Map(ids.map((id, i) => [id, i]));

  const parks: Checklist["parks"] = {};
  for (const [p, kinds] of found) {
    if (!kinds.size) continue;
    const rows = [...kinds].map(([id, f]) => ({ i: at.get(id)!, f }))
      .sort((a, b) => step(a.f) - step(b.f) || CHANCE_RANK[b.f.chance ?? "recorded"] - CHANCE_RANK[a.f.chance ?? "recorded"] || a.i - b.i);
    const c = rows.filter((r) => r.f.chance).map((r) => [r.i, r.f.chance!]), m = rows.filter((r) => r.f.months).map((r) => [r.i, r.f.months]);
    parks[p.slug] = { n: shortOf(p), s: p.state, k: rows.map((r) => r.i), ...(c.length && { c: Object.fromEntries(c) }), ...(m.length && { m: Object.fromEntries(m) }) };
  }
  cache = {
    kinds: ids.map((id) => { const { name, sci, group, track, photo, hindi, names = [] } = KINDS[id], also = names.filter((n) => !name.includes(n)).join(", "); const said = (spoken.kinds as Record<string, string[]>)[id]; return { id, name, ...(said && { said }), ...(sci && { sci }), group, track, ...(photo && { photo }), ...(also && { also }), ...(hindi && { hindi }) }; }),
    parks,
  };
  return cache;
}
