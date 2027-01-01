"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Track from "@/components/Track";
import { CHANCE, MONTHS_LONG, monthList } from "@/lib/labels";
import { LAST_PARK, inOrder, isBareTick, keyOf, newId, recall, remember, remove, save, today, tryAgain, type Sighting } from "@/lib/journal";
import type { Chance } from "@/lib/types";
import type { Kind } from "@/lib/wildlife-types";
import { Face, Switch, dayMonthYear, longDay, useTold } from "./bits";
import { TABS, tabOf, trackOfEntry, useJoined, useJournal, useKinds, usePlanned, type Kinds, type Place, type Tab } from "./data";
import EntryDialog, { drop, useUnsaved } from "./EntryDialog";
import { find, findable, plain } from "./find";
import { AppleNote } from "./KeepSafe";
import Stamp from "./Stamp";

const ALL = "all";
/** Changes the address without loading a page, so choosing a park also works with no signal. */
const go = (park: string | null) => { window.history.pushState(null, "", park ? `/checklist?park=${park}` : "/checklist"); window.scrollTo(0, 0); };

export default function TickList({ parks }: { parks: Place[] }) {
  const slug = useSearchParams().get("park"), [kinds, again] = useKinds(), place = parks.find((p) => p.slug === slug);
  useEffect(() => { document.title = `${place ? `${place.short} tick list` : "Tick lists"} | Wild India`; }, [place]);
  if (!slug || (slug !== ALL && !place)) return <Parks parks={parks} missing={!!slug} />;
  if (kinds === "failed") return <main className="page ticks"><h1>{place?.short ?? "All of India"}</h1><p className="alert"><strong>The list did not load.</strong> It is kept on this device after you open it once with a connection. Check your signal, then try again.</p><p><button type="button" className="btn" onClick={again}>Try again</button></p></main>;
  return <List key={slug} place={place ?? null} parks={parks} kinds={kinds} />;
}

/* ---------- Choosing a park ---------- */

function Parks({ parks, missing }: { parks: Place[]; missing: boolean }) {
  const { list } = useJournal(), [q, setQ] = useState(""), typed = useDeferredValue(q);
  const open = useMemo(() => parks.filter((p) => !p.closed), [parks]), names = useMemo(() => open.map((p) => findable(p.slug, p.short, p.name, p.state)), [open]);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => setLast(recall(LAST_PARK)), []);
  const bySlug = useMemo(() => new Map(open.map((p) => [p.slug, p])), [open]), planned = usePlanned(bySlug);
  const recent = [...new Set([last, ...[...list].sort((a, b) => b.made - a.made).map((s) => s.park)])].map((s) => bySlug.get(s ?? "")).filter((p) => p !== undefined && !planned.includes(p)).slice(0, 5) as Place[];
  const shown = useMemo(() => find(typed, names).map((s) => bySlug.get(s)!), [typed, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (p: Place) => <li key={p.slug}><a href={`/checklist?park=${p.slug}`} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(p.slug); }}><Track kind={p.track} /><span><b>{p.short}</b><small>{p.state}</small></span></a></li>;
  return (
    <main className="page ticks">
      <h1>Tick lists</h1>
      <p className="lede">Every park has a list of the animals and birds that live there. Tick what you see, and it goes into your <Link href="/journal" prefetch={false}>journal</Link>.</p>
      {missing && <p className="alert">We have no park at that address. Choose one below.</p>}
      <div className="halves">
        <div>
          {planned.length > 0 && <section aria-labelledby="planned"><h2 id="planned">Your trip</h2><ul className="places">{planned.map(row)}</ul></section>}
          <section aria-labelledby="near"><h2 id="near">{recent.length ? "Your parks" : "Not in a park?"}</h2>
            <ul className="places">{recent.map(row)}
              <li><a href={`/checklist?park=${ALL}`} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(ALL); }}><Track kind="bird" /><span><b>All of India</b><small>Every kind on our lists, for wherever you are</small></span></a></li></ul>
          </section>
        </div>
        <section aria-labelledby="every"><h2 id="every">Choose a park</h2>
          <label className="search"><span className="sr">Search parks by name or state</span><input type="search" name="park" placeholder="Park or state" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {shown.length ? <ul className="places long">{shown.map(row)}</ul> : <p className="empty">No park with that name. Try the state instead.</p>}
        </section>
      </div>
    </main>
  );
}

/* ---------- One list ---------- */

interface Line { kind: Kind; chance?: Chance; months?: number; off?: boolean }
const MEMORY = "wild-ticks", FIRST = 60;
/** When a search finds fewer than FEW in the park's list, up to MORE kinds from the other parks are shown below. */
const FEW = 5, MORE = 8;

function List({ place, parks, kinds }: { place: Place | null; parks: Place[]; kinds: Kinds | null }) {
  const { list: stored, status } = useJournal(), list = useJoined(stored, kinds), [tell, told] = useTold(), month = new Date().getMonth();
  const [tab, setTab] = useState<Tab>("animals"), [q, setQ] = useState(""), [only, setOnly] = useState(true), typed = useDeferredValue(q);
  const [entry, setEntry] = useState<Pick<Parameters<typeof EntryDialog>[0], "entry" | "start"> | null>(null), slug = place?.slug ?? null, here = kinds && slug ? kinds.parks[slug] : undefined;

  const lines = useMemo((): Line[] => {
    if (!kinds) return [];
    if (!slug) return kinds.kinds.map((kind) => ({ kind }));
    return (here?.k ?? []).map((i) => ({ kind: kinds.kinds[i], chance: here!.c?.[i], months: here!.m?.[i], off: !!here!.m?.[i] && !(here!.m[i] & (1 << month)) }));
  }, [kinds, slug, here, month]);
  /** The day for new ticks, or null for today. It goes back to today when the list is closed. */
  const [day, setDay] = useState<string | null>(null);

  /** Everything seen in this park (or, for all of India, anywhere), newest last, by kind. And the very first time for each kind. */
  const [seen, firsts] = useMemo(() => {
    const seen = new Map<string, Sighting[]>(), firsts = new Map<string, Sighting>();
    for (const s of [...list].sort(inOrder)) { const k = keyOf(s); if (!firsts.has(k)) firsts.set(k, s); if (!slug || s.park === slug) seen.set(k, [...(seen.get(k) ?? []), s]); }
    return [seen, firsts];
  }, [list, slug]);
  const extra = useMemo(() => { const on = new Set(lines.map((l) => l.kind.id)); return [...seen].filter(([k]) => !on.has(k)).map(([, all]) => all[all.length - 1]); }, [seen, lines]);

  // Put the list back the way it was for someone who comes back to it.
  const put = useRef<number | null>(null);
  useEffect(() => { try { const m = JSON.parse(sessionStorage.getItem(MEMORY) ?? "{}"); if (m.park === (slug ?? ALL)) { setTab(m.tab); setQ(m.q); setOnly(m.only); put.current = m.y; } } catch {} }, [slug]);
  const note = useRef({}); note.current = { park: slug ?? ALL, tab, q, only };
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const keep = () => { clearTimeout(t); t = setTimeout(() => { try { sessionStorage.setItem(MEMORY, JSON.stringify({ ...note.current, y: window.scrollY })); } catch {} }, 250); };
    window.addEventListener("scroll", keep, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("scroll", keep); };
  }, [slug]);

  const counts = TABS.map((t) => { const mine = lines.filter((l) => tabOf(l.kind.group) === t.key); return { ...t, all: mine.length, seen: mine.filter((l) => seen.has(l.kind.id)).length }; });
  const tabs = counts.filter((t) => t.all), at = tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key ?? tab, seasonal = at === "birds" && lines.some((l) => l.months);
  const [rows, more] = useMemo((): [Line[], Line[]] => {
    const q = plain(typed);
    if (!q || !kinds) return [lines.filter((l) => tabOf(l.kind.group) === at && !(seasonal && only && l.off && !seen.has(l.kind.id))), []];
    // A search looks through all three parts, so nobody has to know where a crocodile belongs. And through every kind we have:
    // a house crow lives in every park, but hardly any park's list names it.
    const here = new Map(lines.map((l) => [l.kind.id, l])), hits = find(typed, kinds.words), rows = hits.map((id) => here.get(id)).filter((l) => l !== undefined);
    return [rows, slug && q.length > 1 && rows.length < FEW ? hits.filter((id) => !here.has(id)).slice(0, MORE).map((id) => ({ kind: kinds.byId.get(id)! })) : []];
  }, [lines, kinds, slug, typed, at, seasonal, only, seen]);

  // The first screens at once, the rest a moment later: a slow phone can then be used straight away.
  const [full, setFull] = useState(false);
  useEffect(() => { if (lines.length) startTransition(() => setFull(true)); }, [lines]);
  useEffect(() => { if (full && put.current !== null) { window.scrollTo(0, put.current); put.current = null; } }, [full]);

  const now = useRef({ seen, place, tell, list, day }); now.current = { seen, place, tell, list, day };
  const open = useCallback((id: string) => setEntry({ entry: now.current.list.find((s) => s.id === id) }), []);
  useUnsaved(status === "ready", tell, (entry, start) => setEntry({ entry, start }));
  const tick = useCallback(async (kind: Kind) => {
    const { seen, place, tell, list } = now.current, mine = seen.get(kind.id) ?? [], day = now.current.day ?? today(), slug = place?.slug ?? null, isToday = day === today();
    const add = async () => { await save({ id: newId(), kind: kind.id, name: kind.name, group: kind.group, park: slug, place: null, date: day, made: Date.now(), quick: true }); if (slug) remember(LAST_PARK, slug); };
    try {
      if (!mine.length) {
        const stamp = place && !list.some((s) => s.park === slug);
        await add();
        tell(stamp ? { text: `${place.short} has given you a stamp. See it in your journal.` } : null);
        return;
      }
      const bare = mine.findLast((s) => isBareTick(s) && s.date === day && s.park === slug);
      if (bare) {
        await remove(bare.id);
        const left = mine.filter((s) => s.id !== bare.id).pop();
        tell(left ? { text: `${isToday ? "Today's tick" : `Your tick for ${dayMonthYear(day)}`} is removed. You also saw it on ${dayMonthYear(left.date)}, so it stays ticked.`, action: { label: "Open that", run: () => open(left.id) } } : null);
        return;
      }
      const told = mine.findLast((s) => s.date === day), last = told ?? mine[mine.length - 1], openIt = { label: "Open it", run: () => open(last.id) };
      tell(told ? { text: "You added details to this sighting, so it was not removed. Open it to delete it.", action: openIt }
        : { text: `You saw this on ${dayMonthYear(last.date)}, so the tick stays. Seen it again ${isToday ? "today" : `on ${dayMonthYear(day)}`}? Or open it to change or delete it.`, second: openIt,
          action: { label: isToday ? "Add today" : "Add that day", run: () => void add().catch((e) => tell({ text: e.message, bad: true })) } });
    } catch (e) { tell({ text: (e as Error).message, bad: true }); }
  }, [open]);

  /** After choosing another part, start at its first row. */
  const head = useRef<HTMLDivElement>(null), gap = () => (head.current?.getBoundingClientRect().bottom ?? 56) - 56, toTop = () => { if (gap() < 0) window.scrollBy(0, gap()); };
  /** A phone's keyboard covers half the page. Put the search box right under the bar, so a few answers fit above the keyboard. */
  const lift = () => { if (matchMedia("(pointer: coarse)").matches) window.scrollBy(0, gap()); };
  const total = counts.reduce((n, t) => n + t.all, 0), got = counts.reduce((n, t) => n + t.seen, 0), stampDay = slug ? [...seen.values()].flat().sort(inOrder)[0]?.date : null;
  const shut = () => setEntry((now) => (now === entry ? null : now));
  const row = (l: Line) => {
    const mine = seen.get(l.kind.id), first = firsts.get(l.kind.id);
    const fresh = !!mine && !!slug && first!.park === slug, before = !mine && first ? (first.park ? parks.find((p) => p.slug === first.park)?.short : first.place) ?? "another place" : undefined;
    return <Row key={l.kind.id} line={l} last={mine?.[mine.length - 1]} fresh={fresh} before={before} off={status !== "ready"} onTick={tick} onOpen={open} />;
  };
  return (
    <main className={`page ticks${plain(q) ? " searching" : ""}`}>
      {/* Everything above the search box, measured to know how far to scroll. */}
      <div ref={head}>
      <header className="ticks-head">
        <div>
          <p className="crumbs"><a href="/checklist" onClick={(e) => { e.preventDefault(); go(null); }}>All tick lists</a></p>
          <h1 tabIndex={-1}>{place?.short ?? "All of India"}</h1>
          <p className="tallies" role="status">{!kinds || status === "loading" ? "Opening the list" : status === "stuck" ? "Your ticks are not shown" : !total ? "There is no list for this park yet" : <><b>{got} of {total}</b> seen{slug ? " here" : ""}{extra.length > 0 && `, and ${extra.length} more you added`}</>}</p>
          {place && <p><Link className="go" href={`/parks/${place.slug}`} prefetch={false}>Read its guide</Link></p>}
        </div>
        {place && <Stamp key={stampDay ? "on" : "off"} place={place} date={stampDay} kinds={seen.size} />}
      </header>
      {status === "blocked" && <p className="alert"><strong>Ticks cannot be kept in this window.</strong> This browser is not letting Wild India save anything. Some private windows and settings do this. You can still read the list. To keep a journal, open the site in a normal window.</p>}
      {status === "stuck" && <div className="alert"><p><strong>Your journal did not open.</strong> Nothing has been erased. You can read the list, and tick again once the journal is open.</p><button type="button" className="btn" onClick={tryAgain}>Try again</button></div>}
      {total > 0 && (status === "ready" || status === "loading") && <DayLine day={day} onPick={setDay} />}
      </div>
      {total > 0 && <>
        <div className="ticks-bar">
          <label className="search"><span className="sr">Search this list</span><input type="search" name="find" placeholder="Search this list" autoComplete="off" value={q} onFocus={lift} onChange={(e) => setQ(e.target.value)} /></label>
          {!plain(q) && <Switch label="Show" value={at} options={tabs.map((t) => ({ key: t.key, label: t.label, sub: `${t.seen} of ${t.all}` }))} onPick={(t) => { setTab(t); toTop(); note.current = { ...note.current, tab: t }; }} />}
        </div>
        {seasonal && !plain(q) && <label className="toggle only"><input type="checkbox" name="only" checked={only} onChange={(e) => setOnly(e.target.checked)} />Only birds here in {MONTHS_LONG[month]}</label>}
        <ul className="ticklist">{rows.slice(0, full || plain(typed) ? undefined : FIRST).map(row)}</ul>
        {more.length > 0 && <section aria-labelledby="more"><h2 id="more">Not on this park&apos;s list, but you can tick it</h2><ul className="ticklist">{more.map(row)}</ul></section>}
      </>}
      {plain(q) && !rows.length && !more.length && <p className="empty">Nothing like that on our lists.</p>}
      {!plain(q) && extra.length > 0 && <section aria-labelledby="extra"><h2 id="extra">Also seen{slug ? " here" : ""}</h2>
        <ul className="ticklist">{extra.map((s) => {
          const kind = kinds?.byId.get(s.kind ?? "");
          return kind ? row({ kind }) : <li key={s.id}><button type="button" data-id={s.id} className="tick on" onClick={() => open(s.id)}><span className="box"><Track kind={trackOfEntry(s, kinds)} /></span><span className="tick-name"><b>{s.name}</b><small>You added this one yourself</small></span></button></li>;
        })}</ul></section>}
      {kinds && (status === "ready" || status === "loading") && <p className="missing"><span>{plain(q) && !rows.length && !more.length ? "Saw it all the same?" : "Saw something that is not on the list?"}</span> <button type="button" className="btn quiet" onClick={() => setEntry({ start: { name: rows.length || more.length ? "" : q.trim(), park: slug } })}>{plain(q) && !rows.length && !more.length ? `Add “${q.trim()}”` : "Add it yourself"}</button></p>}
      {entry && <EntryDialog key={entry.entry?.id ?? "new"} kinds={kinds} parks={parks} entry={entry.entry} start={entry.start} tell={tell} onClose={shut} onReopen={() => setEntry(entry)}
        onSaved={(s, isNew) => { shut(); if (isNew) setQ(""); tell({ text: isNew ? `${s.name} is in your journal.` : "Changes saved.", at: s.id }); }}
        onDelete={(s) => { shut(); void drop(s, tell); }} />}
      {told}
      <AppleNote list={list} />
      <p className="count-foot">{got > 0 && <Link className="btn quiet" href="/journal" prefetch={false}>Open my journal</Link>}</p>
    </main>
  );
}

/** Which day new ticks are for, and a way to choose another one: many families fill in their list at home. */
function DayLine({ day, onPick }: { day: string | null; onPick: (day: string | null) => void }) {
  const [open, setOpen] = useState(false), [wrong, setWrong] = useState(false), now = today();
  return (
    <div className="tick-day">
      <p role="status">Ticks are for <b>{day ? longDay(day) : `today, ${longDay(now).replace(/ \d+$/, "")}`}</b>.</p>
      {!open ? <button type="button" className="link" onClick={() => setOpen(true)}>Change the day</button> : <>
        <input type="date" name="day" aria-label="Day for new ticks" autoFocus defaultValue={day ?? now} min="1900-01-01" max={now}
          // While a year is being typed the box says 0002, 0020 and so on. The sentence changes only for a day that can be right.
          onChange={(e) => { const d = e.target.value; setWrong(d > now); if (d >= "1900" && d <= now) onPick(d); }} />
        <button type="button" className="link" onClick={() => { onPick(null); setWrong(false); setOpen(false); }}>{day ? "Back to today" : "Keep today"}</button>
      </>}
      {wrong && <p className="wrong" role="alert">That day has not come yet. Choose today or an earlier day.</p>}
    </div>
  );
}

/** What the button at the end of a ticked row says: a photo or a note that was kept can be seen there. */
const kept = (s: Sighting) => (s.note ? "Your note" : s.photo ? "Your photo" : s.count ? `${s.count} seen` : "Add details");

/** One kind. The whole row is a tick box. Drawn again only when something about this row changes. */
const Row = memo(function Row({ line: { kind, chance, months }, last, fresh, before, off, onTick, onOpen }: { line: Line; /** The newest sighting here. */ last?: Sighting; fresh: boolean; before?: string; off: boolean; onTick: (k: Kind) => void; onOpen: (id: string) => void }) {
  const on = !!last, calendar = months ? monthList(Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => months & (1 << (m - 1)))) : "";
  return (
    <li>
      <label className={`tick${on ? " on" : ""}${fresh ? " fresh" : ""}`}>
        <input type="checkbox" className="sr" checked={on} disabled={off} onChange={() => onTick(kind)} />
        <span className="box"><Track kind={kind.track} /></span>
        <span className="tick-name"><b>{kind.name}</b><span className="also">{kind.sci && <em>{kind.sci}</em>}{kind.hindi && <small>Hindi: {kind.hindi}</small>}</span>
          {fresh && <small className="new">New on your life list</small>}{before && <small>Seen before in {before}</small>}{calendar && !on && <small>Here {calendar}</small>}</span>
        {chance && chance !== "recorded" && !on && <span className={`chance c-${chance}`}>{CHANCE[chance]}</span>}
      </label>
      {last && <button type="button" data-id={last.id} className="link" aria-label={`${kept(last)}: your sighting of ${kind.name}`} onClick={() => onOpen(last.id)}>{last.thumb && <Face thumb={last.thumb} track={kind.track} />}{kept(last)}</button>}
    </li>
  );
});
