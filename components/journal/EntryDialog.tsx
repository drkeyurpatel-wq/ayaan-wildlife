"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Track from "@/components/Track";
import { LAST_PARK, newId, recall, remember, save, today, type Group, type Sighting } from "@/lib/journal";
import { Dialog, longDay, useBlobUrl } from "./bits";
import { trackOfGroup, type Kinds, type Place } from "./data";
import { find, findable, kindFindable, plain } from "./find";
import { shrink, takenOn } from "./photo";

const ELSEWHERE = "*elsewhere";

interface Props {
  kinds: Kinds | null;
  parks: Place[];
  /** The sighting to change, or what is known already about a new one. */
  entry?: Sighting;
  start?: Partial<Pick<Sighting, "name" | "park" | "kind" | "group">>;
  onClose: () => void;
  onSaved: (s: Sighting, isNew: boolean) => void;
  onDelete?: (s: Sighting) => void;
}

/** Write down a sighting, or change one. */
export default function EntryDialog({ kinds, parks, entry, start, onClose, onSaved, onDelete }: Props) {
  const first = entry ?? start ?? {};
  const [text, setText] = useState(first.name ?? ""), [kind, setKind] = useState<string | null>(first.kind ?? null), [group, setGroup] = useState<Group>(first.group ?? "mammal");
  const [park, setPark] = useState<string | null>(() => (entry ? entry.park : start?.park !== undefined ? start.park : recall(LAST_PARK)));
  const [place, setPlace] = useState(entry?.place ?? ""), [else_, setElse] = useState(!!entry && !entry.park);
  const [date, setDate] = useState(entry?.date ?? today()), [count, setCount] = useState(entry?.count ? String(entry.count) : ""), [note, setNote] = useState(entry?.note ?? "");
  const [pics, setPics] = useState<{ photo?: Blob; thumb?: Blob }>({ photo: entry?.photo, thumb: entry?.thumb }), [taken, setTaken] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<{ at: "kind" | "date" | "photo" | "all"; text: string } | null>(null);
  const shot = useBlobUrl(pics.photo), top = useRef<HTMLDivElement>(null), here = parks.find((p) => p.slug === park);

  const kindList = useMemo(() => kinds?.kinds.map(kindFindable) ?? [], [kinds]);
  const parkList = useMemo(() => parks.filter((p) => !p.closed).map((p) => findable(p.slug, p.short, p.name, p.state)), [parks]);
  const local = useMemo(() => (park && kinds?.parks[park]?.k.map((i) => kinds.kinds[i].id)) || [], [park, kinds]);

  const kindOptions = useMemo((): Option[] => {
    if (!kinds) return [];
    const typed = plain(text), nearby = new Set(local);
    // Before anything is typed, offer what people usually see in this park. After that, what lives here comes before the rest.
    const ids = typed ? find(text, kindList) : local, best = ids.slice(0, 40), sorted = typed ? [...best.filter((i) => nearby.has(i)), ...best.filter((i) => !nearby.has(i))] : best;
    const rows = sorted.slice(0, 7).map((id) => { const k = kinds.byId.get(id)!; return { key: id, label: k.name, sub: k.sci, icon: k.track }; });
    const same = typed && kindList.some((f) => plain(kinds.byId.get(f.key)!.name) === typed);
    return typed.length > 1 && !same ? [...rows, { key: "", label: `Use “${text.trim()}” as you typed it` }] : rows;
  }, [text, kinds, kindList, local]);

  const choose = (key: string) => {
    setWrong(null);
    if (!key) { setKind(null); setText(text.trim()); return; }
    const k = kinds!.byId.get(key)!; setKind(k.id); setText(k.name); setGroup(k.group);
  };

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true); setWrong(null); setTaken(null);
    try {
      const day = await takenOn(file);
      setPics(await shrink(file));
      if (day && day !== date) setTaken(day);
    } catch { setWrong({ at: "photo", text: "That photo could not be opened here. Try another one, or save it as a JPEG first." }); }
    setBusy(false);
  }

  async function keep(e: React.FormEvent) {
    e.preventDefault();
    const name = text.trim();
    const stop = (at: "kind" | "date", words: string) => { setWrong({ at, text: words }); top.current?.querySelector<HTMLInputElement>(`[name=${at}]`)?.focus(); };
    if (!name) return stop("kind", "Type what you saw first.");
    if (!date) return stop("date", "Choose the day you saw it.");
    if (date > today()) return stop("date", "That day has not come yet. Choose today or an earlier day.");
    // Someone who typed a whole name without choosing it from the list still means the one on the list.
    const known = kind ? kinds?.byId.get(kind) : kinds?.kinds.find((k) => plain(k.name) === plain(name) || plain(k.name.replace(/\s*\([^)]*\)/g, "")) === plain(name));
    const n = Math.round(Number(count)), slug = else_ ? null : park, s: Sighting = {
      id: entry?.id ?? newId(), made: entry?.made ?? Date.now(), quick: entry?.quick ?? false, date,
      kind: known?.id ?? kind, name: known?.name ?? name, group: known?.group ?? group, park: slug, place: slug ? null : place.trim() || null,
      ...(n >= 1 && { count: n }), ...(note.trim() && { note: note.trim() }), ...(pics.photo && pics),
    };
    setBusy(true);
    try { await save(s); if (slug) remember(LAST_PARK, slug); onSaved(s, !entry); } catch (x) { setWrong({ at: "all", text: (x as Error).message }); setBusy(false); }
  }

  const free = !kind && plain(text).length > 1;
  return (
    <Dialog label={entry ? `Your sighting of ${entry.name}` : "Add a sighting"} className="entry" onClose={onClose}>
      <form onSubmit={keep} noValidate>
        <div className="entry-body" ref={top}>
          <h2>{entry ? "Your sighting" : "Add a sighting"}</h2>
          <Combo name="kind" label="What did you see?" value={text} start={!entry && !start?.name} wrong={wrong?.at === "kind" ? wrong.text : undefined} options={kindOptions} title={!plain(text) && here ? `Often seen in ${here.short}` : undefined}
            onType={(t) => { setText(t); setKind(null); setWrong(null); }} onPick={choose}
            after={free && <fieldset className="what"><legend className="sr">What is it?</legend>{([["mammal", "An animal"], ["bird", "A bird"], ["other", "Other"]] as [Group, string][]).map(([g, l]) => (
            <label key={g}><input type="radio" name="group" checked={group === g || (g === "mammal" && group === "reptile")} onChange={() => setGroup(g)} />{l}</label>))}</fieldset>} />
          <ParkField parks={parks} list={parkList} park={park} elsewhere={else_} onPick={(slug) => { setElse(slug === ELSEWHERE); if (slug !== ELSEWHERE) setPark(slug); }} />
          {else_ && <label className="field"><span>Name of the place <small>(you can leave this out)</small></span><input value={place} maxLength={120} onChange={(e) => setPlace(e.target.value)} /></label>}
          <div className="pair">
            <label className="field"><span>Day</span><input type="date" name="date" value={date} max={today()} aria-invalid={wrong?.at === "date"} aria-describedby={wrong?.at === "date" ? "date-wrong" : undefined} onChange={(e) => { setDate(e.target.value); setTaken(null); setWrong(null); }} /></label>
            <label className="field"><span>How many</span><input type="number" inputMode="numeric" min="1" max="99999" value={count} onChange={(e) => setCount(e.target.value)} /></label>
          </div>
          {wrong?.at === "date" && <p className="wrong" id="date-wrong">{wrong.text}</p>}
          <div className="shot">
            {shot && <img src={shot} alt={`Your photo of ${text || "the animal"}`} />}
            <p className="row">
              <label className="btn quiet"><input type="file" className="sr" accept="image/*" disabled={busy} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />{pics.photo ? "Change the photo" : "Add a photo"}</label>
              {pics.photo && <button type="button" className="link" onClick={() => { setPics({}); setTaken(null); }}>Remove the photo</button>}
            </p>
            <p className="note">{busy ? "Working on it" : "The place stored inside the photo is removed, to keep rare animals safe."}</p>
            {wrong?.at === "photo" && <p className="wrong" role="alert">{wrong.text}</p>}
            {taken && <p className="offer">This photo was taken on {longDay(taken)}. <button type="button" className="link" onClick={() => { setDate(taken); setTaken(null); }}>Use that day</button></p>}
          </div>
          <label className="field"><span>Note</span><textarea rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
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
function Combo({ name, label, hint, value, options, title, wrong, start, after, onType, onPick, onLeave }: {
  name: string; label: string; hint?: string; value: string; options: Option[]; title?: string; wrong?: string; start?: boolean; after?: React.ReactNode; onType: (t: string) => void; onPick: (key: string) => void; onLeave?: () => void;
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
      <input ref={input} id={id} name={name} type="text" role="combobox" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" placeholder={hint} value={value}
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
export const trackOfEntry = (s: Pick<Sighting, "kind" | "group">, kinds: Kinds | null) => kinds?.byId.get(s.kind ?? "")?.track ?? trackOfGroup[s.group];
