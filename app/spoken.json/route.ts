import names from "@/data/spoken.json";
import { allParks } from "@/lib/parks";
import type { Spoken } from "@/lib/spoken";
import { checklist } from "@/lib/wildlife";

export const dynamic = "force-static";
/** Hindi and Gujarati names of states, parks and animals, and where each animal lives. Fetched only when somebody types in those letters. */
export function GET() {
  const { kinds, parks } = checklist(), slugs = allParks().map((p) => p.slug), at = new Map(kinds.map((k, i) => [k.id, i]));
  const book: Spoken = { slugs, states: names.states, parks: names.parks,
    kinds: Object.entries(names.kinds as Record<string, string[]>).map(([id, all]) => [all, slugs.flatMap((s, i) => (parks[s]?.k.includes(at.get(id)!) ? [i] : []))]) };
  return Response.json(book);
}
