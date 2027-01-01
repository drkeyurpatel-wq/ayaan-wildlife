import { allParks, shortOf, trackOf } from "@/lib/parks";
import type { Place } from "./data";

/** Every park, for the journal to choose from. Runs only when the site is built. */
export const allPlaces = (): Place[] => allParks().map((p) => ({ slug: p.slug, short: shortOf(p), name: p.name, state: p.state, track: trackOf(p), ...(p.access?.status === "no_visits" && { closed: true }) })).sort((a, b) => a.short.localeCompare(b.short));
