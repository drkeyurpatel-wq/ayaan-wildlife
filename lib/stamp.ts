import type { Track } from "./tracks";

// The park stamps. Everything about a stamp is worked out from the park's name, so a park always
// gets the same ink, the same edge and the same tilt. The page draws it as SVG (components/journal/Stamp.tsx)
// and the picture to share draws it on a canvas (components/journal/picture.ts). Both use these numbers.

export interface StampFor { slug: string; short: string; state: string; track: Track }
export interface StampPlan {
  tilt: number;
  /** Name of a colour variable in globals.css. */
  ink: string;
  edge: number;
  /** Words on the rim. A long name runs over the top and along the bottom; then there is no room for the state. */
  top: string; bottom: string; size: number; small: number;
  /** Where the little marks between the two go, in degrees from the top. */
  marks: number[];
  /** Spots where the ink did not take: x, y and size. */
  worn: [number, number, number][];
}

/** Short numbers, the same on every machine. */
const round = (n: number) => Math.round(n * 100) / 100;
const INKS = ["--besttext", "--focus", "--ink", "--closedink"];
/** The circle the letters stand on, for a stamp 200 wide. Bigger letters stand lower, so they stay in the middle of the rim. */
export const rimTop = (size: number) => 78.5 - size * 0.3;
export const rimBottom = (size: number) => 78.5 + size * 0.32;

/** A number from a word, and then as many more as needed, always the same ones. */
function dice(word: string) {
  let n = 2166136261;
  for (const c of word) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return () => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
}

/** Roughly how wide a word is in our narrow font, for letters 1 high. */
const wide = (t: string) => [...t].reduce((w, c) => w + (/[iljtfrI'.,() -]/.test(c) ? 0.27 : /[mwMW]/.test(c) ? 0.72 : /[A-Z]/.test(c) ? 0.54 : 0.46), 0);
const degrees = (t: string, size: number, r: number) => (wide(t) * size * 180) / (Math.PI * r);

const over = (t: string, size: number) => degrees(t, size, rimTop(size)), under = (t: string, size: number) => degrees(t, size, rimBottom(size));

/** Cuts a long name at the space nearest its middle. */
function halves(name: string): [string, string] {
  const gaps = [...name].flatMap((c, i) => (c === " " ? [i] : []));
  if (!gaps.length) return [name, ""];
  const at = gaps.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at + 1)];
}

export function planStamp(p: StampFor): StampPlan {
  const roll = dice(p.slug), turn = roll(), lean = 2 + roll() * 7;
  // Worn spots fall on the rings and on the track, never on the words or the date, so those can always be read.
  const worn = Array.from({ length: 34 }, (_, i): [number, number, number] => {
    const a = roll() * 6.283, r = i < 14 ? 92 + roll() * 7 : i < 22 ? 62 + roll() * 4 : 22 * Math.sqrt(roll()), y = i < 22 ? 100 : 76;
    return [round(100 + r * Math.cos(a)), round(y + r * Math.sin(a)), round(0.45 + roll() ** 4 * 1.6)];
  });
  // A short name gets bigger letters, so "Gir" fills its stamp as well as "Ranthambore" does.
  let top = p.short, bottom = p.state, size = 27, small = 15;
  while (size > 21 && over(top, size) > 110) size -= 0.5;
  while (size > 17 && over(top, size) > 205) size -= 0.5;
  if (over(top, size) > 205) {
    [top, bottom] = halves(p.short); size = 21;
    while (size > 12 && (over(top, size) > 165 || under(bottom, size) > 165)) size -= 0.5;
    small = size;
  } else while (small > 11 && under(bottom, small) > 320 - over(top, size)) small -= 0.5;
  const a = over(top, size) / 2, b = 180 - under(bottom, small) / 2, mid = (a + b) / 2;
  return { tilt: round(turn < 0.5 ? -lean : lean), ink: INKS[Math.floor(roll() * INKS.length)], edge: Math.floor(roll() * 3), top, bottom, size, small, marks: [round(mid), round(360 - mid)], worn };
}

const ring = (r: number, w: number, dash = "") => `<circle cx="100" cy="100" r="${r}" fill="none" stroke="currentColor" stroke-width="${w}"${dash && ` stroke-dasharray="${dash}"`}/>`;
/** A wavy edge, like a bottle top. */
const waves = () => { const n = 44, at = (i: number, r: number) => { const a = (i * Math.PI * 2) / n; return `${(100 + r * Math.sin(a)).toFixed(2)} ${(100 - r * Math.cos(a)).toFixed(2)}`; }; return `<path d="M${at(0, 95)}${Array.from({ length: n }, (_, i) => `Q${at(i + 0.5, 100.5)} ${at(i + 1, 95)}`).join("")}Z" fill="none" stroke="currentColor" stroke-width="3"/>`; };

/** The rings and the marks between the words. */
export function stampRings(plan: Pick<StampPlan, "edge" | "marks">): string {
  const edge = [ring(96, 4) + ring(64, 1.8), ring(97.5, 1.8) + ring(93, 3) + ring(64, 1.8), waves() + ring(64, 2.4, "1 5.702")][plan.edge];
  const mark = (deg: number) => { const a = (deg * Math.PI) / 180, x = round(100 + 79 * Math.sin(a)), y = round(100 - 79 * Math.cos(a)); return `<path d="M${x} ${round(y - 4.2)}L${round(x + 4.2)} ${y}L${x} ${round(y + 4.2)}L${round(x - 4.2)} ${y}Z" fill="currentColor"/>`; };
  return edge.replace(/stroke-dasharray="1 /, 'stroke-linecap="round" stroke-dasharray="1 ') + plan.marks.map(mark).join("");
}
/** The two lines that hold the date. */
export const DATE_LINES = '<path d="M39.500 108H160.500M39.500 133H160.500" stroke="currentColor" stroke-width="1.800"/>';
