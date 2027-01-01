"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Track from "@/components/Track";
import { LAST_PARK, NAME_MOST, NOTE_MOST, edit, newId, readJournal, recall, remember, remove, save, today, type Group, type Sighting } from "@/lib/journal";
import { Dialog, longDay, useBlobUrl, type Told } from "./bits";
import type { Kinds, Place } from "./data";
import { find, findable, plain } from "./find";
import { shrink, takenOn } from "./photo";

const ELSEWHERE = "*elsewhere";

/* ---------- What was written but not saved ---------- */

// Esc, the cross, Back or a closed tab must never cost anyone their words. Until a sighting is saved or thrown away, its
// words are kept in sessionStorage, which outlives a reload, and its photo in memory, which does not.

/** What stands in the boxes, just as it was typed. */
interface Form { text: string; kind: string | null; group: Group; park: string | null; elsewhere: boolean; place: string; date: string; count: string; note: string }
interface Pics { photo?: Blob; thumb?: Blob }
type Start = Partial<Pick<Sighting, "name" | "park" | "kind" | "group">>;
/** For a sighting that is being changed, `form` holds only the boxes that were touched. `told` is set once the visitor has been told. */
interface Draft { entry?: Sighting; start?: Start; form: Partial<Form>; photo: boolean; told: boolean }

const DRAFTS = "wild-drafts", pictures = new Map<string, Pics>();
const drafts = (): Record<string, Draft> => { try { return JSON.parse(sessionStorage.getItem(DRAFTS) ?? "{}"); } catch { return {}; } };
const store = (all: Record<string, Draft>) => { try { sessionStorage.setItem(DRAFTS, JSON.stringify(all)); } catch {} };
/** Each sighting has a draft of its own, so starting another one never costs you the first. */
const draftKey = (entry?: Sighting, start?: Start) => entry?.id ?? `new ${start?.name ?? ""}`;
function forget(key: string) { const all = drafts(); delete all[key]; store(all); pictures.delete(key); }
export function forgetDrafts() { store({}); pictures.clear(); }

const notSaved = (goOn: () => void): Told => ({ text: "Your sighting was not saved.", action: { label: "Go on writing", run: goOn } });
/** Offers a half-written sighting again after a reload, after Back, or when a phone has closed the page to save memory (the camera often makes it do that). */
export function useUnsaved(ready: boolean, tell: (t: Told) => void, open: (entry?: Sighting, start?: Start) => void) {
  const now = useRef(open); now.current = open;
  useEffect(() => {
    if (!ready) return;
    const all = drafts(), d = Object.values(all).findLast((x) => !x.told);
    if (!d) return;
    Object.values(all).forEach((x) => { x.told = true; }); store(all);
    tell(notSaved(() => now.current(d.entry && (readJournal().list.find((s) => s.id === d.entry!.id) ?? d.entry), d.start)));
  }, [ready, tell]);
}

/** Deletes a sighting, and offers to take that back. */
export async function drop(s: Sighting, tell: (t: Told) => void) {
  const now = readJournal().list.find((x) => x.id === s.id) ?? s, bad = (e: unknown) => tell({ text: (e as Error).message, bad: true });
  try { await remove(s.id); } catch (e) { return bad(e); }
  forget(s.id);
  tell({ text: `Your sighting of ${s.name} is deleted.`, action: { label: "Undo", run: () => void save(now).then(() => tell({ text: `Your sighting of ${s.name} is back.`, at: s.id }), bad) } });
}

/* ---------- The window ---------- */

interface Props {
  kinds: Kinds | null;
  parks: Place[];
  /** The sighting to change, or what is known already about a new one. */
  entry?: Sighting;
  start?: Start;
  tell: (t: Told) => void;
  onClose: () => void;
  /** Opens this window again, for "Go on writing". */
  onReopen: () => void;
  onSaved: (s: Sighting, isNew: boolean) => void;
  onDelete?: (s: Sighting) => void;
}

/** Write down a sighting, or change one. */
export default function EntryDialog({ kinds, parks, entry, start, tell, onClose, onReopen, onSaved, onDelete }: Props) {
  const key = draftKey(entry, start), [id] = useState(() => entry?.id ?? newId()), [draft, setDraft] = useState<Draft | undefined>(() => drafts()[key]);
  const blank = (): Form => ({
    text: entry?.name ?? start?.name ?? "", kind: entry?.kind ?? start?.kind ?? null, group: entry?.group ?? start?.group ?? "mammal",
    park: entry ? entry.park : start?.park !== undefined ? start.park : recall(LAST_PARK), elsewhere: !!entry && !entry.park, place: entry?.place ?? "",
    date: entry?.date ?? today(), count: entry?.count ? String(entry.count) : "", note: entry?.note ?? "",
  });
  /** The form before anything was typed. Only boxes that differ from it are saved. */
  const [base, setBase] = useState(blank), [form, setForm] = useState<Form>(() => ({ ...base, ...draft?.form })), put = (part: Partial<Form>) => setForm((f) => ({ ...f, ...part }));
  const { text, kind, group, park, elsewhere, place, date, count, note } = form;
  /** Null until the visitor chooses a photo or removes the one that was there. */
  const [pics, setPics] = useState<Pics | null>(() => pictures.get(key) ?? null), photo = pics ? pics.photo : entry?.photo;
  const [taken, setTaken] = useState<string | null>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState<{ at: "kind" | "date" | "count" | "photo" | "all"; text: string } | null>(null);
  const shot = useBlobUrl(photo), top = useRef<HTMLDivElement>(null), here = parks.find((p) => p.slug === park);

  const changed = (k: keyof Form) => form[k] !== base[k], touched = (...boxes: (keyof Form)[]) => boxes.some(changed);
  // Choosing another park or day for a new sighting, and nothing more, is not worth a message.
  const worth = (entry ? !!pics || touched("park", "elsewhere", "date") : !!pics?.photo) || touched("text", "kind", "group", "place", "count", "note");
  const keepDraft = (told: boolean) => store({ ...drafts(), [key]: {
    entry: entry && { ...entry, photo: undefined, thumb: undefined }, start, photo: !!pics?.photo, told,
    form: entry ? Object.fromEntries((Object.keys(form) as (keyof Form)[]).filter(changed).map((k) => [k, form[k]])) : form,
  } });
  useEffect(() => {
    if (!worth) return forget(key);
    keepDraft(false); if (pics) pictures.set(key, pics);
  }, [form, pics]); // eslint-disable-line react-hooks/exhaustive-deps
  const startAgain = () => { const b = blank(); setBase(b); setForm(b); setPics(null); setTaken(null); setWrong(null); setDraft(undefined); };

  // The window may be closed while it is still saving. Then it says "not saved" only if that turns out to be true.
  const gone = useRef(false), saving = useRef(false);
  const leave = () => {
    gone.current = true;
    if (worth && !saving.current) { keepDraft(true); tell(notSaved(onReopen)); }
    onClose();
  };

  const parkList = useMemo(() => parks.filter((p) => !p.closed).map((p) => findable(p.slug, p.short, p.name, p.state)), [parks]);
  const local = useMemo(() => (park && kinds?.parks[park]?.k.map((i) => kinds.kinds[i].id)) || [], [park, kinds]);

  const kindOptions = useMemo((): Option[] => {
    if (!kinds) return [];
    const typed = plain(text), nearby = new Set(local);
    // Before anything is typed, offer what people usually see in this park. After that, what lives here comes before the rest.
    const ids = typed ? find(text, kinds.words) : local, best = ids.slice(0, 40), sorted = typed ? [...best.filter((i) => nearby.has(i)), ...best.filter((i) => !nearby.has(i))] : best;
    const rows = sorted.slice(0, 7).map((id) => { const k = kinds.byId.get(id)!; return { key: id, label: k.name, sub: [k.sci, k.hindi && `Hindi: ${k.hindi}`].filter(Boolean).join(", "), icon: k.track }; });
    const same = kinds.byName.has(typed);
    return typed.length > 1 && !same ? [...rows, { key: "", label: `Use “${text.trim()}” as you typed it` }] : rows;
  }, [text, kinds, local]);

  const choose = (key: string) => {
    setWrong(null);
    if (!key) return put({ kind: null, text: text.trim() });
    const k = kinds!.byId.get(key)!; put({ kind: k.id, text: k.name, group: k.group });
  };

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true); setWrong(null); setTaken(null);
    try {
      const day = await takenOn(file);
      const made = await shrink(file);
      if (gone.current) pictures.set(key, made); else setPics(made);
      if (day && day !== date) setTaken(day);
    } catch { setWrong({ at: "photo", text: "That photo could not be opened here. Try another one, or save it as a JPEG first." }); }
    setBusy(false);
  }

  async function keep(e: React.FormEvent) {
    e.preventDefault();
    const name = text.trim();
    const stop = (at: "kind" | "date" | "count", words: string) => { setWrong({ at, text: words }); box(at)?.focus(); }, box = (at: string) => top.current?.querySelector<HTMLInputElement>(`[name=${at}]`);
    if (!name) return stop("kind", "Type what you saw first.");
    if (!date) return stop("date", "Choose the day you saw it.");
    // A day that was there already may stay. In another country it can still be yesterday.
    if (date !== entry?.date) {
      if (date > today()) return stop("date", "That day has not come yet. Choose today or an earlier day.");
      if (date < "1900") return stop("date", "That year is too long ago. Check the year.");
    }
    const n = Number(count);
    if (box("count")?.validity.badInput || (count && !(Number.isInteger(n) && n >= 1 && n <= 99999))) return stop("count", "Write a whole number from 1 to 99999, or leave it empty.");
    // Someone who typed a whole name without choosing it from the list still means the one on the list.
    const known = kind ? kinds?.byId.get(kind) : kinds?.byName.get(plain(name));
    const slug = elsewhere ? null : park, has = (...boxes: (keyof Form)[]) => !entry || touched(...boxes);
    const parts: Partial<Sighting> = {
      ...(has("text", "kind", "group") && { kind: known?.id ?? kind, name: known?.name ?? name, group: known?.group ?? group }),
      ...(has("park", "elsewhere", "place") && { park: slug, place: slug ? null : place.trim() || null }),
      ...(has("date") && { date }), ...(has("count") && { count: n || undefined }), ...(has("note") && { note: note.trim() || undefined }),
      ...(pics && { photo: pics.photo, thumb: pics.thumb }),
    };
    setBusy(true); saving.current = true;
    try {
      const s = await edit(entry ?? { id, made: Date.now(), quick: false }, parts);
      forget(key); if (slug) remember(LAST_PARK, slug);
      onSaved(s, !entry);
    } catch (x) {
      saving.current = false; setBusy(false); setWrong({ at: "all", text: (x as Error).message });
      if (gone.current) { keepDraft(true); tell(notSaved(onReopen)); }
    }
  }

  const free = !kind && plain(text).length > 1;
  return (
    <Dialog label={entry ? `Your sighting of ${entry.name}` : "Add a sighting"} title={entry ? "Your sighting" : "Add a sighting"} className="entry" onClose={leave}>
      <form onSubmit={keep} noValidate>
        <div className="entry-body" ref={top}>
          {draft && <p className="offer">This is what you had not saved yet.{draft.photo && !pics?.photo && " Please choose the photo again."} <button type="button" className="link" onClick={startAgain}>{entry ? "Undo my changes" : "Start again"}</button></p>}
          <Combo name="kind" label="What did you see?" most={NAME_MOST} value={text} start={!entry && !text} wrong={wrong?.at === "kind" ? wrong.text : undefined} options={kindOptions} title={!plain(text) && here ? `Often seen in ${here.short}` : undefined}
            onType={(t) => { put({ text: t, kind: null }); setWrong(null); }} onPick={choose}
            after={free && <fieldset className="what"><legend className="sr">What is it?</legend>{([["mammal", "An animal"], ["bird", "A bird"], ["other", "Other"]] as [Group, string][]).map(([g, l]) => (
            <label key={g}><input type="radio" name="group" checked={group === g || (g === "mammal" && group === "reptile")} onChange={() => put({ group: g })} />{l}</label>))}</fieldset>} />
          <ParkField parks={parks} list={parkList} park={park} elsewhere={elsewhere} onPick={(slug) => put(slug === ELSEWHERE ? { elsewhere: true } : { elsewhere: false, park: slug })} />
          {elsewhere && <label className="field"><span>Name of the place <small>(you can leave this out)</small></span><input value={place} maxLength={120} onChange={(e) => put({ place: e.target.value })} /></label>}
          <div className="pair">
            <label className="field"><span>Day</span><input type="date" name="date" value={date} max={today()} aria-invalid={wrong?.at === "date"} aria-describedby={wrong?.at === "date" ? "date-wrong" : undefined} onChange={(e) => { put({ date: e.target.value }); setTaken(null); setWrong(null); }} /></label>
            <label className="field"><span>How many</span><input type="number" name="count" inputMode="numeric" min="1" max="99999" value={count} aria-invalid={wrong?.at === "count"} aria-describedby={wrong?.at === "count" ? "count-wrong" : undefined} onChange={(e) => { put({ count: e.target.value }); setWrong(null); }} /></label>
          </div>
          {(wrong?.at === "date" || wrong?.at === "count") && <p className="wrong" id={`${wrong.at}-wrong`}>{wrong.text}</p>}
          <div className="shot">
            {shot && <img src={shot} alt={`Your photo of ${text || "the animal"}`} />}
            <p className="row">
              <label className="btn quiet"><input type="file" className="sr" accept="image/*" disabled={busy} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />{photo ? "Change the photo" : "Add a photo"}</label>
              {photo && <button type="button" className="link" onClick={() => { setPics({}); setTaken(null); }}>Remove the photo</button>}
            </p>
            <p className="note">{busy ? "Working on it" : "The place stored inside the photo is removed, to keep rare animals safe."}</p>
            {wrong?.at === "photo" && <p className="wrong" role="alert">{wrong.text}</p>}
            {taken && <p className="offer">This photo was taken on {longDay(taken)}. <button type="button" className="link" onClick={() => { put({ date: taken }); setTaken(null); }}>Use that day</button></p>}
          </div>
          <div>
            <label className="field"><span>Note</span><textarea rows={3} maxLength={NOTE_MOST} value={note} onChange={(e) => put({ note: e.target.value })} /></label>
            {note.length >= NOTE_MOST && <p className="wrong" role="status">This note is full. If you pasted a long text, its end is missing.</p>}
          </div>
          {entry && onDelete && <p className="away"><button type="button" className="link" onClick={() => onDelete(entry)}>Delete this sighting</button></p>}
        </div>
        <div className="entry-foot">
          {wrong?.at === "all" && <p className="wrong" role="alert">{wrong.text}</p>}
          <button className="btn" disabled={busy}>{entry ? "Save changes" : "Save sighting"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function ParkField({ parks, list, park, elsewhere, onPick }: { parks: Place[]; list: ReturnType<typeof findable>[]; park: string | null; elsewhere: boolean; onPick: (slug: string) => void }) {
  const at = parks.find((p) => p.slug === park), shown = elsewhere ? "Somewhere else" : at ? `${at.short}, ${at.state}` : "";
  const [typed, setTyped] = useState<string | null>(null); // null while nobody is typing here
  const options = useMemo((): Option[] => {
    const bySlug = new Map(parks.map((p) => [p.slug, p])), found = typed && plain(typed) ? find(typed, list).slice(0, 6) : park && !elsewhere ? [park] : [];
    return [...found.map((s) => ({ key: s, label: bySlug.get(s)!.short, sub: bySlug.get(s)!.state, icon: bySlug.get(s)!.track })), { key: ELSEWHERE, label: "Somewhere else", sub: "Not in a park" }];
  }, [typed, parks, list, park, elsewhere]);
  return <Combo name="park" label="Where?" hint="Type the name of a park" value={typed ?? shown} options={options} onType={setTyped} onPick={(k) => { onPick(k); setTyped(null); }} onLeave={() => setTyped(null)} />;
}

interface Option { key: string; label: string; sub?: string; icon?: Parameters<typeof Track>[0]["kind"] }

/** A box to type in, with a list of answers under it. Works by touch, with the arrow keys and with a screen reader. */
function Combo({ name, label, hint, most, value, options, title, wrong, start, after, onType, onPick, onLeave }: {
  name: string; label: string; hint?: string; most?: number; value: string; options: Option[]; title?: string; wrong?: string; start?: boolean; after?: React.ReactNode; onType: (t: string) => void; onPick: (key: string) => void; onLeave?: () => void;
}) {
  const id = useId(), [open, setOpen] = useState(false), [on, setOn] = useState(-1), box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (start) input.current?.focus(); }, [start]);
  useEffect(() => { setOn(-1); }, [value]);
  const shown = open && options.length > 0, pick = (k: string) => { onPick(k); setOpen(false); setOn(-1); };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setOn((n) => (n + (e.key === "ArrowDown" ? 1 : n < 0 ? options.length : options.length - 1)) % options.length); }
    else if (e.key === "Enter" && shown) { e.preventDefault(); if (on >= 0 || value.trim()) pick(options[Math.max(0, on)].key); }
    else if (e.key === "Escape" && shown) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  return (
    <div className="combo" ref={box} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) { setOpen(false); onLeave?.(); } }}>
      <label className="field" htmlFor={id}><span>{label}</span></label>
      <input ref={input} id={id} name={name} type="text" role="combobox" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" placeholder={hint} maxLength={most} value={value}
        aria-expanded={shown} aria-controls={`${id}l`} aria-autocomplete="list" aria-activedescendant={shown && on >= 0 ? `${id}${on}` : undefined} aria-invalid={!!wrong} aria-describedby={wrong ? `${id}w` : undefined}
        onFocus={(e) => { setOpen(true); e.target.select(); }} onClick={() => setOpen(true)} onChange={(e) => { onType(e.target.value); setOpen(true); }} onKeyDown={keys} />
      {wrong && <p className="wrong" id={`${id}w`}>{wrong}</p>}
      {shown && title && <p className="combo-title">{title}</p>}
      <ul role="listbox" id={`${id}l`} aria-label={label} hidden={!shown}>
        {options.map((o, i) => (
          // The list must not take the focus from the box, or the keyboard would jump away on a phone.
          <li key={o.key || "own"} id={`${id}${i}`} role="option" aria-selected={i === on} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.key)}>
            {o.icon && <Track kind={o.icon} />}<span>{o.label}{o.sub && <small>{o.sub}</small>}</span>
          </li>
        ))}
      </ul>
      {!shown && after}
    </div>
  );
}
