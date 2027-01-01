"use client";
import Link from "next/link";
import { Fragment, useRef } from "react";
import { say, status } from "@/lib/season";
import { LONGEST, aboutKm, capital, dateText, firstOf, legText, monthOf, monthsOf, nightsText, rideAdvice, swapsFor, warningsFor, where, type Place, type Start, type Stay, type Timetable, type Trip, type Way } from "@/lib/trip";

/** The trip as one line from start to finish, with the same numbers as the map. Every change is made here. */
export default function StopList({ trip, table, start, places, now, onNights, onMove, onRemove, onSwap, onPoint }: {
  trip: Trip; table: Timetable; start: Start | null; places: Place[]; now: string;
  onNights: (slug: string, n: number) => void; onMove: (slug: string, to: number) => void; onRemove: (slug: string) => void; onSwap: (slug: string, to: string) => void; onPoint: (slug: string | null) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const { stays, legs } = table, last = stays.length - 1;
  /** Has an earlier leg already told them about trains and flights? */
  const rides = (i: number) => legs.slice(0, i).some((l) => l?.ride);

  /** Drag by the handle. Each time the finger passes the middle of another stop, the two change places. */
  const drag = (slug: string) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.preventDefault();
    const rows = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-stop]") ?? [])], row = rows().find((r) => r.dataset.stop === slug);
    row?.classList.add("dragging");
    const move = (ev: PointerEvent) => {
      const all = rows(), here = all.findIndex((r) => r.dataset.stop === slug), over = all.findIndex((r) => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY <= b.bottom; });
      if (over < 0 || over === here) return;
      const b = all[over].getBoundingClientRect(), past = over > here ? ev.clientY > b.top + b.height / 2 : ev.clientY < b.top + b.height / 2;
      if (past) onMove(slug, over);
    };
    const end = () => { row?.classList.remove("dragging"); for (const t of ["pointerup", "pointercancel"]) window.removeEventListener(t, end); window.removeEventListener("pointermove", move); };
    window.addEventListener("pointermove", move);
    for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, end);
  };

  return (
    <ol className="route" ref={list}>
      {start && <li className="end"><span className="knob" aria-hidden="true" /><div className="what"><h3>Start {where(start)}</h3><p className="when">{dateText(trip.on)}</p></div></li>}
      {stays.map((s, i) => (
        <Fragment key={s.place.slug}>
          {legs[i] && legs[i]!.km > 0 && <Road leg={legs[i]!} a={stays[i - 1]?.place ?? null} b={s.place} again={rides(i)} />}
          <li className="stop" data-stop={s.place.slug} onPointerEnter={() => onPoint(s.place.slug)} onPointerLeave={() => onPoint(null)}>
            <span className="knob" aria-hidden="true">{i + 1}</span>
            <div className="what">
              <h3><span className="sr">Stop {i + 1}: </span>{s.place.short} <small>{s.place.state}</small></h3>
              <p className="when"><span>{dateText(s.arrive)}{s.nights > 0 && ` to ${dateText(s.leave)}`}</span> <Season stay={s} /></p>
              <div className="tools">
                <div className="nights" role="group" aria-label={`Nights at ${s.place.short}`}>
                  <Tool name={`One night less at ${s.place.short}`} off={s.nights <= 0} onClick={() => onNights(s.place.slug, s.nights - 1)} d="M5 12h14" />
                  <output>{nightsText(s.nights)}</output>
                  <Tool name={`One more night at ${s.place.short}`} off={s.nights >= LONGEST} onClick={() => onNights(s.place.slug, s.nights + 1)} d="M5 12h14M12 5v14" />
                </div>
                {last > 0 && <div className="shift">
                  <Tool name={`Move ${s.place.short} earlier`} off={!i} onClick={() => onMove(s.place.slug, i - 1)} d="M12 19V5M5.500 11.500L12 5l6.500 6.500" />
                  <Tool name={`Move ${s.place.short} later`} off={i === last} onClick={() => onMove(s.place.slug, i + 1)} d="M12 5v14M5.500 12.500L12 19l6.500-6.500" />
                  {/* A shortcut for a mouse or a finger. The two buttons beside it do the same. */}
                  <span className="grip" aria-hidden="true" title="Drag to move" onPointerDown={drag(s.place.slug)}><svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14" /></svg></span>
                </div>}
              </div>
              <Warnings stay={s} now={now} places={places} trip={trip} first={firstOf(stays, i)} onSwap={onSwap} />
              <p className="links">
                {!s.place.town && <><Link href={`/parks/${s.place.slug}`} prefetch={false} aria-label={`Guide to ${s.place.short}`}>Guide</Link>
                <Link href={`/plan?park=${s.place.slug}`} prefetch={false} aria-label={`Packing list for ${s.place.short}`}>Packing list</Link>
                <Link href={`/checklist?park=${s.place.slug}`} prefetch={false} aria-label={`Tick list for ${s.place.short}`}>Tick list</Link></>}
                <button className="link" onClick={() => onRemove(s.place.slug)} aria-label={`Remove ${s.place.short}`}>Remove</button>
              </p>
            </div>
          </li>
        </Fragment>
      ))}
      {start && trip.back && last >= 0 && legs[last + 1] && <>
        <Road leg={legs[last + 1]!} a={stays[last].place} b={null} again={rides(last + 1)} />
        <li className="end"><span className="knob" aria-hidden="true" /><div className="what"><h3>Back {where(start)}</h3><p className="when">{dateText(table.end)}</p></div></li>
      </>}
    </ol>
  );
}

/** A small square button with a drawing on it. At the end of its range it says so but keeps the focus. */
function Tool({ name, d, off, onClick }: { name: string; d: string; off: boolean; onClick: () => void }) {
  return <button type="button" className="tool" aria-label={name} title={name} aria-disabled={off || undefined} onClick={() => { if (!off) onClick(); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></button>;
}

/** How you get from one stop to the next, beside the line that joins them. */
function Road({ leg, a, b, again }: { leg: Way; a: Place | null; b: Place | null; again: boolean }) {
  const advice = rideAdvice(leg, a, b, again);
  return <li className={`way by-${leg.how}`}><p>{capital(legText(leg))}</p>{advice && <p className="ride">{advice}</p>}</li>;
}

function Season({ stay }: { stay: Stay }) {
  const all = monthsOf(stay), st = status(stay.place, monthOf(stay.arrive));
  // Closed months, and parks to keep away from, are spelled out in the box below. A town has no season.
  if (stay.place.town || all.some((m) => m.status === "closed") || warningsFor(stay, stay.arrive).some((w) => w.kind === "closed")) return null;
  return <span className={`season t-${st}`}><i className={`dot s-${st}`} />{say(stay.place, monthOf(stay.arrive))}</span>;
}

/** What could spoil the stop comes first and in a box. Then what to know, and last the quiet lines about booking. */
function Warnings({ stay, now, places, trip, first, onSwap }: { stay: Stay; now: string; places: Place[]; trip: Trip; first: ReturnType<typeof firstOf>; onSwap: (slug: string, to: string) => void }) {
  const all = warningsFor(stay, now, first), boxed = (k: string) => k === "stop" || k === "closed", shut = all.some((w) => boxed(w.kind) || w.kind === "off"), swaps = shut ? swapsFor(stay, places, trip.stops.map((s) => s.slug)) : [];
  const big = all.filter((w) => boxed(w.kind)), rest = all.filter((w) => !boxed(w.kind));
  return <>
    {big.length > 0 && <div className="alert shut">
      {big.map((w, i) => <p key={i}><strong>{w.lead}</strong> {w.text}</p>)}
      <Swaps {...{ swaps, stay, onSwap }} />
    </div>}
    {!big.length && shut && <div className="offer"><Swaps {...{ swaps, stay, onSwap }} /></div>}
    {rest.length > 0 && <ul className="notes">{rest.map((w, i) => <li key={i} className={`n-${w.kind}`}><b>{w.lead}</b> {w.text}</li>)}</ul>}
  </>;
}
function Swaps({ swaps, stay, onSwap }: { swaps: ReturnType<typeof swapsFor>; stay: Stay; onSwap: (slug: string, to: string) => void }) {
  if (!swaps.length) return <p>We found no open park close by. Change the dates, or take it out of the trip.</p>;
  return <>
    <p>Swap for a park nearby that is open:</p>
    <div className="row">{swaps.map((x) => <button key={x.place.slug} className="btn quiet" onClick={() => onSwap(stay.place.slug, x.place.slug)}>Swap for {x.place.short} <small>{aboutKm(x.km)} away</small></button>)}</div>
  </>;
}
