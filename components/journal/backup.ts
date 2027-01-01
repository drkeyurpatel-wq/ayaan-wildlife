import { JournalError, LAST_BACKUP, readJournal, remember, save, today, type Group, type Sighting } from "@/lib/journal";

// One file with the whole journal, photos included, for the visitor to keep.

const APP = "Wild India journal";

const asText = (b: Blob) => new Promise<string>((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
function asBlob(t: unknown): Blob | undefined {
  const m = typeof t === "string" && t.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
  if (!m) return undefined;
  const raw = atob((t as string).slice(m[0].length)), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

/** The file is put together piece by piece, because all the photos in one long text could be too much for a phone. */
export async function makeBackup(list: Sighting[]): Promise<File> {
  const parts: string[] = [`{"app":${JSON.stringify(APP)},"version":1,"saved":"${new Date().toISOString()}","sightings":[`];
  for (const [i, s] of list.entries()) parts.push((i ? ",\n" : "\n") + JSON.stringify({ ...s, photo: s.photo && (await asText(s.photo)), thumb: s.thumb && (await asText(s.thumb)) }));
  return new File([...parts, "\n]}"], `wild-india-journal-${today()}.json`, { type: "application/json" });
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
const GROUPS: Group[] = ["mammal", "bird", "reptile", "other"];
const words = (v: unknown, most: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, most) : null);

/** One sighting from a file. Anything odd is left out, so a damaged file cannot break the journal. */
function tidy(x: Record<string, unknown> | null): Sighting | null {
  const id = words(x?.id, 80), name = words(x?.name, 120), date = words(x?.date, 10);
  if (!x || !id || !name || !date || !/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) return null;
  const note = words(x.note, 4000), photo = asBlob(x.photo), thumb = asBlob(x.thumb) ?? photo, count = Number(x.count);
  return {
    id, name, date, kind: words(x.kind, 80), group: GROUPS.includes(x.group as Group) ? (x.group as Group) : "other", park: words(x.park, 80), place: words(x.place, 120),
    made: Number(x.made) || Date.now(), quick: x.quick === true, ...(count >= 1 && { count: Math.round(count) }), ...(note && { note }), ...(photo && { photo, thumb }),
  };
}

/** Adds what the journal does not have yet. What is already there always stays as it is. */
export async function bringBack(file: File): Promise<{ added: number; had: number }> {
  let data: { app?: unknown; version?: unknown; sightings?: unknown };
  try { data = JSON.parse(await file.text()); } catch { throw new JournalError(WRONG); }
  if (data?.app !== APP || !Array.isArray(data.sightings)) throw new JournalError(WRONG);
  if (Number(data.version) > 1) throw new JournalError("That backup was made by a newer version of Wild India. Reload the page, then try again.");
  let all: Sighting[];
  try { all = data.sightings.map(tidy).filter((s) => s !== null); } catch { throw new JournalError(WRONG); }
  if (data.sightings.length && !all.length) throw new JournalError("That backup is damaged, so nothing was changed. If you have another copy, try that one.");
  const have = new Set(readJournal().list.map((s) => s.id)), fresh = [...new Map(all.filter((s) => !have.has(s.id)).map((s) => [s.id, s])).values()];
  if (fresh.length) await save(...fresh);
  return { added: fresh.length, had: all.length - fresh.length };
}
