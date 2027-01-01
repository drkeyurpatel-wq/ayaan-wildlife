import type { Chance } from "./types";
import type { Track } from "./tracks";

/** One kind of animal or bird on the tick lists. The id never changes, because journals on people's phones point at it. */
export interface Kind { id: string; name: string; sci?: string; group: "mammal" | "bird" | "reptile" | "other"; track: Track; photo?: string; /** Other names, for searching. */ also?: string; /** The everyday Hindi name, in English letters. */ hindi?: string; /** Names in Hindi and Gujarati letters, for searching. */ said?: string[] }
/** The file at /checklist.json. Kinds are numbered by their place in `kinds`, to keep it small. */
export interface Checklist {
  kinds: Kind[];
  /** Per park slug. `k` lists the kinds found there. `c` gives the chance of seeing some of them, `m` the months for visiting birds (a 12-bit mask, January is 1). */
  parks: Record<string, { n: string; s: string; k: number[]; c?: Record<number, Chance>; m?: Record<number, number> }>;
}
