"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { emptyJournal, readJournal, watchJournal, type Group } from "@/lib/journal";
import type { StampFor } from "@/lib/stamp";
import type { Track } from "@/lib/tracks";
import type { Checklist, Kind } from "@/lib/wildlife-types";

/** What the journal needs to know about a park. The pages make this list when the site is built. */
export interface Place extends StampFor { name: string; closed?: boolean }

export const useJournal = () => useSyncExternalStore(watchJournal, readJournal, emptyJournal);

export interface Kinds extends Checklist { byId: Map<string, Kind> }
let kinds: Promise<Kinds> | null = null;
const fetchKinds = () => (kinds ??= fetch("/checklist.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
  .then((c: Checklist) => ({ ...c, byId: new Map(c.kinds.map((k) => [k.id, k])) })).catch((e) => { kinds = null; throw e; }));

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
