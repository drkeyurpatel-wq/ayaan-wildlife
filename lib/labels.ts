import type { Chance, Station } from "./types";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const FOREST: Record<string, string> = {
  tropical_wet_evergreen: "Rainforest (wet evergreen)",
  semi_evergreen: "Semi-evergreen forest",
  moist_deciduous: "Moist deciduous forest",
  dry_deciduous: "Dry deciduous forest",
  thorn_scrub: "Thorn scrub",
  grassland: "Grassland",
  terai_sal: "Terai sal forest",
  mangrove: "Mangrove",
  wetland: "Wetland and lakes",
  desert: "Desert",
  montane_temperate: "Himalayan temperate forest",
  alpine: "Alpine meadow and snow",
  shola_grassland: "Shola and hill grassland",
  subtropical_pine: "Subtropical pine forest",
  coastal_marine: "Coast, reef and sea",
  salt_marsh: "Salt marsh",
};

export const TYPE: Record<string, string> = {
  national_park: "National park",
  wildlife_sanctuary: "Wildlife sanctuary",
  tiger_reserve: "Tiger reserve",
  bird_sanctuary: "Bird sanctuary",
  conservation_reserve: "Conservation reserve",
  marine_national_park: "Marine national park",
  biosphere_reserve: "Biosphere reserve",
};

export const CHANCE: Record<Chance, string> = { high: "Seen most days", medium: "Seen often", low: "Needs luck", rare: "Rarely seen", known: "Known for it", recorded: "Lives here" };
export const CHANCE_RANK: Record<Chance, number> = { high: 6, medium: 5, known: 4, low: 3, recorded: 2, rare: 1 };

/** Animals people travel to see. `match` is tested against the species names in a park record. */
export const ANIMALS: { key: string; label: string; match: RegExp; not?: RegExp }[] = [
  { key: "tiger", label: "Tiger", match: /\btiger\b/i },
  { key: "lion", label: "Asiatic lion", match: /\blion\b/i, not: /lion-tailed|sea lion/i },
  { key: "leopard", label: "Leopard", match: /\bleopard\b/i, not: /snow leopard|clouded leopard|leopard cat/i },
  { key: "cheetah", label: "Cheetah", match: /\bcheetah\b/i },
  { key: "snow-leopard", label: "Snow leopard", match: /snow leopard/i },
  { key: "clouded-leopard", label: "Clouded leopard", match: /clouded leopard/i },
  { key: "elephant", label: "Asian elephant", match: /\belephant\b/i },
  { key: "rhino", label: "One-horned rhinoceros", match: /rhino/i },
  { key: "sloth-bear", label: "Sloth bear", match: /sloth bear/i },
  { key: "himalayan-bear", label: "Himalayan black or brown bear", match: /(black|brown) bear/i },
  { key: "dhole", label: "Dhole (wild dog)", match: /dhole|wild dog/i },
  { key: "wolf", label: "Wolf", match: /\bwolf\b/i },
  { key: "gaur", label: "Gaur (Indian bison)", match: /\bgaur\b/i },
  { key: "wild-buffalo", label: "Wild water buffalo", match: /water buffalo|wild buffalo/i },
  { key: "barasingha", label: "Barasingha (swamp deer)", match: /barasingha|swamp deer/i },
  { key: "blackbuck", label: "Blackbuck", match: /blackbuck/i },
  { key: "wild-ass", label: "Wild ass", match: /wild ass|khur|kiang/i },
  { key: "red-panda", label: "Red panda", match: /red panda/i },
  { key: "nilgiri-tahr", label: "Nilgiri tahr", match: /nilgiri tahr/i },
  { key: "lion-tailed-macaque", label: "Lion-tailed macaque", match: /lion-tailed/i },
  { key: "gibbon", label: "Hoolock gibbon", match: /gibbon/i },
  { key: "hangul", label: "Hangul (Kashmir stag)", match: /hangul|kashmir stag/i },
  { key: "sangai", label: "Sangai (brow-antlered deer)", match: /sangai|brow-antlered/i },
  { key: "crocodile", label: "Crocodile or gharial", match: /crocodile|gharial|mugger/i },
  { key: "dolphin", label: "River or sea dolphin", match: /dolphin/i },
  { key: "sea-turtle", label: "Sea turtle", match: /sea turtle|olive ridley|green turtle|hawksbill|leatherback/i },
  { key: "bustard", label: "Great Indian bustard", match: /great indian bustard/i },
];

export function monthList(ms: number[]): string {
  if (!ms?.length) return "Not known";
  if (ms.length === 12) return "All year";
  const set = new Set(ms);
  // find runs, allowing a wrap from December into January
  let start = 0;
  for (let i = 1; i <= 12; i++) if (set.has(i) && !set.has(i === 1 ? 12 : i - 1)) { start = i; break; }
  const runs: string[] = [];
  let i = start, seen = 0;
  while (seen < 12) {
    if (set.has(i)) {
      let j = i, len = 1;
      while (len < 12 && set.has((j % 12) + 1) && (j % 12) + 1 !== start) { j = (j % 12) + 1; len++; }
      runs.push(len === 1 ? MONTHS[i - 1] : `${MONTHS[i - 1]} to ${MONTHS[j - 1]}`);
      seen += len; i = (j % 12) + 1;
    } else { seen++; i = (i % 12) + 1; }
  }
  return runs.join(", ");
}

export function rupees(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return "₹" + v.toLocaleString("en-IN");
  return String(v);
}

/** The station to aim for: the nearest one, or the bigger one when no nearer one was found. */
export const railOf = (g: { nearest_railway?: Station | null; major_railway?: Station | null }) => (g.nearest_railway?.name ? g.nearest_railway : g.major_railway?.name ? g.major_railway : null);
