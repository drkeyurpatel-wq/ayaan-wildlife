"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import Track from "@/components/Track";
import { inOrder, keyOf, lifeList, tryAgain, visitsTo, type Seen, type Sighting, type Visit } from "@/lib/journal";
import { Dialog, Face, Switch, dayMonthYear, longDay, many, span, useTold, weekday } from "./bits";
import { TABS, tabOf, trackOfEntry, useJoined, useJournal, useKinds, usePlanned, type Kinds, type Place, type Tab } from "./data";
import EntryDialog, { drop, useUnsaved } from "./EntryDialog";
import { HomeScreenHint, KeepSafe, PRIVATE_WINDOW } from "./KeepSafe";
import ShareDialog, { type Trip } from "./ShareDialog";
import Stamp from "./Stamp";

/** The window over the page. They stack: closing "edit" shows the park or kind it was opened from. */
type Over = { what: "add"; start?: Parameters<typeof EntryDialog>[0]["start"] } | { what: "edit"; entry: Sighting } | { what: "park"; slug: string } | { what: "kind"; key: string } | { what: "share"; trip: Trip };

/** With more sightings than this the page is long, so it gets links to its parts. */
const LONG = 10;
const ANY_PARK = { slug: "your-next-park", short: "Your next park", state: "", track: "paw" as const };

export default function JournalPage({ parks }: { parks: Place[] }) {
  const { status, list: stored } = useJournal(), [got] = useKinds(), kinds = got === "failed" ? null : got, list = useJoined(stored, kinds);
  const [over, setOver] = useState<Over[]>([]), [tell, told] = useTold();
  const places = useMemo(() => new Map(parks.map((p) => [p.slug, p])), [parks]);
  const life = useMemo(() => lifeList(list), [list]);
  /** One stamp for each park, in the order the parks were first visited, like the pages of a passport. */
  const stamps = useMemo(() => {
    const out = new Map<string, { place: Place; date: string; kinds: Set<string> }>();
    for (const s of [...list].sort(inOrder)) if (s.park && places.has(s.park)) { const had = out.get(s.park) ?? { place: places.get(s.park)!, date: s.date, kinds: new Set<string>() }; had.kinds.add(keyOf(s)); out.set(s.park, had); }
    return [...out.values()];
  }, [list, places]);
  const next = usePlanned(places).find((p) => !stamps.some((x) => x.place.slug === p.slug));

  const shut = (o: Over) => setOver((all) => all.filter((x) => x !== o));
  useUnsaved(status === "ready", tell, (entry, start) => setOver([entry ? { what: "edit", entry } : { what: "add", start }]));
  const where = (s: Sighting) => (s.park ? places.get(s.park)?.short ?? s.park : s.place);
  const now = over[over.length - 1], below = now?.what === "edit" ? over[over.length - 2] : undefined, listed = now?.what === "edit" ? below : now;
  // The window keeps the sighting as it was when it opened, so it stays open when another tab erases the journal.
  const writing = now?.what === "edit" || now?.what === "add" ? now : undefined, editing = now?.what === "edit" ? now.entry : undefined;
  const park = listed?.what === "park" ? stamps.find((x) => x.place.slug === listed.slug) : undefined, kind = listed?.what === "kind" ? life.find((k) => k.key === listed.key) : undefined;
  /** From the page a window starts afresh; from a park or a kind it opens on top. */
  const open = (o: Over) => setOver(park || kind ? [...over, o] : [o]);
  const row = (s: Sighting, as: "kind" | "place") => (
    <button type="button" data-id={s.id} className={s.photo ? "sighting pictured" : "sighting"} onClick={() => open({ what: "edit", entry: s })}>
      <Face thumb={s.thumb} track={trackOfEntry(s, kinds)} />
      <span><b>{as === "kind" ? s.name : dayMonthYear(s.date)}</b>{as === "place" && <small>{where(s) ?? "Place not written down"}</small>}{!!s.count && <small>{s.count} seen</small>}{s.note && <span className="said">{s.note}</span>}</span>
    </button>
  );
  const first = status !== "loading" && !list.length;

  if (status === "stuck") return <main className="page journal"><h1>Your journal did not open</h1><p className="lede">Nothing has been erased. This can happen when a device is very busy.</p><p className="row main"><button type="button" className="btn" onClick={tryAgain}>Try again</button></p><p className="note">If it does not help, close Wild India and open it again.</p></main>;
  return (
    <main className="page journal">
      {first ? <First blocked={status === "blocked"} gir={places.get("gir")} onAdd={() => open({ what: "add" })} /> : <>
        <h1 tabIndex={-1}>{status === "loading" ? "Your journal" : <>You have seen {many(life.length, "kind")} of wildlife{stamps.length > 0 && ` in ${many(stamps.length, "park")}`}</>}</h1>
        <p className="row main"><button type="button" className="btn" onClick={() => open({ what: "add" })} disabled={status === "loading"}>Add a sighting</button><Link className="btn quiet" href="/checklist" prefetch={false}>Open a tick list</Link></p>
        <p className="note">Only you can see this journal, unless you share something from it.</p>
        {list.length > LONG && <nav className="jumps" aria-label="On this page">{stamps.length > 0 && <a href="#stamps">Park stamps</a>}<a href="#life">Life list</a><a href="#diary">Diary</a><a href="#keep">Keep it safe</a></nav>}
      </>}
      {list.length > 0 && <>
        <HomeScreenHint list={list} tell={tell} />
        {stamps.length > 0 && <section aria-labelledby="stamps"><h2 id="stamps">Park stamps</h2><p>Open a stamp to see what you saw there.</p>
          <ul className="stamps">{stamps.map((x) => <li key={x.place.slug}><button type="button" onClick={() => open({ what: "park", slug: x.place.slug })} aria-label={`${x.place.short}, ${x.place.state}. First visit ${longDay(x.date)}. ${many(x.kinds.size, "kind")} seen.`}><Stamp place={x.place} date={x.date} kinds={x.kinds.size} /></button></li>)}
            {/* One empty stamp at the end, because there is always a next park. */}
            <li className="next"><Link href={next ? `/checklist?park=${next.slug}` : "/"} prefetch={false}><Stamp place={next ?? ANY_PARK} /><span>{next ? <><b>{next.short}</b> is next on your trip</> : "Choose one on the map"}</span></Link></li></ul>
        </section>}
        <div className="halves">
          <LifeList life={life} kinds={kinds} where={where} onOpen={(k) => open(k.all.length > 1 ? { what: "kind", key: k.key } : { what: "edit", entry: k.all[0] })} onShare={() => open({ what: "share", trip: { all: list, parks: places } })} />
          <Diary list={list} places={places} row={(s) => row(s, "kind")} onShare={(place, visit) => open({ what: "share", trip: { place, visit } })} />
        </div>
      </>}
      {status === "ready" && <KeepSafe list={stored} tell={tell} />}

      {park && <Dialog key="park" label={park.place.short} title={park.place.short} className="visit" onClose={() => setOver([])}>
        <div className="visit-head"><Stamp place={park.place} date={park.date} kinds={park.kinds.size} /><div><p>{park.place.state}</p>
          <p><Link className="go" href={`/checklist?park=${park.place.slug}`} prefetch={false}>Open its tick list</Link> <Link className="go" href={`/parks/${park.place.slug}`} prefetch={false}>Read its guide</Link></p></div></div>
        {visitsTo(list, park.place.slug).map((v) => <section key={v.from}>
          <div className="heads"><h3>{span(v.from, v.to)}</h3><button type="button" className="link" onClick={() => open({ what: "share", trip: { place: park.place, visit: v } })}>Share this trip</button></div>
          <ul className="sightings">{v.list.map((s) => <li key={s.id}>{row(s, "kind")}</li>)}</ul>
        </section>)}
        {told}
      </Dialog>}
      {kind && <Dialog key="kind" label={kind.name} title={kind.name} className="visit" onClose={() => setOver([])}>
        {kinds?.byId.get(kind.kind ?? "")?.sci && <p><em>{kinds!.byId.get(kind.kind!)!.sci}</em>{kinds!.byId.get(kind.kind!)!.hindi && <small> Hindi: {kinds!.byId.get(kind.kind!)!.hindi}</small>}</p>}
        <ul className="sightings">{[...kind.all].reverse().map((s) => <li key={s.id}>{row(s, "place")}</li>)}</ul>
        {told}
      </Dialog>}
      {now?.what === "share" && <ShareDialog trip={now.trip} kinds={kinds} onClose={() => shut(now)} />}
      {writing && <EntryDialog key={editing?.id ?? "new"} kinds={kinds} parks={parks} entry={editing} start={writing.what === "add" ? writing.start : undefined} tell={tell} onClose={() => shut(writing)} onReopen={() => open(writing)}
        onDelete={(s) => { shut(writing); void drop(s, tell); }} onSaved={(s, isNew) => { shut(writing); tell({ text: isNew ? `${s.name} is in your journal.` : "Changes saved.", at: s.id }); }} />}
      {!park && !kind && told}
    </main>
  );
}

/** Shown until there is something in the journal: what it is for, and what a page looks like. */
function First({ blocked, gir, onAdd }: { blocked: boolean; gir?: Place; onAdd: () => void }) {
  return (
    <div className="first">
      <div>
        <h1 tabIndex={-1}>Write down what you see</h1>
        <p className="lede">Tick the animals and birds you meet, and add a photo or a note if you like. Every park you visit gives you a stamp.</p>
        {blocked && <p className="alert"><strong>Nothing can be kept in this window.</strong> This browser is not letting Wild India save anything. Some private windows and settings do this. You can still read the tick lists. To keep a journal, open the site in a normal window.</p>}
        <p className="row main">{!blocked && <button type="button" className="btn" onClick={onAdd}>Add your first sighting</button>}<Link className="btn quiet" href="/checklist" prefetch={false}>Open a tick list</Link></p>
        <p className="note">It all stays on this device. There is nothing to sign up for. {PRIVATE_WINDOW} <Link href="/privacy" prefetch={false}>What stays private</Link></p>
      </div>
      {gir && <figure className="sample">
        <div aria-hidden="true">
          <Stamp place={gir} date="2026-12-14" kinds={3} />
          <ul className="sightings">
            {[["ayaan-lion-walking", "Asiatic Lion", "2 seen", "Walking along the track, right at sunrise."], ["ayaan-leopard-branch", "Leopard", "", ""], ["ayaan-kingfisher", "White-throated Kingfisher", "1 seen", ""]].map(([file, name, n, note]) => (
              <li key={name}><div className="sighting"><Face photo={file} track="paw" /><span><b>{name}</b>{n && <small>{n}</small>}{note && <span className="said">{note}</span>}</span></div></li>))}
          </ul>
        </div>
        <figcaption>A page could look like this. Photos by Ayaan Patel.</figcaption>
      </figure>}
    </div>
  );
}

const PAGE = 60, START = 12;
function LifeList({ life, kinds, where, onOpen, onShare }: { life: Seen[]; kinds: Kinds | null; where: (s: Sighting) => string | null; onOpen: (k: Seen) => void; onShare: () => void }) {
  const [tab, setTab] = useState<Tab | "all">("all"), [most, setMost] = useState(START), rows = tab === "all" ? life : life.filter((k) => tabOf(k.group) === tab);
  return (
    <section aria-labelledby="life">
      <div className="heads"><h2 id="life">Life list</h2><button type="button" className="link" onClick={onShare}>Share my life list</button></div>
      <Switch label="Show" value={tab} options={[{ key: "all" as const, label: "All" }, ...TABS]} onPick={(k) => { setTab(k); setMost(START); }} />
      {rows.length ? <ul className="sightings">{rows.slice(0, most).map((k) => {
        const s = k.all[0], thumb = k.all.findLast((x) => x.thumb)?.thumb, known = kinds?.byId.get(k.kind ?? "");
        return <li key={k.key}><button type="button" className="sighting" onClick={() => onOpen(k)}><Face thumb={thumb} photo={known?.photo} track={trackOfEntry(s, kinds)} />
          <span><b>{k.name}</b><small>First seen {where(s) ? `${s.park ? "in" : "at"} ${where(s)}, ` : ""}{dayMonthYear(s.date)}</small>{k.all.length > 1 && <small>Seen {k.all.length} times</small>}</span></button></li>;
      })}</ul> : <p className="empty">{tab === "birds" ? "No birds yet. Early morning near water is a good time to look." : tab === "animals" ? "No animals yet. They are easiest to see soon after sunrise." : "No fish, butterflies or other small creatures yet."}</p>}
      {rows.length > most && <button type="button" className="btn quiet" onClick={() => setMost(most + PAGE)}>Show {Math.min(PAGE, rows.length - most)} more</button>}
    </section>
  );
}

const DAYS = 20, PLAIN = 6;
/** Day by day, newest first, and by park within a day. A trip can be shared from its last day. */
function Diary({ list, places, row, onShare }: { list: Sighting[]; places: Map<string, Place>; row: (s: Sighting) => React.ReactNode; onShare: (place: Place, visit: Visit) => void }) {
  const [most, setMost] = useState(DAYS);
  const days = useMemo(() => {
    const out = new Map<string, Map<string, Sighting[]>>();
    for (const s of [...list].sort((a, b) => inOrder(b, a))) { const day = out.get(s.date) ?? new Map<string, Sighting[]>(), at = (s.park && (places.get(s.park)?.short ?? s.park)) || s.place || ""; day.set(at, [...(day.get(at) ?? []), s]); out.set(s.date, day); }
    return [...out];
  }, [list, places]);
  const visits = useMemo(() => new Map([...new Set(list.map((s) => s.park))].filter((slug) => slug !== null).map((slug) => [slug, visitsTo(list, slug)])), [list]);
  return (
    <section aria-labelledby="diary" className="diary">
      <div className="heads"><h2 id="diary">Diary</h2></div>
      {days.slice(0, most).map(([date, at]) => <article key={date}>
        <h3>{weekday(date)}, {longDay(date)}</h3>
        {[...at].map(([name, all]) => {
          // A morning of ticks can be fifty rows long. Show the ones with something to say, and fold up the rest.
          const told = all.filter((s) => s.photo || s.note || s.count), bare = all.filter((s) => !told.includes(s)), up = [...told, ...bare.slice(0, Math.max(0, PLAIN - told.length))], rest = bare.slice(Math.max(0, PLAIN - told.length));
          const fold = rest.length > 2, slug = all.find((s) => s.park)?.park ?? "", place = places.get(slug), trip = place && visits.get(slug)?.find((v) => v.to === date);
          return <div key={name}><div className="heads"><p className="at">{name || "Place not written down"}</p>{trip && <button type="button" className="link" aria-label={`Share this trip to ${name}`} onClick={() => onShare(place, trip)}>Share this trip</button>}</div>
            <ul className="sightings">{(fold ? up : all).map((s) => <li key={s.id}>{row(s)}</li>)}</ul>
            {fold && <details><summary>{rest.length} more from this day</summary><ul className="sightings">{rest.map((s) => <li key={s.id}>{row(s)}</li>)}</ul></details>}</div>;
        })}
      </article>)}
      {days.length > most && <button type="button" className="btn quiet" onClick={() => setMost(most + DAYS)}>Show older days</button>}
    </section>
  );
}
