// Names in Hindi and Gujarati letters, for the search boxes. They are in data/spoken.json.
// Turning the letters into English sounds finds most names, but not all: पश्चिम बंगाल is not how anyone spells West Bengal.

/** The file at /spoken.json. `kinds` has the names of an animal, and then the places that have it, as numbers in `slugs`. */
export interface Spoken { slugs: string[]; states: Record<string, string[]>; parks: Record<string, string[]>; kinds: [string[], number[]][] }

/** One spelling for a name that people write in several ways: no spaces or dots under letters, long and short i and u alike, and every n or m before another letter the same. */
export const letters = (s: string) => s.normalize("NFD").replace(/[\u0a80-\u0aff]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x180))
  .replace(/[\u093c\u200b-\u200d\s\-.,]/g, "").replace(/\u0901|[\u0919\u091e\u0923\u0928\u092e]\u094d(?=[\u0915-\u092d])/g, "\u0902")
  .replace(/\u0940/g, "\u093f").replace(/\u0942/g, "\u0941").replace(/\u0908/g, "\u0907").replace(/\u090a/g, "\u0909").replace(/\u0945/g, "\u0947").replace(/\u0949/g, "\u094b").replace(/\u0933/g, "\u0932");

/** Words that say what kind of place it is, and so never which one. */
const PLACE = new Set("राष्ट्रीय उद्यान नेशनल पार्क अभयारण्य अभ्यारण्य वन्यजीव वन्य जीव पक्षी विहार टाइगर रिजर्व सेंचुरी રાષ્ટ્રીય ઉદ્યાન નેશનલ પાર્ક અભયારણ્ય અભ્યારણ્ય વન્યજીવ પક્ષી ટાઇગર રિઝર્વ સેન્ચુરી".split(" ").map(letters));

interface Place { slug: string; state: string }
/** The places for what somebody typed in Hindi or Gujarati letters. `seek` is the search by sound, for every word that is not a name we know.
    `named` are the parks that carry exactly this name, which come first. */
export function spokenSearch(typed: string, book: Spoken, places: Place[], seek: (q: string) => Set<string>): { fits: Set<string>; named: Set<string> } {
  const names = new Map<string, Set<string>>(), put = (name: string, slug: string) => { const k = letters(name), had = names.get(k); if (had) had.add(slug); else names.set(k, new Set([slug])); };
  for (const p of places) for (const n of [...(book.states[p.state] ?? []), ...(book.parks[p.slug] ?? [])]) put(n, p.slug);
  for (const [all, at] of book.kinds) for (const n of all) for (const i of at) put(n, book.slugs[i]);
  const starting = (q: string) => new Set(q.length < 2 ? [] : places.filter((p) => [...(book.parks[p.slug] ?? []), ...(book.states[p.state] ?? [])].some((n) => letters(n).startsWith(q))).map((p) => p.slug));

  const words = typed.trim().split(/\s+/).filter((w) => letters(w)), telling = words.filter((w) => !PLACE.has(letters(w)));
  const own = (q: string) => new Set(Object.keys(book.parks).filter((slug) => book.parks[slug].some((n) => letters(n) === q)));
  const named = new Set([...own(letters(words.join(""))), ...own(letters(telling.join("")))]);
  for (const list of telling.length && telling.length < words.length ? [words, telling] : [words]) {
    // The longest run of words that is a name stands for its places. "गुजरात शेर" is a state and an animal, and both must fit.
    const sets: Set<string>[] = []; let known = false;
    for (let i = 0; i < list.length;) {
      let end = list.length; while (end > i && !names.has(letters(list.slice(i, end).join("")))) end--;
      if (end > i) { sets.push(names.get(letters(list.slice(i, end).join("")))!); known = true; i = end; } else sets.push(seek(list[i++]));
    }
    const fits = new Set([...(sets[0] ?? [])].filter((slug) => sets.every((s) => s.has(slug))));
    if (known && fits.size) return { fits, named };
    // Halfway through a name: ગુજ is the start of Gujarat. But शेर is a lion as well as the start of Shergarh, so both count.
    const plainly = seek(list.join(" ")), start = starting(letters(list.join("")));
    if (plainly.size || start.size) return { fits: new Set([...start, ...plainly]), named };
  }
  return { fits: new Set(), named };
}
