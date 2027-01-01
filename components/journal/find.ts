import type { Kind } from "@/lib/wildlife-types";

// Finding an animal or a park by typing. Forgiving on purpose: accents, hyphens, "gray" for "grey",
// and a letter or two wrong all still find the right one.

export const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\bgray/g, "grey").trim();

/** Everyday names that the list itself does not use. */
const ALSO: Record<string, string> = {
  nilgai: "blue bull", "indian-peafowl": "peacock peahen", "asian-elephant": "indian elephant", "bengal-tiger": "royal", "mugger-crocodile": "alligator magar",
  "asiatic-lion": "indian lion", chital: "cheetal axis deer", leopard: "panther", "rose-ringed-parakeet": "parrot",
  "jungle-babbler": "seven sisters", "greater-coucal": "crow pheasant", "large-billed-crow": "jungle crow",
};
/** The same for a whole family of animals. */
const FAMILY: [RegExp, string][] = [[/grey langur/i, "hanuman langur"], [/langur|macaque/i, "monkey"], [/flying fox/i, "bat"]];

/** `name` is the name alone, without what stands in brackets. `text` is every everyday name in one line, and `words` the same in pieces. */
export interface Findable { key: string; name: string; text: string; words: string[]; sci: string[] }
const bare = (name: string) => plain(name.replace(/\s*\([^)]*\)/g, ""));
export const findable = (key: string, ...names: (string | undefined)[]): Findable => { const text = plain(names.filter(Boolean).join(" ")); return { key, name: bare(names[0] ?? ""), text, words: text.split(" "), sci: [] }; };
export const kindFindable = (k: Kind): Findable => ({ ...findable(k.id, k.name, ALSO[k.id], ...FAMILY.map(([family, word]) => (family.test(k.name) ? word : "")), k.also, k.hindi), sci: k.sci ? plain(k.sci).split(" ") : [] });

/** How well it fits: 0 is not at all. A fiddler crab is a crab and a crab plover is not, so a name that ends with the word comes first.
    Then the start of the name, whole words, the start of a word, the start of a scientific word, and last the middle of an everyday word. */
function fit(q: string, f: Findable): number {
  if (f.name === q || f.name.endsWith(` ${q}`)) return 7;
  const all = q.split(" ");
  if (f.text.startsWith(q)) return 6;
  if (all.every((w) => f.words.includes(w))) return 5;
  const starts = (w: string) => f.words.some((x) => x.startsWith(w));
  if (all.every(starts)) return 4;
  // Three letters find too much there: "bat" is the start of Batagur, a turtle.
  if (all.every((w) => starts(w) || f.sci.some((x) => x === w || (w.length > 3 && x.startsWith(w))))) return 3;
  if (q.length > 2 && f.text.includes(q)) return 2;
  return q.length > 3 && f.text.replace(/ /g, "").includes(q.replace(/ /g, "")) ? 1 : 0;
}

/** Which kind a whole name stands for, by its name or its other names. A name that two kinds share stands for neither.
    Hindi names are left out: many are used for several animals. */
export function nameBook(kinds: Kind[]): Map<string, Kind> {
  const book = new Map<string, Kind | null>();
  for (const k of kinds) {
    const second = k.name.match(/\(([A-Z][^)]*)\)$/)?.[1]; // "Dhole (Wild Dog)", but not "Common Albatross (butterfly)"
    for (const n of new Set([plain(k.name), bare(k.name), plain(second ?? ""), ...(k.also?.split(", ").map(bare) ?? [])])) if (n) book.set(n, book.has(n) ? null : k);
  }
  return new Map([...book].filter((x): x is [string, Kind] => !!x[1]));
}

/** True when two words differ by no more than `most` letters. */
function near(a: string, b: string, most: number): boolean {
  if (Math.abs(a.length - b.length) > most) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length] <= most;
}

/** The keys that fit, best first. Equal ones stay in the order of the list. Falls back to near misses when nothing fits. */
export function find(typed: string, list: Findable[]): string[] {
  const q = plain(typed);
  if (!q) return list.map((f) => f.key);
  const hits = list.map((f) => ({ f, n: fit(q, f) })).filter((x) => x.n);
  if (hits.length) return hits.sort((a, b) => b.n - a.n).map((x) => x.f.key);
  const words = q.split(" ").filter((w) => w.length > 3);
  return words.length ? list.filter((f) => words.every((w) => [...f.words, ...f.sci].some((x) => near(w, x, w.length > 6 ? 2 : 1)))).map((f) => f.key) : [];
}
