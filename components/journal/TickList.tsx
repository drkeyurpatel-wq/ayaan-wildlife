"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Track from "@/components/Track";
import { CHANCE, MONTHS_LONG, monthList } from "@/lib/labels";
import { LAST_PARK, inOrder, isBareTick, keyOf, newId, recall, remember, remove, save, today, type Sighting } from "@/lib/journal";
import type { Chance } from "@/lib/types";
import type { Kind } from "@/lib/wildlife-types";
import { Switch, dayMonthYear, many, useTold } from "./bits";
import { TABS, tabOf, useJournal, useKinds, type Kinds, type Place, type Tab } from "./data";
import EntryDialog from "./EntryDialog";
import { find, findable, kindFindable, plain } from "./find";
import Stamp from "./Stamp";

const ALL = "all";
/** Changes the address without loading a page, so choosing a park also works with no signal. */
const go = (park: string | null) => { window.history.pushState(null, "", park ? `/checklist?park=${park}` : "/checklist"); window.scrollTo(0, 0); };

export default function TickList({ parks }: { parks: Place[] }) {
  const slug = useSearchParams().get("park"), [kinds, again] = useKinds(), place = parks.find((p) => p.slug === slug);
  useEffect(() => { document.title = `${place ? `${place.short} tick list` : "Tick lists"} | Wild India`; }, [place]);
  if (!slug || (slug !== ALL && !place)) return <Parks parks={parks} missing={!!slug} />;
  if (kinds === "failed") return <main className="page ticks"><h1>{place?.short ?? "All of India"}</h1><p className="alert"><strong>The list did not load.</strong> It is kept on your phone after you open it once with a connection. Check your signal, then try again.</p><p><button type="button" className="btn" onClick={again}>Try again</button></p></main>;
  return <List key={slug} place={place ?? null} parks={parks} kinds={kinds} />;
}

/* ---------- Choosing a park ---------- */

function Parks({ parks, missing }: { parks: Place[]; missing: boolean }) {
  const { list } = useJournal(), [q, setQ] = useState(""), typed = useDeferredValue(q);
  const open = useMemo(() => parks.filter((p) => !p.closed), [parks]), names = useMemo(() => open.map((p) => findable(p.slug, p.short, p.name, p.state)), [open]);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => setLast(recall(LAST_PARK)), []);
  const bySlug = new Map(open.map((p) => [p.slug, p]));
  const recent = [...new Set([last, ...[...list].sort((a, b) => b.made - a.made).map((s) => s.park)])].map((s) => bySlug.get(s ?? "")).filter((p) => p !== undefined).slice(0, 5);
  const shown = useMemo(() => find(typed, names).map((s) => bySlug.get(s)!), [typed, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (p: Place) => <li key={p.slug}><a href={`/checklist?park=${p.slug}`} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(p.slug); }}><Track kind={p.track} /><span><b>{p.short}</b><small>{p.state}</small></span></a></li>;
  return (
    <main className="page ticks">
      <h1>Tick lists</h1>
      <p className="lede">Every park has a list of the animals and birds that live there. Tick what you see, and it goes into your <Link href="/journal" prefetch={false}>journal</Link>.</p>
      {missing && <p className="alert">We have no park at that address. Choose one below.</p>}
      <div className="halves">
        <section aria-labelledby="near"><h2 id="near">{recent.length ? "Your parks" : "Not in a park?"}</h2>
          <ul className="places">{recent.map(row)}
            <li><a href={`/checklist?park=${ALL}`} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(ALL); }}><Track kind="bird" /><span><b>All of India</b><small>Every kind on our lists, for wherever you are</small></span></a></li></ul>
        </section>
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

function List({ place, parks, kinds }: { place: Place | null; parks: Place[]; kinds: Kinds | null }) {
  const journal = useJournal(), { list, status } = journal, [tell, told] = useTold(), month = new Date().getMonth();
  const [tab, setTab] = useState<Tab>("animals"), [q, setQ] = useState(""), [only, setOnly] = useState(true), typed = useDeferredValue(q);
  const [entry, setEntry] = useState<{ id: string } | { name: string } | null>(null), slug = place?.slug ?? null, here = kinds && slug ? kinds.parks[slug] : undefined;

  const lines = useMemo((): Line[] => {
    if (!kinds) return [];
    if (!slug) return kinds.kinds.map((kind) => ({ kind }));
    return (here?.k ?? []).map((i) => ({ kind: kinds.kinds[i], chance: here!.c?.[i], months: here!.m?.[i], off: !!here!.m?.[i] && !(here!.m[i] & (1 << month)) }));
  }, [kinds, slug, here, month]);
  const words = useMemo(() => lines.map((l) => kindFindable(l.kind)), [lines]);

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
  const rows = useMemo(() => {
    const q = plain(typed), hits = q ? new Set(find(typed, words)) : null;
    // A search looks through all three parts, so nobody has to know where a crocodile belongs.
    return lines.filter((l) => (hits ? hits.has(l.kind.id) : tabOf(l.kind.group) === at && !(seasonal && only && l.off && !seen.has(l.kind.id))));
  }, [lines, words, typed, at, seasonal, only, seen]);

  // The first screens at once, the rest a moment later: a slow phone can then be used straight away.
  const [full, setFull] = useState(false);
  useEffect(() => { if (lines.length) startTransition(() => setFull(true)); }, [lines]);
  useEffect(() => { if (full && put.current !== null) { window.scrollTo(0, put.current); put.current = null; } }, [full]);

  const now = useRef({ seen, place, tell, journal }); now.current = { seen, place, tell, journal };
  const open = useCallback((id: string) => setEntry({ id }), []);
  const tick = useCallback(async (kind: Kind) => {
    const { seen, place, tell, journal } = now.current, mine = seen.get(kind.id) ?? [], day = today(), slug = place?.slug ?? null;
    const add = async () => { await save({ id: newId(), kind: kind.id, name: kind.name, group: kind.group, park: slug, place: null, date: day, made: Date.now(), quick: true }); if (slug) remember(LAST_PARK, slug); };
    try {
      if (!mine.length) {
        const stamp = place && !journal.list.some((s) => s.park === slug);
        await add();
        tell(stamp ? { text: `${place.short} has given you a stamp. See it in your journal.` } : null);
        return;
      }
      const bare = mine.findLast((s) => isBareTick(s) && s.date === day && s.park === slug);
      if (bare) {
        await remove(bare.id);
        const left = mine.filter((s) => s.id !== bare.id).pop();
        tell(left ? { text: `Today's tick is removed. You also saw it on ${dayMonthYear(left.date)}, so it stays ticked.`, action: { label: "Open that", run: () => open(left.id) } } : null);
        return;
      }
      const last = mine[mine.length - 1];
      tell(last.date === day ? { text: `You added details to this sighting, so it was not removed. Open it to delete it.`, action: { label: "Open it", run: () => open(last.id) } }
        : { text: `You saw this on ${dayMonthYear(last.date)}, so the tick stays. Seen it again today?`, action: { label: "Add today", run: () => void add().catch((e) => tell({ text: e.message, bad: true })) } });
    } catch (e) { tell({ text: (e as Error).message, bad: true }); }
  }, [open]);

  /** After choosing another part, start at its first row. */
  const head = useRef<HTMLElement>(null), toTop = () => { const over = (head.current?.getBoundingClientRect().bottom ?? 99) - 56; if (over < 0) window.scrollBy(0, over); };
  const total = counts.reduce((n, t) => n + t.all, 0), got = counts.reduce((n, t) => n + t.seen, 0), stampDay = slug ? [...seen.values()].flat().sort(inOrder)[0]?.date : null;
  const editing = entry && "id" in entry ? list.find((s) => s.id === entry.id) : undefined;
  return (
    <main className="page ticks">
      <header className="ticks-head" ref={head}>
        <div>
          <p className="crumbs"><a href="/checklist" onClick={(e) => { e.preventDefault(); go(null); }}>All tick lists</a></p>
          <h1>{place?.short ?? "All of India"}</h1>
          <p className="tallies" role="status">{!kinds || status === "loading" ? "Opening the list" : !total ? "There is no list for this park yet" : <><b>{got} of {total}</b> seen{slug ? " here" : ""}{extra.length > 0 && `, and ${extra.length} more you added`}</>}</p>
          {place && <p><Link className="go" href={`/parks/${place.slug}`} prefetch={false}>Read its guide</Link></p>}
        </div>
        {place && <Stamp key={stampDay ? "on" : "off"} place={place} date={stampDay} kinds={seen.size} />}
      </header>
      {status === "blocked" && <p className="alert"><strong>Ticks cannot be kept in this window.</strong> This browser is not letting Wild India save anything. Private windows often do this. You can still read the list. To keep a journal, open the site in a normal window.</p>}
      {total > 0 && <>
        <div className="ticks-bar">
          <label className="search"><span className="sr">Search this list</span><input type="search" name="find" placeholder="Search this list" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {!plain(q) && <Switch label="Show" value={at} options={tabs.map((t) => ({ key: t.key, label: t.label, sub: `${t.seen} of ${t.all}` }))} onPick={(t) => { setTab(t); toTop(); note.current = { ...note.current, tab: t }; }} />}
        </div>
        {seasonal && !plain(q) && <label className="toggle only"><input type="checkbox" name="only" checked={only} onChange={(e) => setOnly(e.target.checked)} />Only birds here in {MONTHS_LONG[month]}</label>}
        <ul className="ticklist">
          {rows.slice(0, full || plain(typed) ? undefined : FIRST).map((l) => {
            const mine = seen.get(l.kind.id), first = firsts.get(l.kind.id), last = mine?.[mine.length - 1];
            const fresh = !!mine && !!slug && first!.park === slug, before = !mine && first ? (first.park ? parks.find((p) => p.slug === first.park)?.short : first.place) ?? "another place" : undefined;
            return <Row key={l.kind.id} line={l} on={!!mine} fresh={fresh} before={before} last={last?.id} off={status !== "ready"} onTick={tick} onOpen={open} />;
          })}
        </ul>
      </>}
      {plain(q) && !rows.length && <p className="empty">Nothing like that on this list.</p>}
      {!plain(q) && extra.length > 0 && <section aria-labelledby="extra"><h2 id="extra">Also seen{slug ? " here" : ""}</h2>
        <ul className="ticklist">{extra.map((s) => <li key={s.id}><button type="button" className="tick on" onClick={() => open(s.id)}><span className="box"><Track kind={kinds?.byId.get(s.kind ?? "")?.track ?? "paw"} /></span><span className="tick-name"><b>{s.name}</b><small>You added this one yourself</small></span></button></li>)}</ul></section>}
      {kinds && status !== "blocked" && <p className="missing"><span>{plain(q) ? "Saw it all the same?" : "Saw something that is not on the list?"}</span> <button type="button" className="btn quiet" onClick={() => setEntry({ name: rows.length ? "" : q.trim() })}>{plain(q) && !rows.length ? `Add “${q.trim()}”` : "Add it yourself"}</button></p>}
      {(editing || (entry && "name" in entry)) && <EntryDialog kinds={kinds} parks={parks} entry={editing} start={{ name: entry && "name" in entry ? entry.name : "", park: slug }} onClose={() => setEntry(null)}
        onSaved={(s, isNew) => { setEntry(null); if (isNew) setQ(""); tell({ text: isNew ? `${s.name} is in your journal.` : "Changes saved." }); }}
        onDelete={async (s) => { setEntry(null); try { await remove(s.id); tell({ text: `Your sighting of ${s.name} is deleted.`, action: { label: "Undo", run: () => void save(s).catch((e) => tell({ text: e.message, bad: true })) } }); } catch (e) { tell({ text: (e as Error).message, bad: true }); } }} />}
      {told}
      <p className="count-foot">{got > 0 && <Link className="btn quiet" href="/journal" prefetch={false}>Open my journal</Link>}</p>
    </main>
  );
}

/** One kind. The whole row is a tick box. Drawn again only when something about this row changes. */
const Row = memo(function Row({ line: { kind, chance, months }, on, fresh, before, last, off, onTick, onOpen }: { line: Line; on: boolean; fresh: boolean; before?: string; last?: string; off: boolean; onTick: (k: Kind) => void; onOpen: (id: string) => void }) {
  const calendar = months ? monthList(Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => months & (1 << (m - 1)))) : "";
  return (
    <li>
      <label className={`tick${on ? " on" : ""}${fresh ? " fresh" : ""}`}>
        <input type="checkbox" className="sr" checked={on} disabled={off} onChange={() => onTick(kind)} />
        <span className="box"><Track kind={kind.track} /></span>
        <span className="tick-name"><b>{kind.name}</b>{kind.sci && <em>{kind.sci}</em>}
          {fresh && <small className="new">New on your life list</small>}{before && <small>Seen before in {before}</small>}{calendar && !on && <small>Here {calendar}</small>}</span>
        {chance && chance !== "recorded" && !on && <span className={`chance c-${chance}`}>{CHANCE[chance]}</span>}
      </label>
      {on && last && <button type="button" className="link" aria-label={`Add details to your sighting of ${kind.name}`} onClick={() => onOpen(last)}>Add details</button>}
    </li>
  );
});
