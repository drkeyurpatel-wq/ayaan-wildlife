import type { Kind } from "./wildlife-types";

// The journal. Everything is kept on the visitor's own phone, in a small database that every browser
// has (IndexedDB). Nothing is ever sent anywhere.
// A tick on a park's list and a diary entry are the same thing: one sighting.

export type Group = Kind["group"];
export interface Sighting {
  id: string;
  /** The kind on our list, or null when the visitor typed a name of their own. */
  kind: string | null;
  name: string;
  group: Group;
  /** Slug of a park in the guide, or null with the place in the visitor's own words. */
  park: string | null;
  place: string | null;
  /** The day, as "2027-01-31", on the visitor's own clock. */
  date: string;
  count?: number;
  note?: string;
  photo?: Blob;
  thumb?: Blob;
  /** When it was written down, in milliseconds. */
  made: number;
  /** True when it came from a single tick. */
  quick: boolean;
}
export interface Journal { status: "loading" | "ready" | "blocked"; list: Sighting[] }

/** An error with words that can be shown to the visitor. */
export class JournalError extends Error {}
const BLOCKED = "This browser is not letting Wild India keep anything, so that was not saved. Private windows often do this. Open the site in a normal window and try again.";
const FULL = "This phone is out of space, so that was not saved. Free some space, or remove a few photos from the journal, then try again.";
const FAILED = "That was not saved. Reload the page and try again.";
const wordsFor = (e: unknown) => (e instanceof JournalError ? e : new JournalError((e as DOMException)?.name === "QuotaExceededError" ? FULL : journal.status === "blocked" ? BLOCKED : FAILED));

/* ---------- The database ---------- */

const NAME = "wild-journal", STORE = "sightings";
/** Raise this when the shape changes, and add a step to `upgrade`. Never edit an old step: phones in use may still need it. */
const VERSION = 1;
function upgrade(db: IDBDatabase, from: number) {
  if (from < 1) db.createObjectStore(STORE, { keyPath: "id" });
}

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((yes, no) => {
    const ask = indexedDB.open(NAME, VERSION); // throws at once when storage is switched off
    ask.onupgradeneeded = (e) => upgrade(ask.result, e.oldVersion);
    ask.onerror = () => no(ask.error);
    ask.onblocked = () => no(new Error("another tab holds the older journal"));
    ask.onsuccess = () => {
      // A newer version of the app in another tab needs this one to let go.
      ask.result.onversionchange = () => { ask.result.close(); opening = null; };
      ask.result.onclose = () => { opening = null; };
      yes(ask.result);
    };
    setTimeout(() => no(new Error("the database never answered")), 8000);
  }).catch((e) => { opening = null; throw e; });
  return opening;
}

/** Does some work in one go: either all of it is kept, or none. */
async function work<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T> | void, again = true): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((yes, no) => {
      const t = db.transaction(STORE, mode), r = job(t.objectStore(STORE));
      t.oncomplete = () => yes(r ? r.result : undefined);
      t.onabort = () => no(t.error ?? new Error("stopped"));
      t.onerror = () => no(t.error);
    });
  } catch (e) {
    // iPhones drop the connection when the app has been in the background. Open it once more.
    if (!again || (e as DOMException)?.name !== "InvalidStateError") throw e;
    opening = null;
    return work(mode, job, false);
  }
}

/* ---------- What the pages see ---------- */

const EMPTY: Journal = { status: "loading", list: [] };
let journal: Journal = EMPTY;
const watchers = new Set<() => void>();
const show = (next: Journal) => { journal = next; watchers.forEach((w) => w()); };

let others: BroadcastChannel | null = null, started = false;
export function watchJournal(w: () => void) {
  watchers.add(w);
  if (!started) {
    started = true;
    try { others = new BroadcastChannel(NAME); others.onmessage = () => void load(); } catch {} // very old phones: no live refresh between tabs
    void load();
  }
  return () => { watchers.delete(w); };
}
export const readJournal = () => journal;
export const emptyJournal = () => EMPTY;

// Jobs run one after another, so a quick tick and untick always end up in that order.
let line: Promise<unknown> = Promise.resolve(), waiting = 0;
const queue = <T,>(job: () => Promise<T>): Promise<T> => { const p = line.then(job, job); line = p.catch(() => {}); return p; };

const load = (): Promise<void> => queue(async () => {
  try {
    const list = (await work<Sighting[]>("readonly", (s) => s.getAll())) ?? [];
    if (waiting) return void load(); // something was ticked meanwhile; read again once that is saved
    show({ status: "ready", list });
  } catch { show({ status: "blocked", list: [] }); }
});

/** Shows the change at once, then stores it. If storing fails, the change is taken back and the reason is thrown. */
async function change(ids: string[], next: (list: Sighting[]) => Sighting[], job: (s: IDBObjectStore) => void) {
  if (journal.status === "blocked") throw new JournalError(BLOCKED);
  const before = journal.list.filter((s) => ids.includes(s.id));
  show({ ...journal, list: next(journal.list) });
  waiting++;
  try {
    await queue(() => work("readwrite", job));
  } catch (e) {
    show({ ...journal, list: [...journal.list.filter((s) => !ids.includes(s.id)), ...before] });
    throw wordsFor(e);
  } finally { waiting--; }
  others?.postMessage("changed");
}

/** Adds sightings, or replaces the ones with the same id. */
export async function save(...list: Sighting[]) {
  const ids = list.map((s) => s.id);
  await change(ids, (old) => [...old.filter((s) => !ids.includes(s.id)), ...list], (s) => list.forEach((x) => s.put(x)));
  void askToKeep();
}
export const remove = (id: string) => change([id], (old) => old.filter((s) => s.id !== id), (s) => s.delete(id));
export const eraseAll = () => change(journal.list.map((s) => s.id), () => [], (s) => s.clear());

/** Ask the browser, once, not to clear the journal when the phone runs low on space. */
async function askToKeep() {
  if (recall("wild-journal-asked")) return;
  remember("wild-journal-asked", "yes");
  try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {} // not every browser can be asked
}

/* ---------- Small things remembered between visits ---------- */

export const recall = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch {} };
export const LAST_PARK = "wild-journal-park", NO_HINT = "wild-journal-hint", LAST_BACKUP = "wild-journal-backup";
export const forgetChoices = () => { for (const k of [LAST_PARK, NO_HINT, LAST_BACKUP]) try { localStorage.removeItem(k); } catch {} };

/* ---------- Making and reading sightings ---------- */

const two = (n: number) => String(n).padStart(2, "0");
/** A day on the visitor's own clock. (toISOString would give London's day, which is wrong in India before 5:30 am.) */
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const today = () => dayOf(new Date());
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""));

/** A tick that nobody has added anything to. Only these may be removed by unticking. */
export const isBareTick = (s: Sighting) => s.quick && !s.photo && !s.note && !s.count;
/** The same animal always gets the same key, whether it is on our list or typed by hand. */
export const keyOf = (s: Pick<Sighting, "kind" | "name">) => s.kind ?? `own:${s.name.trim().toLowerCase()}`;
/** Oldest first. Within a day, in the order they were written down. */
export const inOrder = (a: Sighting, b: Sighting) => a.date.localeCompare(b.date) || a.made - b.made;

export interface Seen { key: string; name: string; group: Group; kind: string | null; all: Sighting[] }
/** Every kind with at least one sighting, the newest discovery first. */
export function lifeList(list: Sighting[]): Seen[] {
  const out = new Map<string, Seen>();
  for (const s of [...list].sort(inOrder)) {
    const had = out.get(keyOf(s));
    if (had) had.all.push(s); else out.set(keyOf(s), { key: keyOf(s), name: s.name, group: s.group, kind: s.kind, all: [s] });
  }
  return [...out.values()].reverse();
}

export interface Visit { from: string; to: string; list: Sighting[] }
const DAY = 864e5, GAP = 3;
/** Days close together in one park are one visit. Newest visit first. */
export function visitsTo(list: Sighting[], park: string): Visit[] {
  const out: Visit[] = [];
  for (const s of list.filter((x) => x.park === park).sort(inOrder)) {
    const last = out[out.length - 1];
    if (last && Date.parse(s.date) - Date.parse(last.to) <= GAP * DAY) { last.to = s.date; last.list.push(s); } else out.push({ from: s.date, to: s.date, list: [s] });
  }
  return out.reverse();
}
