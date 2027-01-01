"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { emptyJournal, readJournal, watchJournal, type Group, type Sighting } from "@/lib/journal";
import type { StampFor } from "@/lib/stamp";
import type { Track } from "@/lib/tracks";
import type { Checklist, Kind } from "@/lib/wildlife-types";
import { kindFindable, nameBook, plain, type Findable } from "./find";

/** What the journal needs to know about a park. The pages make this list when the site is built. */
export interface Place extends StampFor { name: string; closed?: boolean }

export const useJournal = () => useSyncExternalStore(watchJournal, readJournal, emptyJournal);

/** The sightings as the pages show them. A name typed by hand joins the kind on our list with the same name, also when that kind
    was added later, so no animal counts twice. What is stored stays as it was typed. */
export const useJoined = (list: Sighting[], kinds: Kinds | null) => useMemo(() => (kinds ? list.map((s) => {
  const k = s.kind ? undefined : kinds.byName.get(plain(s.name));
  return k ? { ...s, kind: k.id, name: k.name, group: k.group } : s;
}) : list), [list, kinds]);

/** `words` is what a search looks through, in the order of `kinds`. */
export interface Kinds extends Checklist { byId: Map<string, Kind>; byName: Map<string, Kind>; words: Findable[] }
let kinds: Promise<Kinds> | null = null;
const fetchKinds = () => (kinds ??= fetch("/checklist.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
  .then((c: Checklist) => ({ ...c, byId: new Map(c.kinds.map((k) => [k.id, k])), byName: nameBook(c.kinds), words: c.kinds.map(kindFindable) })).catch((e) => { kinds = null; throw e; }));

/** The list of kinds: null while it loads, "failed" when it cannot be had. */
export function useKinds(): [Kinds | null | "failed", () => void] {
  const [got, setGot] = useState<Kinds | null | "failed">(null), [go, setGo] = useState(0);
  useEffect(() => { let here = true; fetchKinds().then((k) => here && setGot(k), () => here && setGot("failed")); return () => { here = false; }; }, [go]);
  return [got, () => { setGot(null); setGo(go + 1); }];
}

/** The three parts of every list. Crocodiles, snakes and frogs are animals to most people, so they are not under "Others". */
export type Tab = "animals" | "birds" | "others";
export const TABS: { key: Tab; label: string }[] = [{ key: "animals", label: "Animals" }, { key: "birds", label: "Birds" }, { key: "others", label: "Others" }];
export const tabOf = (g: Group): Tab => (g === "bird" ? "birds" : g === "other" ? "others" : "animals");
/** The print for something typed by hand. */
export const trackOfGroup: Record<Group, Track> = { mammal: "paw", bird: "bird", reptile: "reptile", other: "flower" };
export const trackOfEntry = (s: Pick<Sighting, "kind" | "name" | "group">, kinds: Kinds | null): Track =>
  kinds?.byId.get(s.kind ?? "")?.track ?? (s.group !== "bird" && /\b(snake|cobra|python|viper|krait)s?\b/i.test(s.name) ? "snake" : trackOfGroup[s.group]);

/** The parks of the trip this visitor planned on the trip page, in order. Empty until the page is in the browser. */
export function usePlanned(places: Map<string, Place>): Place[] {
  const [slugs, setSlugs] = useState<string[]>([]);
  useEffect(() => { try { setSlugs(JSON.parse(localStorage.getItem("wild-india-trip") ?? "{}").trip.stops.map((s: { slug: string }) => s.slug)); } catch {} }, []); // no trip, or not one we can read
  return useMemo(() => [...new Set(slugs)].map((s) => places.get(s)).filter((p) => p !== undefined && !p.closed) as Place[], [slugs, places]);
}
