"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Track from "@/components/Track";
import { LAST_PARK, NAME_MOST, NOTE_MOST, edit, newId, readJournal, recall, remember, remove, save, today, type Group, type Sighting } from "@/lib/journal";
import { Dialog, longDay, useBlobUrl, type Told } from "./bits";
import type { Kinds, Place } from "./data";
import { find, findable, inHindi, isFamily, isNamed, plain, sound } from "./find";
import { letters } from "@/lib/spoken";
import { shrink, takenOn } from "./photo";

const ELSEWHERE = "*elsewhere";

/* ---------- What was written but not saved ---------- */

// Esc, the cross, Back or a closed tab must never cost anyone their words. Until a sighting is saved or thrown away, its
// words are kept in sessionStorage, which outlives a reload, and its photo in memory, which does not.

/** What stands in the boxes, just as it was typed. `where` is a park's name that is not chosen from the list yet, or null. */
interface Form { text: string; kind: string | null; group: Group; park: string | null; where: string | null; elsewhere: boolean; place: string; date: string; count: string; note: string }
interface Pics { photo?: Blob; thumb?: Blob }
type Start = Partial<Pick<Sighting, "name" | "park" | "kind" | "group">>;
/** For a sighting that is being changed, `form` holds only the boxes that were touched. `told` is set once the visitor has been told. */
interface Draft { entry?: Sighting; start?: Start; form: Partial<Form>; photo: boolean; told: boolean }

const DRAFTS = "wild-drafts", pictures = new Map<string, Pics>();
/** Photos that are still being made smaller, with the day they were taken. The window may be closed and opened again meanwhile. */
const coming = new Map<string, Promise<[string | null, Pics]>>();
const drafts = (): Record<string, Draft> => { try { return JSON.parse(sessionStorage.getItem(DRAFTS) ?? "{}"); } catch { return {}; } };
const store = (all: Record<string, Draft>) => { try { sessionStorage.setItem(DRAFTS, JSON.stringify(all)); } catch {} };
/** Each sighting has a draft of its own, so starting another one never costs you the first. */
const draftKey = (entry?: Sighting, start?: Start) => entry?.id ?? `new ${start?.name ?? ""}`;
function forget(key: string) { const all = drafts(); delete all[key]; store(all); pictures.delete(key); coming.delete(key); }
export function forgetDrafts() { store({}); pictures.clear(); coming.clear(); }
/** The draft for this window. An empty new one takes over the newest sighting that is waiting under a name of its own, or nobody would find that again. */
function takeDraft(key: string, entry?: Sighting, start?: Start): Draft | undefined {
  const all = drafts(), old = !entry && !start?.name && !all[key] && Object.keys(all).findLast((k) => !all[k].entry);
  if (!old) return all[key];
  const { [old]: draft, ...rest } = all; store({ ...rest, [key]: draft });
  for (const kept of [pictures, coming] as Map<string, unknown>[]) if (kept.has(old)) { kept.set(key, kept.get(old)); kept.delete(old); }
  return draft;
}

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
  tell({ text: `Your sighting of ${s.name} is deleted.`, action: { label: "Undo", run: () => void edit(now, {}).then(() => tell({ text: `Your sighting of ${s.name} is back.`, at: s.id }), bad) } });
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
  const key = draftKey(entry, start), [id] = useState(() => entry?.id ?? newId()), [draft, setDraft] = useState(() => takeDraft(key, entry, start));
  const blank = (): Form => ({
    text: entry?.name ?? start?.name ?? "", kind: entry?.kind ?? start?.kind ?? null, group: entry?.group ?? start?.group ?? "mammal",
    park: entry ? entry.park : start?.park !== undefined ? start.park : recall(LAST_PARK), where: null, elsewhere: !!entry && !entry.park, place: entry?.place ?? "",
    date: entry?.date ?? today(), count: entry?.count ? String(entry.count) : "", note: entry?.note ?? "",
  });
  /** The form before anything was typed. Only boxes that differ from it are saved. */
  const [base, setBase] = useState(blank), [form, setForm] = useState<Form>(() => ({ ...base, ...draft?.form })), put = (part: Partial<Form>) => setForm((f) => ({ ...f, ...part }));
  const { text, kind, group, park, where, elsewhere, place, date, count, note } = form;
  /** Null until the visitor chooses a photo or removes the one that was there. */
  const [pics, setPics] = useState<Pics | null>(() => pictures.get(key) ?? null), photo = pics ? pics.photo : entry?.photo;
  const [taken, setTaken] = useState<string | null>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState<{ at: "kind" | "park" | "date" | "count" | "photo" | "all"; text: string } | null>(null);
  const shot = useBlobUrl(photo), top = useRef<HTMLDivElement>(null), here = parks.find((p) => p.slug === park);

  /** The sighting as it was when the writing began, perhaps before a reload. */
  const begun = draft?.entry ?? entry;
  const changed = (k: keyof Form) => form[k] !== base[k], touched = (...boxes: (keyof Form)[]) => boxes.some(changed);
  // Choosing another park or day for a new sighting, and nothing more, is not worth a message.
  const worth = coming.has(key) || (entry ? !!pics || touched("park", "elsewhere", "date") : !!pics?.photo) || touched("text", "kind", "group", "place", "count", "note");
  /** The newest draft stands last. */
  const keepDraft = (told: boolean) => { const { [key]: _old, ...rest } = drafts(); store({ ...rest, [key]: {
    entry: begun && { ...begun, photo: undefined, thumb: undefined }, start, photo: !!pics?.photo || coming.has(key), told,
    form: entry ? Object.fromEntries((Object.keys(form) as (keyof Form)[]).filter(changed).map((k) => [k, form[k]])) : form,
  } }); };
  useEffect(() => {
    if (!worth) return forget(key);
    keepDraft(false); if (pics) pictures.set(key, pics);
  }, [form, pics, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const startAgain = () => { forget(key); setBusy(false); const b = blank(); setBase(b); setForm(b); setPics(null); setTaken(null); setWrong(null); setDraft(undefined); };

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
    const typed = text.trim(), nearby = new Set(local);
    // Before anything is typed, offer what people usually see in this park. After that, what lives here comes before the rest.
    const ids = typed ? find(text, kinds.words) : local, best = ids.slice(0, 40), sorted = typed ? [...best.filter((i) => nearby.has(i)), ...best.filter((i) => !nearby.has(i))] : best;
    const rows = sorted.slice(0, 7).map((id) => { const k = kinds.byId.get(id)!; return { key: id, label: k.name, sub: [k.sci, k.hindi && `Hindi: ${k.hindi}`].filter(Boolean).join(", "), icon: k.track }; });
    return typed.length > 1 && !kinds.byName.has(plain(typed)) ? [...rows, { key: "", label: `Use “${typed}” as you typed it` }] : rows;
  }, [text, kinds, local]);
  /** May Enter choose the first kind by itself? When it may not, the words stay as they were typed. */
  const sure = useMemo(() => {
    const first = kinds?.words.find((w) => w.key === kindOptions[0]?.key);
    if (!first) return true;
    // A name in Hindi or Gujarati letters that only one animal has, or only one of those that live here.
    const called = inHindi(text) ? kinds!.words.filter((w) => w.said?.includes(letters(text))).map((w) => w.key) : [], here = called.filter((id) => local.includes(id));
    if (called.includes(first.key) && (called.length === 1 || here.length === 1)) return true;
    // "Saanp" fits many snakes. But where only one kind of bear lives, "bhalu" is that one.
    if (isFamily(text)) return sound(first.hindi ?? "") === sound(plain(text)) && kindOptions.filter((o) => local.includes(o.key)).length === 1;
    return !inHindi(text) || isNamed(text, first); // a Hindi word that only comes near may mean something else
  }, [text, kinds, local, kindOptions]);

  const choose = (key: string) => {
    setWrong(null);
    if (!key) return put({ kind: null, text: text.trim() });
    const k = kinds!.byId.get(key)!; put({ kind: k.id, text: k.name, group: k.group });
  };

  function addPhoto(file: File | undefined) {
    if (!file) return;
    coming.set(key, Promise.all([takenOn(file), shrink(file)])); keepDraft(false);
    void photoCame();
  }
  /** Waits for the photo. When the window is closed first, the next one that opens this draft takes over. */
  async function photoCame() {
    const job = coming.get(key);
    if (!job) return;
    setBusy(true); setWrong(null); setTaken(null);
    const made = await job.catch(() => null);
    if (gone.current || coming.get(key) !== job) return; // closed, or thrown away
    coming.delete(key); setBusy(false);
    if (!made) return setWrong({ at: "photo", text: "That photo could not be opened here. Try another one, or save it as a JPEG first." });
    setPics(made[1]);
    if (made[0] && made[0] !== date) setTaken(made[0]);
  }
  useEffect(() => { gone.current = false; void photoCame(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** The park whose whole name was typed without choosing it from the list. */
  const parkNamed = (typed: string) => {
    const short = (name: string) => sound(plain(name).replace(/ (national park|tiger reserve|wildlife sanctuary|sanctuary)$/, ""));
    const same = parks.filter((p) => !p.closed && [p.short, p.name, `${p.short} ${p.state}`].some((n) => short(n) === short(typed)));
    return same.length === 1 ? same[0].slug : undefined;
  };
  const noPark = { at: "park" as const, text: "Choose the park from the list, or choose “Somewhere else”." };
  const leaveWhere = () => {
    if (where === null) return;
    const slug = parkNamed(where);
    if (slug) put({ park: slug, elsewhere: false, where: null }); else if (where.trim()) setWrong(noPark); else if (!park && !elsewhere) put({ where: null });
  };

  async function keep(e: React.FormEvent) {
    e.preventDefault();
    const name = text.trim();
    const stop = (at: "kind" | "park" | "date" | "count", words: string) => { setWrong({ at, text: words }); box(at)?.focus(); }, box = (at: string) => top.current?.querySelector<HTMLInputElement>(`[name=${at}]`);
    if (!name) return stop("kind", "Type what you saw first.");
    const named = where === null ? undefined : parkNamed(where);
    if (where !== null && !named && (where.trim() || park || elsewhere)) return stop("park", noPark.text);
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
    const slug = named ?? (elsewhere ? null : park), has = (...boxes: (keyof Form)[]) => !entry || touched(...boxes);
    const parts: Partial<Sighting> = {
      ...(has("text", "kind", "group") && { kind: known?.id ?? kind, name: known?.name ?? name, group: known?.group ?? group }),
      ...(has("park", "elsewhere", "place", "where") && { park: slug, place: slug ? null : place.trim() || null }),
      ...(has("date") && { date }), ...(has("count") && { count: n || undefined }), ...(has("note") && { note: note.trim() || undefined }),
      ...(pics && { photo: pics.photo, thumb: pics.thumb }),
    };
    setBusy(true); saving.current = true;
    try {
      const s = await edit(entry ? { ...entry, note: begun!.note } : { id, made: Date.now(), quick: false }, parts);
      forget(key); if (slug) remember(LAST_PARK, slug);
      onSaved(s, !entry);
    } catch (x) {
      saving.current = false; setBusy(false); setWrong({ at: "all", text: (x as Error).message });
      if (gone.current) { keepDraft(true); tell(notSaved(onReopen)); }
    }
  }

  const free = !kind && text.trim().length > 1;
  return (
    <Dialog label={entry ? `Your sighting of ${entry.name}` : "Add a sighting"} title={entry ? "Your sighting" : "Add a sighting"} className="entry" onClose={leave}>
      <form onSubmit={keep} noValidate>
        <div className="entry-body" ref={top}>
          {draft && <p className="offer">This is what you had not saved yet.{draft.photo && !pics?.photo && !busy && " Please choose the photo again."} <button type="button" className="link" onClick={startAgain}>{entry ? "Undo my changes" : "Start again"}</button></p>}
          <Combo name="kind" label="What did you see?" most={NAME_MOST} value={text} start={!entry && !text} wrong={wrong?.at === "kind" ? wrong.text : undefined} options={kindOptions} sure={sure} title={!text.trim() && here ? `Often seen in ${here.short}` : undefined}
            onType={(t) => { put({ text: t, kind: null }); setWrong(null); }} onPick={choose}
            after={free && <fieldset className="what"><legend className="sr">What is it?</legend>{([["mammal", "An animal"], ["bird", "A bird"], ["other", "Other"]] as [Group, string][]).map(([g, l]) => (
            <label key={g}><input type="radio" name="group" checked={group === g || (g === "mammal" && group === "reptile")} onChange={() => put({ group: g })} />{l}</label>))}</fieldset>} />
          <ParkField parks={parks} list={parkList} park={park} elsewhere={elsewhere} typed={where} wrong={wrong?.at === "park" ? wrong.text : undefined}
            onType={(t) => { put({ where: t }); setWrong(null); }} onLeave={leaveWhere} onPick={(slug) => { setWrong(null); put(slug === ELSEWHERE ? { elsewhere: true, where: null } : { elsewhere: false, park: slug, where: null }); }} />
          {elsewhere && <label className="field"><span>Name of the place <small>(you can leave this out)</small></span><input value={place} maxLength={120} onChange={(e) => put({ place: e.target.value })} /></label>}
          <div className="pair">
            <label className="field"><span>Day</span><input type="date" name="date" value={date} max={today()} aria-invalid={wrong?.at === "date"} aria-describedby={wrong?.at === "date" ? "date-wrong" : undefined} onChange={(e) => { put({ date: e.target.value }); setTaken(null); setWrong(null); }} /></label>
            <label className="field"><span>How many</span><input type="number" name="count" inputMode="numeric" min="1" max="99999" value={count} aria-invalid={wrong?.at === "count"} aria-describedby={wrong?.at === "count" ? "count-wrong" : undefined} onChange={(e) => { put({ count: e.target.value }); setWrong(null); }} /></label>
          </div>
          {(wrong?.at === "date" || wrong?.at === "count") && <p className="wrong" id={`${wrong.at}-wrong`}>{wrong.text}</p>}
          <div className="shot">
            {shot && <img src={shot} alt={`Your photo of ${text || "the animal"}`} />}
            <p className="row">
              <label className="btn quiet"><input type="file" className="sr" accept="image/*" disabled={busy} onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = ""; }} />{photo ? "Change the photo" : "Add a photo"}</label>
              {photo && <button type="button" className="link" onClick={() => { setPics({}); setTaken(null); }}>Remove the photo</button>}
            </p>
            <p className="note">{busy ? "Working on it." : "The place stored inside the photo is removed, to keep rare animals safe."}</p>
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

function ParkField({ parks, list, park, elsewhere, typed, wrong, onType, onPick, onLeave }: { parks: Place[]; list: ReturnType<typeof findable>[]; park: string | null; elsewhere: boolean; /** Null while nobody is typing here. */ typed: string | null; wrong?: string; onType: (t: string) => void; onPick: (slug: string) => void; onLeave: () => void }) {
  const at = parks.find((p) => p.slug === park), shown = elsewhere ? "Somewhere else" : at ? `${at.short}, ${at.state}` : "";
  const options = useMemo((): Option[] => {
    const bySlug = new Map(parks.map((p) => [p.slug, p])), found = typed?.trim() ? find(typed, list).slice(0, 6) : park && !elsewhere ? [park] : [];
    return [...found.map((s) => ({ key: s, label: bySlug.get(s)!.short, sub: bySlug.get(s)!.state, icon: bySlug.get(s)!.track })), { key: ELSEWHERE, label: "Somewhere else", sub: "Not in a park" }];
  }, [typed, parks, list, park, elsewhere]);
  return <Combo name="park" label="Where?" hint="Type the name of a park" value={typed ?? shown} options={options} sure={options.length > 1} wrong={wrong} onType={onType} onPick={onPick} onLeave={onLeave} />;
}

interface Option { key: string; label: string; sub?: string; icon?: Parameters<typeof Track>[0]["kind"] }

/** A box to type in, with a list of answers under it. Works by touch, with the arrow keys and with a screen reader. */
function Combo({ name, label, hint, most, value, options, sure, title, wrong, start, after, onType, onPick, onLeave }: {
  name: string; label: string; hint?: string; most?: number; value: string; options: Option[]; /** Enter may take the first answer by itself. */ sure: boolean; title?: string; wrong?: string; start?: boolean; after?: React.ReactNode; onType: (t: string) => void; onPick: (key: string) => void; onLeave?: () => void;
}) {
  const id = useId(), [open, setOpen] = useState(false), [on, setOn] = useState(-1), box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (start) input.current?.focus(); }, [start]);
  useEffect(() => { setOn(-1); }, [value]);
  const shown = open && options.length > 0, pick = (k: string) => { onPick(k); setOpen(false); setOn(-1); };
  // The list closes when the box loses the focus, and everything below it moves up. A button that was being pressed would slip away from
  // under the mouse, and the click would be lost. So while the list is open, pressing a button does not take the focus.
  useEffect(() => {
    if (!shown) return;
    const hold = (e: MouseEvent) => { if ((e.target as Element).closest("button, .btn")) e.preventDefault(); };
    document.addEventListener("mousedown", hold);
    return () => document.removeEventListener("mousedown", hold);
  }, [shown]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setOn((n) => (n + (e.key === "ArrowDown" ? 1 : n < 0 ? options.length : options.length - 1)) % options.length); }
    else if (e.key === "Enter" && shown) { e.preventDefault(); if (on >= 0 || (value.trim() && sure)) pick(options[Math.max(0, on)].key); else if (value.trim()) setOpen(false); }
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
