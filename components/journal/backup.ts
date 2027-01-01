import { JournalError, LAST_BACKUP, NAME_MOST, NOTE_MOST, dayOf, readJournal, reload, remember, save, today, type Group, type Sighting } from "@/lib/journal";

// One file with the whole journal, photos included, for the visitor to keep.
// The first line says what it is, and then every sighting has a line of its own. So a file of any size can be read
// bit by bit, and damage in one line leaves the others good. Keep it that way: people will bring back very old files.

const APP = "Wild India journal";

const asText = (b: Blob) => new Promise<string>((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
function asBlob(t: unknown): Blob | undefined {
  const m = typeof t === "string" && t.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
  if (!m) return undefined;
  try {
    const raw = atob((t as string).slice(m[0].length)), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: m[1] });
  } catch { return undefined; } // a damaged photo; the words beside it may still be good
}

/** Makes the file piece by piece. Each piece becomes a Blob at once, which the browser may keep outside its memory: a thousand photos as text would not fit.
    `lost` is the number of photos the browser could not read. */
export async function makeBackup(list: Sighting[]): Promise<{ file: File; lost: number }> {
  let lost = 0;
  const parts = [new Blob([`{"app":${JSON.stringify(APP)},"version":1,"count":${list.length},"saved":"${new Date().toISOString()}","sightings":[`])];
  for (const [i, s] of list.entries()) {
    const photo = s.photo && (await asText(s.photo).catch(() => { lost++; return undefined; })), thumb = s.thumb && (await asText(s.thumb).catch(() => undefined));
    parts.push(new Blob([i ? ",\n" : "\n", JSON.stringify({ ...s, photo, thumb })]));
  }
  return { file: new File([...parts, "\n]}"], `wild-india-journal-${today()}.json`, { type: "application/json" }), lost };
}

/** Opens the phone's share sheet when it takes this file, otherwise downloads it. Says which, or "stopped" when the visitor changed their mind. */
export async function handOver(file: File, title: string): Promise<"shared" | "saved" | "stopped"> {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return "shared"; } catch (e) { if ((e as DOMException).name === "AbortError") return "stopped"; }
  }
  download(file);
  return "saved";
}
export function download(file: File) {
  const a = document.createElement("a"), url = URL.createObjectURL(file);
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const noteBackup = () => remember(LAST_BACKUP, today());

const WRONG = "That is not a Wild India backup, so nothing was changed. Choose the file whose name starts with wild-india-journal.";
const NEWER = "That backup was made by a newer version of Wild India, so nothing was changed. Reload the page, then try again.";
const DAMAGED = "That backup is damaged and no sighting in it can be read, so nothing was changed. If you have another copy, try that one.";
const GROUPS: Group[] = ["mammal", "bird", "reptile", "other"];
const words = (v: unknown, most: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, most) : null);
/** True for a day that exists. 30 February does not. */
const isDay = (t: string) => { const [y, m, d] = t.split("-").map(Number); return /^\d{4}-\d\d-\d\d$/.test(t) && dayOf(new Date(y, m - 1, d)) === t; };

/** One sighting from a file. Anything odd is left out, so a damaged file cannot break the journal. */
function tidy(x: Record<string, unknown> | null): Sighting | null {
  const id = words(x?.id, 80), name = words(x?.name, NAME_MOST), date = words(x?.date, 10);
  if (!x || !id || !name || !date || !isDay(date)) return null;
  const note = words(x.note, NOTE_MOST), photo = asBlob(x.photo), thumb = asBlob(x.thumb) ?? photo, count = Number(x.count);
  return {
    id, name, date, kind: words(x.kind, 80), group: GROUPS.includes(x.group as Group) ? (x.group as Group) : "other", park: words(x.park, 80), place: words(x.place, 120),
    made: Number(x.made) || Date.now(), quick: x.quick === true, ...(count >= 1 && { count: Math.round(count) }), ...(note && { note }), ...(photo && { photo, thumb }),
  };
}

const PHOTO = /,"(?:photo|thumb)":/;
/** The sightings in one line: one, or all of them when another program has put the whole file on one line. Null when it cannot be read. */
function readLine(line: string): unknown[] | null {
  try { const x = JSON.parse(line); return Array.isArray(x?.sightings) ? x.sightings : [x]; } catch {}
  // The photo is nearly all of a line, and stands at its end. If the damage is there, the words before it are still good.
  const at = line.search(PHOTO);
  try { return at < 0 ? null : [JSON.parse(line.slice(0, at) + "}")]; } catch { return null; }
}

/** The file line by line, without ever holding all of it. (One text with a thousand photos is more than a browser allows.) */
async function* linesOf(file: File) {
  const from = file.stream().getReader(), letters = new TextDecoder();
  let rest = "";
  try {
    for (;;) {
      // When the file cannot be read any further, what came before still counts.
      const { done, value } = await from.read().catch(() => ({ done: true, value: undefined })), all = (rest + letters.decode(value, { stream: !done })).split("\n");
      rest = done ? "" : all.pop()!;
      yield* all;
      if (done) return;
    }
  } catch {} // one endless line: not something we made
}

export interface Back { added: number; had: number; /** Photos put back into sightings that were here without one. */ photos: number; /** Sightings that could not be read. */ bad: number; /** Sightings whose photo could not be read. */ lost: number; /** Why it ended early, in words for the visitor. */ stopped?: string }
const GROUP = 20;
/** Adds what the journal does not have yet, a few sightings at a time. What is already there always stays as it is.
    The one thing added to it is a missing photo: a damaged copy may have been brought back first, and then a good one. */
export async function bringBack(file: File, tell: (done: number) => void = () => {}): Promise<Back> {
  const head = (await file.slice(0, 400).text().catch(() => "")).split('"sightings"')[0], number = (key: string) => Number(head.match(new RegExp(`"${key}":\\s*(\\d+)`))?.[1] ?? 0);
  const ours = new RegExp(`"app":\\s*"${APP}"`).test(head);
  // Our name on the file is enough when the first line is the damaged one.
  if (!ours && !(file.name.startsWith("wild-india-journal") && file.size)) throw new JournalError(WRONG);
  if (ours && number("version") > 1) throw new JournalError(NEWER);

  const here = new Map(readJournal().list.map((s) => [s.id, s])), have = new Map(here), back: Back = { added: 0, had: 0, photos: 0, bad: 0, lost: 0 };
  let group: Sighting[] = [], first = true, ended = false;
  const store = async () => {
    if (group.length) await save(...group);
    const photos = group.filter((s) => here.has(s.id)).length;
    back.photos += photos; back.added += group.length - photos; group = [];
    tell(back.added);
  };
  try {
    for await (const raw of linesOf(file)) {
      const line = raw.trim().replace(/,$/, "");
      if (!line) continue;
      if (line === "]}") { ended = true; continue; }
      const found = readLine(line);
      if (first) { first = false; if (!found) continue; ended = true; } // the first line holds no sighting, unless it holds them all
      for (const x of found ?? [null]) {
        const s = tidy(x as Record<string, unknown> | null), mine = s && have.get(s.id);
        if (!s) { back.bad++; continue; }
        if (mine) back.had++;
        if (mine && (mine.photo || !s.photo)) continue;
        if (!s.photo && PHOTO.test(line)) back.lost++;
        const next = mine ? { ...mine, photo: s.photo, thumb: s.thumb } : s;
        have.set(s.id, next); group.push(next);
      }
      if (group.length >= GROUP) await store();
    }
    await store();
  } catch (e) { back.stopped = (e as Error).message; } // out of space, most likely. The groups before it are kept.
  if (!back.added && !back.photos && back.stopped) throw new JournalError(back.stopped);
  // A file that was cut short has no broken lines to count, but its first line says how many there should be.
  if (!back.stopped) back.bad = Math.max(back.bad, number("count") - back.added - back.had);
  if (!back.added && !back.had && (back.bad || !ended)) throw new JournalError(DAMAGED);
  if (back.added || back.photos) await reload();
  return back;
}
