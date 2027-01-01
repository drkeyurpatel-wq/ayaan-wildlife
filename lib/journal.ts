import { onHomeScreen } from "./install";
import type { Kind } from "./wildlife-types";

// The journal. Everything is kept on the visitor's own device, in a small database that every browser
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
/** "blocked": this browser keeps nothing. "stuck": the journal is there, but it did not open this time. */
export interface Journal { status: "loading" | "ready" | "blocked" | "stuck"; list: Sighting[] }
/** The longest name and note we keep, in letters. */
export const NAME_MOST = 120, NOTE_MOST = 20000;

/** An error with words that can be shown to the visitor. */
export class JournalError extends Error {}
const BLOCKED = "This browser is not letting Wild India keep anything, so that was not saved. Some private windows and settings do this. Open the site in a normal window and try again.";
const FULL = "This device is out of space, so that was not saved. Free some space, or remove a few photos from the journal, then try again.";
const FAILED = "That was not saved. Try once more. If it fails again, close Wild India, open it again and try then.";
/** Storage is switched off for this site. Every other error may pass, so only this one counts as "blocked". */
const isOff = (e: unknown) => !globalThis.indexedDB || (e as DOMException)?.name === "SecurityError";
const isFull = (e: unknown) => (e as DOMException)?.name === "QuotaExceededError";
const wordsFor = (e: unknown) => new JournalError(isFull(e) ? FULL : isOff(e) ? BLOCKED : FAILED);

/* ---------- The database ---------- */

const NAME = "wild-journal", STORE = "sightings";
/** Raise this when the shape changes, and add a step to `upgrade`. Never edit an old step: devices in use may still need it.
    A step may only ADD things. An older copy of this page, kept for offline use, can meet the newer journal and must still be able to read it. */
const VERSION = 1;
function upgrade(db: IDBDatabase, from: number) {
  if (from < 1) db.createObjectStore(STORE, { keyPath: "id" });
}

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((yes, no) => {
    const ask = (version?: number) => {
      const asked = indexedDB.open(NAME, version); // throws at once when storage is switched off
      asked.onupgradeneeded = (e) => upgrade(asked.result, e.oldVersion);
      // The journal is newer than this page. Without a number the browser opens it as it is.
      asked.onerror = () => (version && asked.error?.name === "VersionError" ? ask() : no(asked.error));
      asked.onsuccess = () => {
        // A newer version of the app in another tab needs this one to let go.
        asked.result.onversionchange = () => { asked.result.close(); opening = null; };
        asked.result.onclose = () => { opening = null; };
        yes(asked.result);
      };
    };
    ask(VERSION);
    setTimeout(() => no(new Error("the database never answered")), 6000);
  }).catch((e) => { opening = null; throw e; });
  return opening;
}

/** Does some work in one go: either all of it is kept, or none. */
async function work<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T> | void, again = true): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise((yes, no) => {
      const t = db.transaction(STORE, mode);
      let r: IDBRequest<T> | void;
      t.oncomplete = () => yes(r ? r.result : undefined);
      t.onabort = () => no(t.error ?? new Error("stopped"));
      try { r = job(t.objectStore(STORE)); } catch (e) { no(e); t.abort(); }
    });
  } catch (e) {
    // iPhones drop the connection when the app has been in the background. Open it afresh, once.
    if (!again || isOff(e) || isFull(e)) throw e;
    opening?.then((db) => db.close(), () => {});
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
  } catch (e) {
    // A list that is already on the screen stays there. It is still true.
    if (journal.status !== "ready") show({ status: isOff(e) ? "blocked" : "stuck", list: [] });
  }
});
export const tryAgain = () => { show(EMPTY); void load(); };
/** Reads everything again. Photos then come from the database and no longer fill the memory. */
export const reload = load;

/** Shows the change at once, then stores it. If storing fails, the change is taken back and the reason is thrown. */
async function change(ids: string[], next: (list: Sighting[]) => Sighting[], job: (s: IDBObjectStore) => void) {
  if (journal.status === "blocked" || journal.status === "stuck") throw new JournalError(journal.status === "blocked" ? BLOCKED : FAILED);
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
/** Saves only the parts that were changed, on top of what is stored now: another tab may have added a photo meanwhile.
    A part that is undefined is taken away. A sighting that is new, or was erased in another tab, is written whole.
    When another tab has changed the note as well, both notes are kept, one under the other. */
export async function edit(before: Partial<Sighting> & Pick<Sighting, "id" | "made" | "quick">, parts: Partial<Sighting>): Promise<Sighting> {
  const { id } = before, rest = (list: Sighting[]) => list.filter((s) => s.id !== id);
  const notes = (now?: Sighting) => (now?.note && "note" in parts && now.note !== before.note && now.note !== parts.note ? { note: [now.note, parts.note].filter(Boolean).join("\n\n") } : {});
  const join = (now?: Sighting) => Object.fromEntries(Object.entries({ ...(now ?? before), ...parts, ...notes(now) }).filter(([, v]) => v !== undefined)) as unknown as Sighting;
  let kept = join(journal.list.find((s) => s.id === id));
  await change([id], (old) => [...rest(old), kept], (s) => { const now = s.get(id); now.onsuccess = () => { kept = join(now.result); s.put(kept); }; });
  show({ ...journal, list: journal.list.map((s) => (s.id === id ? kept : s)) });
  void askToKeep();
  return kept;
}
export const remove = (id: string) => change([id], (old) => old.filter((s) => s.id !== id), (s) => s.delete(id));
export const eraseAll = () => change(journal.list.map((s) => s.id), () => [], (s) => s.clear());

const ASKED = "wild-journal-asked";
/** Ask the browser not to clear the journal when the device runs low on space: at the first save, and after that once a day,
    but only from the home screen. Chrome says yes more easily there. Elsewhere Firefox would show its question again and again. */
async function askToKeep() {
  const last = recall(ASKED);
  if (last === today() || (last && !onHomeScreen())) return;
  remember(ASKED, today());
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
