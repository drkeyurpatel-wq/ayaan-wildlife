"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CITIES, whereAmI } from "@/lib/geo";
import { MONTHS_LONG } from "@/lib/labels";
import {
  MOST, aboutHours, aboutKm, addDays, capital, cityId, clashes, dateText, dayByDay, fromLink, googleRoute, inIndia, isDate, monthOf, nextSaturday, plural, readyTrips, sortStops, startOf,
  suggestions, tidyTrip, timetable, toLink, today, totalCost, type Place, type Start, type Timetable, type Trip,
} from "@/lib/trip";
import ParkPicker from "./ParkPicker";
import RouteMap, { BaseMap } from "./RouteMap";
import StopList from "./StopList";
import TripSwitch from "./TripSwitch";
import "@/app/css/trip.css";

const KEY = "wild-india-trip";
/** What was there before a change that could hurt, so it can be brought back. */
interface Undo { trip: Trip; text: string; button: string; whole?: boolean }

export default function TripPlanner({ places }: { places: Place[] }) {
  const index = useMemo(() => new Map(places.map((p) => [p.slug, p])), [places]);
  const find = useCallback((slug: string) => index.get(slug), [index]), at = find as (slug: string) => Place;
  const [now, setNow] = useState("");
  const [trip, setTrip] = useState<Trip | null>(null); // null until we have looked at the phone's memory
  const [guest, setGuest] = useState<Trip | null>(null); // a trip from a link, waiting for an answer
  const [undo, setUndo] = useState<Undo | null>(null);
  const [said, setSaid] = useState("");

  // First look: the trip kept on this phone, then whatever the address asks for.
  useEffect(() => {
    const day = today(), empty: Trip = { from: "", on: nextSaturday(day), back: true, stops: [], own: false };
    let mine: Trip | null = null, before: Undo | null = null, form: Partial<Trip> = {};
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) || "{}");
      mine = tidyTrip(kept.trip, find, day);
      // Without parks there is no trip, but remember the start and the date all the same.
      if (!mine && kept.trip) form = { from: startOf(String(kept.trip.from)) ? kept.trip.from : "", on: isDate(kept.trip.on) && kept.trip.on >= day ? kept.trip.on : empty.on, back: kept.trip.back !== false };
      const old = tidyTrip(kept.undo?.trip, find, day);
      if (old && kept.undo.whole) before = { ...kept.undo, trip: old };
    } catch {}
    const q = new URLSearchParams(window.location.search), shared = q.get("stops") ? fromLink(window.location.search, find, day) : null, extra = q.get("add");
    let next = mine ?? { ...empty, ...form }, leave = true;
    if (shared && mine && toLink(shared) !== toLink(mine)) { setGuest(shared); leave = false; } // ask first, and keep the address so a reload asks again
    else if (shared && !mine) next = shared;
    else if (q.get("stops") && !shared) setSaid("That link holds no parks we know, so it could not be opened.");
    else if (extra && find(extra)) {
      const name = find(extra)!.short, month = +(q.get("month") ?? 0);
      if (next.stops.some((s) => s.slug === extra)) setSaid(`${name} is already in your trip.`);
      else if (next.stops.length >= MOST) setSaid(`Your trip already has ${MOST} parks, the most it can hold. Remove one to add ${name}.`);
      else {
        // The one-park plan was for a month. Start the new trip in that month too.
        if (!next.stops.length && month >= 1 && month <= 12 && month !== monthOf(next.on)) { const year = +day.slice(0, 4) + (month < monthOf(day) ? 1 : 0); next = { ...next, on: nextSaturday(addDays(`${year}-${String(month).padStart(2, "0")}-01`, -1)) }; }
        next = { ...next, stops: [...next.stops, { slug: extra, nights: 2 }] };
        if (!next.own) next.stops = sortStops(next.stops, startOf(next.from), next.back, at);
        setSaid(`${name} was added to your trip.`);
      }
    }
    if (leave && window.location.search) window.history.replaceState(null, "", "/trip");
    setNow(day); setTrip(next); setUndo(before);
  }, [find, at]);
  useEffect(() => { if (trip) try { localStorage.setItem(KEY, JSON.stringify({ trip, undo })); } catch {} }, [trip, undo]);

  /** Every change goes through here. Unless the person chose their own order, the best one is worked out again. */
  const change = useCallback((part: Partial<Trip>, say = "", before: Undo | null = null) => {
    setTrip((old) => {
      const next = { ...old!, ...part };
      return next.own ? next : { ...next, stops: sortStops(next.stops, startOf(next.from), next.back, at) };
    });
    setSaid(say);
    // "Put it back" is for the last change only. A whole trip that was set aside stays until it is dealt with.
    setUndo((u) => before ?? (u?.whole ? u : null));
  }, [at]);

  if (!trip) return <main className="page trip"><Top /><p className="note">Opening your trip.</p></main>;
  const start = startOf(trip.from), slugs = trip.stops.map((s) => s.slug);
  const open = (t: Trip, say: string) => { change(t, say, trip.stops.length ? { trip, text: "Your earlier trip was set aside.", button: "Bring it back", whole: true } : null); setGuest(null); window.history.replaceState(null, "", "/trip"); };
  const add = (slug: string) => { const place = at(slug); change({ stops: [...trip.stops, { slug, nights: 2 }] }, `${place.short} was added.`); };

  return (
    <main className="page trip">
      <BaseMap />
      <Top />
      {guest && <Guest guest={guest} mine={trip} at={at} onOpen={() => open({ ...guest }, "The shared trip is open.")} onKeep={() => { setGuest(null); window.history.replaceState(null, "", "/trip"); setSaid("Your own trip is unchanged."); }} />}
      <p className={`said${said || undo ? "" : " sr"}`}>
        <span role="status">{said}</span>{" "}
        {undo && <span>{undo.text} <button className="link" onClick={() => { setTrip(undo.trip); setUndo(null); setSaid("Your trip is back as it was."); }}>{undo.button}</button>{undo.whole && <button className="link" onClick={() => setUndo(null)}>Forget it</button>}</span>}
      </p>
      {!guest && !trip.stops.length && <ReadyMade now={now} find={find} onOpen={(t) => open(t, "The trip is open. Change anything you like.")} />}
      {!guest && !trip.stops.length && <h2 className="own">Or build your own</h2>}
      {!guest && <div className={`trip-grid${trip.stops.length ? "" : " blank"}`}>
        <Basics trip={trip} now={now} start={start} change={change} />
        {trip.stops.length > 0
          ? <Plan {...{ trip, start, places, at, now, slugs, add, change }} />
          : <section className="stops"><Adding {...{ trip, start, places, at, slugs, add }} /></section>}
      </div>}
    </main>
  );
}

const Top = () => <>
  <TripSwitch here="several" />
  <h1>Plan a trip to several parks</h1>
  <p className="lede">Choose where you start and the parks you want. You get the best order, a map, and the dates, with a warning if a park is closed. Your trip is kept on this device.</p>
</>;

interface Shared { trip: Trip; start: Start | null; places: Place[]; at: (slug: string) => Place; slugs: string[]; add: (slug: string) => void }
type Change = (part: Partial<Trip>, say?: string, before?: Undo | null) => void;

/** Where from, when, and whether to come back. */
function Basics({ trip, now, start, change }: { trip: Trip; now: string; start: Start | null; change: Change }) {
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState("");
  const date = useRef<HTMLInputElement>(null);
  // The field keeps its own text. While someone types a date it is empty or half done, and must not be reset under their fingers.
  useEffect(() => { if (date.current && date.current.value !== trip.on) date.current.value = trip.on; }, [trip.on]);
  const here = async () => {
    setAsking(true); setTrouble("");
    const r = await whereAmI();
    setAsking(false);
    if (!r.ok) return setTrouble(r.why === "denied" ? "This device did not share where you are. Choose a city instead, or allow location for this site in your browser settings." : "This device could not tell where you are. Choose a city instead.");
    if (!inIndia(r.spot)) return setTrouble("You seem to be outside India. Choose the city where the trip will start.");
    change({ from: `${r.spot.lat.toFixed(2)},${r.spot.lng.toFixed(2)}` }, "Your trip starts where you are now.");
  };
  return (
    <section className="basics" aria-label="Start and dates">
      <div className="from">
        <label className="field"><span>Where from</span>
          <select value={trip.from} onChange={(e) => { setTrouble(""); change({ from: e.target.value }); }}>
            <option value="">Choose a city</option>
            {trip.from.includes(",") && start && <option value={trip.from}>{capital(start.name)}</option>}
            {CITIES.map((c) => <option key={c.name} value={cityId(c.name)}>{c.name === c.state ? c.name : `${c.name}, ${c.state}`}</option>)}
          </select>
        </label>
        <button className="link" onClick={here} disabled={asking}>{asking ? "Finding you" : "Use my location"}</button>
      </div>
      <label className="field"><span>Leaving on</span>
        <input ref={date} type="date" defaultValue={trip.on} min={now} max={addDays(now, 730)} onChange={(e) => { if (isDate(e.target.value) && e.target.value >= now) change({ on: e.target.value }); }} onBlur={(e) => { setTrouble(e.target.value && e.target.value < now ? `That day has passed, so the trip still leaves on ${dateText(trip.on, true)}. Choose today or a later day.` : ""); e.target.value = trip.on; }} />
      </label>
      <label className="toggle"><input type="checkbox" checked={trip.back} onChange={(e) => change({ back: e.target.checked })} />Come back to where I started</label>
      {trouble && <p className="trouble" role="alert">{trouble}</p>}
      {!start && trip.stops.length > 0 && <p className="trouble">Choose where you start to see the whole way there and back.</p>}
      {trip.on < now && <p className="trouble">This trip was for {dateText(trip.on, true)}, which has passed. <button className="link" onClick={() => change({ on: nextSaturday(now) })}>Move it to {dateText(nextSaturday(now), true)}</button></p>}
    </section>
  );
}

function Plan({ trip, start, places, at, now, slugs, add, change }: Shared & { now: string; change: Change }) {
  const [active, setActive] = useState<string | null>(null);
  const table = useMemo(() => timetable(trip, start, at), [trip, start?.name, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = sortStops(trip.stops, start, trip.back, at), spots = trip.stops.map((s) => at(s.slug));
  const slower = Math.round((totalCost(start, spots, trip.back) - totalCost(start, best.map((s) => at(s.slug)), trip.back)) * 2) / 2;
  const mine = trip.own && best.map((s) => s.slug).join() !== slugs.join();
  const heading = useRef<HTMLHeadingElement>(null);

  const nights = (slug: string, n: number) => change({ stops: trip.stops.map((s) => (s.slug === slug ? { ...s, nights: n } : s)) }, "");
  const move = (slug: string, to: number) => {
    const stops = trip.stops.filter((s) => s.slug !== slug);
    stops.splice(to, 0, trip.stops.find((s) => s.slug === slug)!);
    change({ stops, own: true }, `${at(slug).short} is now stop ${to + 1} of ${stops.length}.`);
  };
  const remove = (slug: string) => { change({ stops: trip.stops.filter((s) => s.slug !== slug) }, `${at(slug).short} was removed.`, { trip, text: "", button: "Put it back" }); heading.current?.focus(); };
  const swap = (slug: string, to: string) => { change({ stops: trip.stops.map((s) => (s.slug === slug ? { ...s, slug: to } : s)) }, `${at(slug).short} was swapped for ${at(to).short}.`, { trip, text: "", button: "Swap it back" }); heading.current?.focus(); };

  return <>
    <Result {...{ trip, start, at, table, active, change }} />
    <section className="stops">
      <h2 ref={heading} tabIndex={-1}>{plural(trip.stops.length, "park")}, in {mine ? "your own order" : trip.stops.length > 1 ? "the best order" : "one trip"}</h2>
      {mine && <p className="order">{slower >= 0.5 ? `Your order means ${aboutHours(slower)} more travelling than the best one.` : "Your order takes about as long as the best one."} <button className="btn quiet" onClick={() => change({ own: false }, "The parks are back in the best order.")}>Best order</button></p>}
      <StopList {...{ trip, table, start, places, now }} onNights={nights} onMove={move} onRemove={remove} onSwap={swap} onPoint={setActive} />
      <Adding {...{ trip, start, places, at, slugs, add }} />
    </section>
    <section className="days">
      <h2>Day by day</h2>
      <ol>
        {dayByDay(table, start).map((d, i) => {
          const shut = d.stop !== null && clashes(table.stays[d.stop]).includes(d.date);
          return <li key={i}><time dateTime={d.date}>{dateText(d.date)}</time><div><b>{d.title}</b> <span>{d.text}{shut && " A weekly closing day here, so check what is open."}</span></div></li>;
        })}
      </ol>
      <p className="note">Distances and times are rough, worked out from the map. Roads, weather and breaks change them, so check before you set out.</p>
    </section>
  </>;
}

/** The map, the totals, and what to do with the trip. */
function Result({ trip, start, at, table, active, change }: { trip: Trip; start: Start | null; at: (slug: string) => Place; table: Timetable; active: string | null; change: Change }) {
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const stops = useMemo(() => table.stays.map((s) => ({ slug: s.place.slug, name: s.place.short, lat: s.place.lat, lng: s.place.lng })), [table]);
  const from = useMemo(() => startOf(trip.from), [trip.from]);
  const maps = googleRoute(trip, start, at), names = stops.map((s) => s.name);
  useEffect(() => { setNote(""); setLink(""); }, [trip]);
  const share = async () => {
    const url = window.location.origin + toLink(trip), title = `Trip to ${list(names)}`;
    try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch (e) { if ((e as Error).name === "AbortError") return; }
    try { await navigator.clipboard.writeText(url); setNote("The link is copied. Paste it into a message to a friend."); } catch { setLink(url); }
  };
  return (
    <section className="result" aria-labelledby="totals">
      <h2 id="totals">{plural(table.days, "day")}{table.km ? `, ${aboutKm(table.km)}` : ""}</h2>
      <p>{[table.hours ? `${capital(aboutHours(table.hours))} ${table.legs.some((l) => l?.how === "long") ? "if you drove it all" : "on the road"}` : "", table.flights ? plural(table.flights, "flight") : "", table.boats ? `${table.boats} ${table.boats === 1 ? "day" : "days"} of travel between islands` : ""].filter(Boolean).join(", and ") || "No travelling yet"}. {trip.back && start ? "Home" : "Finished"} on {dateText(table.end, true)}.</p>
      <figure>
        <RouteMap start={from} stops={stops} legs={table.legs} back={trip.back} active={active} label={`Route map. ${[start && capital(start.name), ...names.map((n, i) => `${i + 1}, ${n}`), start && trip.back && `back to ${start.name}`].filter(Boolean).join(". ")}.`} />
        <figcaption>The lines show the order, not the roads.{table.flights + table.boats > 0 && " Dotted lines are flights, or travel between islands."}</figcaption>
      </figure>
      <div className="row">
        {maps && <a className="btn" href={maps} target="_blank" rel="noopener">Open the route in Google Maps</a>}
        <button className={maps ? "btn quiet" : "btn"} onClick={share}>Share this trip</button>
        <button className="btn quiet" onClick={() => window.print()}>Print</button>
        <button className="link" onClick={() => { change({ stops: [], own: false }, "Your trip is cleared.", { trip, text: "", button: "Bring it back", whole: true }); window.scrollTo(0, 0); }}>Start again</button>
      </div>
      {!maps && table.flights + table.boats > 0 && <p className="note">Google Maps cannot plan a route to the islands.</p>}
      {maps && trip.stops.length > 4 && <p className="note">On a long trip, Google Maps in a phone&apos;s browser may leave out some stops.</p>}
      {trip.stops.length === 1 && <p className="note">Add one more park to make a round of it.</p>}
      <p role="status" className="note">{note}</p>
      {link && <label className="field"><span>Copy this link and send it to a friend</span><input type="text" readOnly value={link} onFocus={(e) => e.target.select()} /></label>}
    </section>
  );
}

function Adding({ trip, start, places, at, slugs, add }: Shared) {
  const month = monthOf(trip.on);
  const tips = useMemo(() => suggestions(trip, start, places, at), [trip, start?.name, places, at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (trip.stops.length >= MOST) return <p className="full">That makes {MOST} parks, the most a trip can hold. Remove one to add another.</p>;
  return (
    <div className="adding">
      <ParkPicker places={places} taken={slugs} month={month} onPick={add} />
      {tips.length > 0 && <>
        <h3>{!trip.stops.length ? `At their best in ${MONTHS_LONG[month - 1]}` : trip.stops.length > 1 ? "Open on your dates, and on the way" : `Open on your dates, and close to ${at(slugs[0]).short}`}</h3>
        <ul className="tips">{tips.map((t) => (
          <li key={t.place.slug}><div><b>{t.place.short}</b> <span>{t.text}</span></div><button className="btn quiet" onClick={() => add(t.place.slug)} aria-label={`Add ${t.place.short}`}>Add</button></li>
        ))}</ul>
      </>}
    </div>
  );
}

/** Three trips to start from, so nobody faces an empty form. */
function ReadyMade({ now, find, onOpen }: { now: string; find: (slug: string) => Place | undefined; onOpen: (t: Trip) => void }) {
  const all = useMemo(() => readyTrips(now, find).map((r) => {
    const start = startOf(r.trip.from)!, table = timetable(r.trip, start, find as (s: string) => Place);
    return { ...r, start, table, stops: table.stays.map((s) => ({ slug: s.place.slug, name: s.place.short, lat: s.place.lat, lng: s.place.lng })) };
  }), [now, find]);
  if (!all.length) return null;
  return (
    <section className="ready">
      <h2>Start from a ready-made trip</h2>
      <ul>{all.map((r) => (
        <li key={r.title}>
          <RouteMap small start={r.start} stops={r.stops} legs={r.table.legs} back label="" />
          <div>
            <h3>{r.title}</h3>
            <p>{list(r.stops.map((s) => s.name))}. {plural(r.table.days, "day")} from {r.start.name}, {aboutKm(r.table.km)}. Leaves {dateText(r.trip.on, true)}.</p>
            <button className="btn quiet" onClick={() => onOpen(r.trip)} aria-label={`Open this trip: ${r.title}`}>Open this trip</button>
          </div>
        </li>
      ))}</ul>
    </section>
  );
}

/** A shared link has been opened, and there is already a trip here. Ask before touching it. */
function Guest({ guest, mine, at, onOpen, onKeep }: { guest: Trip; mine: Trip; at: (slug: string) => Place; onOpen: () => void; onKeep: () => void }) {
  const about = (t: Trip) => `${list(t.stops.map((s) => at(s.slug).short))}, leaving ${startOf(t.from) ? `${startOf(t.from)!.name} ` : ""}on ${dateText(t.on, true)}`;
  return (
    <section className="guest" aria-labelledby="guest">
      <h2 id="guest">Open the trip in this link?</h2>
      <dl className="rows"><div><dt>Shared trip</dt><dd>{about(guest)}</dd></div><div><dt>Your trip</dt><dd>{about(mine)}</dd></div></dl>
      <p>This device keeps one trip at a time. If you open the shared one, yours is set aside and you can bring it back.</p>
      <div className="row"><button className="btn" onClick={onOpen}>Open the shared trip</button><button className="btn quiet" onClick={onKeep}>Keep my trip</button></div>
    </section>
  );
}

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
