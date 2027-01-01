import { letters } from "@/lib/spoken";
import type { Kind } from "@/lib/wildlife-types";

// Finding an animal or a park by typing. Forgiving on purpose: accents, hyphens, "gray" for "grey",
// Hindi letters, and a letter or two wrong all still find the right one.

/** Hindi letters and how they sound in English letters. Gujarati has the same letters in the same order, 0x180 further on. */
const CONSONANTS = pairs("क k ख kh ग g घ gh ङ n च ch छ chh ज j झ jh ञ n ट t ठ th ड d ढ dh ण n त t थ th द d ध dh न n प p फ ph ब b भ bh म m य y र r ल l ळ l व v श sh ष sh स s ह h");
const VOWELS = pairs("अ a आ a इ i ई i उ u ऊ u ऋ ri ऍ e ए e ऐ ai ऑ o ओ o औ au");
const SIGNS = pairs("ा a ि i ी i ु u ू u ृ ri ॅ e े e ै ai ॉ o ो o ौ au");
/** The dot under a letter changes its sound. */
const DOTTED: Record<string, string> = { d: "r", dh: "rh", j: "z", ph: "f" };
const NO_VOWEL = "\u094d", DOT = "\u093c", NASAL = /[\u0901\u0902]/, SHORT = "?";
function pairs(text: string): Record<string, string> { const all = text.split(" "); return Object.fromEntries(all.flatMap((x, i) => (i % 2 ? [] : [[x, all[i + 1]]]))); }

/** Turns Hindi and Gujarati letters into English ones: मोर becomes mor, and વાઘ becomes vagh. Everything else stays as it is. */
export const toEnglish = (text: string) => text.normalize("NFD").replace(/[\u0a80-\u0aff]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x180)).replace(/[\u0900-\u0963]+/g, readWord);

function readWord(word: string): string {
  // First cut the word into steps, each a consonant with the vowel after it. A consonant on its own carries a short a.
  const steps: { c: string; v: string }[] = [];
  for (const letter of word) {
    const last = steps[steps.length - 1];
    if (CONSONANTS[letter]) steps.push({ c: CONSONANTS[letter], v: SHORT });
    else if (last && SIGNS[letter]) last.v = SIGNS[letter];
    else if (last && letter === NO_VOWEL) last.v = "";
    else if (last && letter === DOT) last.c = DOTTED[last.c] ?? last.c;
    else if (last && NASAL.test(letter)) last.v += "n";
    else steps.push({ c: "", v: VOWELS[letter] ?? letter }); // a letter we do not know is kept, never dropped
  }
  // Nobody says every short a. It is silent at the end (bagh, not bagha), and between two steps that have a vowel (nilkanth, not nilakanth).
  for (let i = steps.length - 1; i > 0; i--) {
    const next = steps[i + 1];
    if (steps[i].v === SHORT && (!next || (next.c && next.v && steps[i - 1].v))) steps[i].v = "";
  }
  return steps.map((x) => x.c + x.v.replace(SHORT, "a")).join("");
}
/** True when something in it is written in Hindi or Gujarati letters. */
export const inHindi = (text: string) => /[\u0900-\u0963\u0a80-\u0ae3]/.test(text);

/** Small letters without accents or signs. Letters of other languages stay, so what somebody typed never counts as nothing. */
export const plain = (s: string) => toEnglish(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u200b-\u200d'’]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").replace(/\bgray/g, "grey").trim();

/** People write one Hindi word in many ways: Neelkanth or Nilkanth, Kauwa or Kaua, Kekda or Kekra. This gives all of them one spelling, only for comparing. */
export const sound = (s: string) => s
  .replace(/jungl/g, "jangl").replace(/kutch/g, "kachch").replace(/ee/g, "i").replace(/oo/g, "u").replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j").replace(/q|c(?!h)/g, "k")
  .replace(/tch|chh/g, "ch").replace(/au|ou/g, "o").replace(/m(?=[bpf])/g, "n").replace(/d/g, "r").replace(/(ch|.)\1+/g, "$1").replace(/iy(?=[aeo])/g, "i").replace(/([uo])v(?=[aeo])/g, "$1");

/** Everyday names that the list itself does not use, some of them Hindi or Gujarati. */
const ALSO: Record<string, string> = {
  nilgai: "blue bull nilgay roz", "indian-peafowl": "peacock peahen", "asian-elephant": "indian elephant", "bengal-tiger": "royal vagh taigar", "mugger-crocodile": "alligator magar",
  "asiatic-lion": "indian lion singh sinh", chital: "cheetal axis deer", leopard: "panther dipdo", "rose-ringed-parakeet": "popat", cheetah: "cheeta", sambar: "sambhar", barasingha: "barahsinga", "four-horned-antelope": "chausinga",
  "jungle-babbler": "seven sisters", "greater-coucal": "crow pheasant", "large-billed-crow": "jungle crow", "asian-koel": "koyal", "sarus-crane": "saras",
  "golden-jackal": "gidad", "sloth-bear": "reech", "wild-water-buffalo": "jungli bhains", "ganges-river-dolphin": "soons", "house-sparrow": "chakli", "indian-wild-ass": "ghudkhar", scorpion: "bichhu",
};
/** The same for a whole family of animals. Each rule looks at the group, the track and the name, as in "reptile snake King Cobra". */
const FAMILY: [RegExp, string][] = [
  [/grey langur/i, "hanuman"], [/langur|macaque|monkey/i, "monkey bandar"], [/\bdeer\b|sambar|hangul|muntjac/i, "deer hiran"], [/blackbuck|chinkara/i, "hiran"],
  [/^mammal bear/, "bhalu"], [/^mammal.*wolf/i, "bhediya"], [/^mammal paw (?!flying)(?!.*flying fox).*\bfox\b/i, "lomdi"], [/flying fox|\bbat\b/i, "bat chamgadar"], [/^mammal.*\bcat\b/i, "billi"],
  [/^mammal paw.*\b(rat|mouse)\b/i, "chuha"], [/\bhare\b/i, "khargosh"], [/squirrel/i, "gilahri"], [/mongoose/i, "nevla"], [/otter/i, "ud bilav udbilav"],
  [/^bird/, "chidiya pakshi"], [/\bowl\b|owlet|boobook/i, "owl ullu"], [/parakeet|parrot$/i, "parrot tota"], [/vulture|griffon/i, "vulture gidh"], [/\bkite\b/i, "cheel"], [/falcon$|goshawk|sparrowhawk/i, "baaz"],
  [/pigeon/i, "kabutar"], [/^bird.* crow$/i, "kauwa kagdo"], [/myna/i, "maina"], [/egret|heron/i, "bagula"], [/duck|teal\b|pintail|shoveler|garganey|pochard|wigeon|gadwall|mallard/i, "duck batakh"], [/woodpecker|flameback/i, "woodpecker kathphodwa"],
  [/^reptile snake/, "snake saanp saap"], [/gecko|lizard/i, "lizard chhipkali chhipakli"], [/crocodile/i, "magarmach"], [/turtle(?! dove)|tortoise/i, "kachhua"], [/\bfrog\b|bullfrog/i, "frog mendhak medhak"],
  [/^other fish (?!.*(clam|octopus))/i, "fish machhli"], [/^other butterfly (?!.*(moth|bee|cicada|damsel|dragon|fire|ladybird))/i, "butterfly titli"], [/^other crab.*crab/i, "kekda"], [/spider$/i, "makdi"],
];
const FAMILY_WORDS = new Set(FAMILY.flatMap(([, words]) => words.split(" ")).map(sound));
/** True for a word such as "deer" or "saanp", which many animals share. */
export const isFamily = (typed: string) => FAMILY_WORDS.has(sound(plain(typed)));

/** `name` is the name alone, without what stands in brackets. `text` is every name of its own in one line, and `words` the same in pieces, with the words for its family. */
export interface Findable { key: string; name: string; text: string; words: string[]; sci: string[]; hindi?: string; /** Names in Hindi and Gujarati letters, each in one spelling. */ said?: string[] }
const bare = (name: string) => plain(name.replace(/\s*\([^)]*\)/g, ""));
export const findable = (key: string, ...names: (string | undefined)[]): Findable => { const text = plain(names.filter(Boolean).join(" ")); return { key, name: bare(names[0] ?? ""), text, words: text.split(" "), sci: [] }; };
export function kindFindable(k: Kind): Findable {
  const f = findable(k.id, k.name, ALSO[k.id], k.also, k.hindi), is = `${k.group} ${k.track} ${k.name}`;
  return { ...f, words: [...f.words, ...FAMILY.flatMap(([family, words]) => (family.test(is) ? words.split(" ") : []))], sci: k.sci ? plain(k.sci).split(" ") : [], hindi: plain(k.hindi ?? ""), said: k.said?.map(letters) };
}

/** True when everything that was typed is a whole word of this one. */
const whole = (q: string, f: Findable) => q.split(" ").every((w) => f.words.includes(w));
/** How well it fits: 0 is not at all. A fiddler crab is a crab and a crab plover is not, so a name that ends with the word comes first, and so does the one with that Hindi name.
    Then the start of the name, whole words, the start of a word, the start of a scientific word, and last the middle of an everyday word. */
function fit(q: string, f: Findable): number {
  if (f.name === q || f.hindi === q || f.name.endsWith(` ${q}`)) return 7;
  const all = q.split(" ");
  if (f.text.startsWith(q)) return 6;
  if (whole(q, f)) return 5;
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

/** The same names, spelt the way `sound` spells them. */
const heard = (f: Findable): Findable => ({ key: f.key, name: sound(f.name), text: sound(f.text), words: sound(f.words.join(" ")).split(" "), sci: [], hindi: f.hindi && sound(f.hindi) });
/** True when what was typed is a whole name or word of this one, perhaps in another spelling, and not only near it. */
export const isNamed = (typed: string, f: Findable) => whole(sound(plain(typed)), heard(f));

/** The keys that fit, best first. Equal ones stay in the order of the list. When nothing fits, it tries other spellings, and then near misses. */
export function find(typed: string, list: Findable[]): string[] {
  const q = plain(typed), hindi = inHindi(typed);
  if (!q) return typed.trim() ? [] : list.map((f) => f.key);
  const best = (q: string, list: Findable[]) => list.map((f) => ({ f, n: fit(q, f) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.f);
  let hits = hindi ? [] : best(q, list);
  if (!hits.length) hits = best(sound(q), list.map(heard));
  const told = hindi ? list.filter((f) => f.said?.includes(letters(typed))) : [];
  // A whole word in Hindi letters says exactly what is meant: चीता is a cheetah, and not the start of chital.
  const exact = hindi ? hits.filter((f) => whole(sound(q), f)) : [];
  if (told.length) return [...new Set([...told, ...exact].map((f) => f.key))];
  if (hits.length) return (exact.length ? exact : hits).map((f) => f.key);
  const words = (hindi ? sound(q) : q).split(" ").filter((w) => w.length > 3), all = hindi ? list.map(heard) : list;
  return words.length ? all.filter((f) => words.every((w) => [...f.words, ...f.sci].some((x) => near(w, x, w.length > 6 ? 2 : 1)))).map((f) => f.key) : [];
}
