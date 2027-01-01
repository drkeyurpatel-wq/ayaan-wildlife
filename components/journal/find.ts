import type { Kind } from "@/lib/wildlife-types";

// Finding an animal or a park by typing. Forgiving on purpose: accents, hyphens, "gray" for "grey",
// and a letter or two wrong all still find the right one.

export const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\bgray/g, "grey").trim();

/** Everyday names that the list itself does not use. */
const ALSO: Record<string, string> = {
  nilgai: "blue bull", "indian-peafowl": "peacock peahen", "rhesus-macaque": "monkey", "bonnet-macaque": "monkey", "asian-elephant": "indian elephant", "bengal-tiger": "royal", "mugger-crocodile": "alligator magar",
  "asiatic-lion": "indian lion", "sloth-bear": "bhalu", chital: "cheetal axis deer", leopard: "panther", "black-kite": "cheel", "rose-ringed-parakeet": "parrot tota", "rock-pigeon": "kabutar",
};

export interface Findable { key: string; text: string; words: string[] }
export const findable = (key: string, ...names: (string | undefined)[]): Findable => { const text = plain(names.filter(Boolean).join(" ")); return { key, text, words: text.split(" ") }; };
export const kindFindable = (k: Kind) => findable(k.id, k.name, ALSO[k.id], k.also, k.sci);

/** How well it fits: 0 is not at all. The start of the name is best, then the start of a word, then anywhere. */
function fit(q: string, f: Findable): number {
  if (f.text.startsWith(q)) return 4;
  const all = q.split(" ");
  if (all.every((w) => f.words.some((x) => x.startsWith(w)))) return 3;
  if (q.length > 2 && f.text.includes(q)) return 2;
  return q.length > 3 && f.text.replace(/ /g, "").includes(q.replace(/ /g, "")) ? 1 : 0;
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
  return words.length ? list.filter((f) => words.every((w) => f.words.some((x) => near(w, x, w.length > 6 ? 2 : 1)))).map((f) => f.key) : [];
}
