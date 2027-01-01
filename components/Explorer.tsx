"use client";
import Link, { useLinkStatus } from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ParkMap, { type Pin } from "./ParkMap";
import { knownRank } from "@/lib/known";
import Track from "./Track";
import YearStrip from "./YearStrip";
import SaveOffline from "./SaveOffline";
import { inHindi, plain, sound } from "./journal/find";
import { NearButton, NearChoice, away, bandName, bandOf, useNearMe } from "./NearMe";
import { ANIMALS, CHANCE, CHANCE_RANK, FOREST, MONTHS, MONTHS_LONG, TYPE } from "@/lib/labels";
import { FLYWAYS } from "@/lib/flyways";
import { distanceKm } from "@/lib/geo";
import { STATUS_RANK, keyFor, say, status } from "@/lib/season";
import { spokenSearch, type Spoken } from "@/lib/spoken";
import type { ParkIndex } from "@/lib/types";

interface Filters { q: string; animal: string; state: string; forest: string; type: string }
const NONE: Filters = { q: "", animal: "", state: "", forest: "", type: "" };
const KEYS = Object.keys(NONE) as (keyof Filters)[];
const SCROLL = "wild-india-scroll";

export default function Explorer({ parks, his, official }: { parks: ParkIndex[]; his: string[]; official: [number, number] }) {
  const [f, setF] = useState<Filters>(NONE);
  const [month, setMonth] = useState(0);
  const [flyways, setFlyways] = useState(false);
  const [only, setOnly] = useState(false); // leave out places that do not let visitors in, or may not
  const [keyOpen, setKeyOpen] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [species, setSpecies] = useState<Record<string, string> | null>(null);
  const [book, setBook] = useState<Spoken | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [unfolded, setUnfolded] = useState(false); // on phones the four menus are folded away behind one button
  const near = useNearMe(parks);
  const from = near.from;
  const panel = useRef<HTMLElement>(null);
  const months = useRef<HTMLDivElement>(null);
  const set = (k: keyof Filters, v: string) => { setF((old) => ({ ...old, [k]: v })); setActive(null); };

  // Filters live in the address, so Back returns to the same list and a link can be shared.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const next = { ...NONE };
    // On a slow phone people type or choose before this code is running. Keep what they entered.
    for (const k of KEYS) next[k] = panel.current?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${k}"]`)?.value || p.get(k) || "";
    if (!ANIMALS.some((a) => a.key === next.animal)) next.animal = "";
    if (!FOREST[next.forest]) next.forest = "";
    if (!TYPE[next.type]) next.type = "";
    if (!parks.some((x) => x.state === next.state)) next.state = "";
    setF(next);
    const m = p.get("month");
    setMonth(m === "any" ? 0 : Number(m) >= 1 && Number(m) <= 12 ? Math.floor(Number(m)) : new Date().getMonth() + 1);
    setFlyways(p.get("birds") === "1");
    setOnly(p.get("visit") === "1" || !!panel.current?.querySelector<HTMLInputElement>("[name=visit]")?.checked);
    near.restore(p.get("from"));
    setLoaded(true);
  }, [parks]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded) return;
    const p = new URLSearchParams();
    for (const k of KEYS) if (f[k]) p.set(k, f[k]);
    if (month !== new Date().getMonth() + 1) p.set("month", month ? String(month) : "any");
    if (flyways) p.set("birds", "1");
    if (only) p.set("visit", "1");
    if (from) p.set("from", from.key); // a city, or "me". Never the position itself.
    const url = p.size ? `/?${p}` : "/";
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [loaded, f, month, flyways, only, from]);

  // Tapping "Map" while already here starts again.
  useEffect(() => {
    const reset = () => { setF(NONE); setMonth(new Date().getMonth() + 1); setFlyways(false); setOnly(false); setActive(null); near.stop(); };
    window.addEventListener("wild-reset", reset);
    return () => window.removeEventListener("wild-reset", reset);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The planner starts with the month chosen here.
  useEffect(() => { if (loaded) try { if (month) sessionStorage.setItem("wild-month", String(month)); else sessionStorage.removeItem("wild-month"); } catch {} }, [month, loaded]);

  // A new order is a new list, so start at its top.
  useEffect(() => { setActive(null); if (panel.current) panel.current.scrollTop = 0; }, [from]);

  // Put the list back where it was after returning from a park page.
  useEffect(() => {
    if (!loaded) return;
    try {
      const s = JSON.parse(sessionStorage.getItem(SCROLL) || "null");
      sessionStorage.removeItem(SCROLL);
      if (s && s.at === window.location.search) requestAnimationFrame(() => { if (panel.current) panel.current.scrollTop = s.panel; });
    } catch {}
  }, [loaded]);
  const remember = () => { try { sessionStorage.setItem(SCROLL, JSON.stringify({ at: window.location.search, panel: panel.current?.scrollTop ?? 0 })); } catch {} };

  // Keep the chosen month in view on narrow screens, without moving the page.
  useEffect(() => {
    const box = months.current, on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (box && on) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.clientWidth / 2;
  }, [month, loaded]);

  // Species names are a separate file, fetched the first time someone searches.
  const needle = plain(f.q);
  useEffect(() => {
    if (!needle || species) return;
    let dead = false;
    fetch("/species.json").then((r) => (r.ok ? r.json() : {})).then((d) => { if (!dead) setSpecies(d); }).catch(() => {});
    return () => { dead = true; };
  }, [needle, species]);
  const hindi = inHindi(f.q);
  useEffect(() => {
    if (!hindi || book) return;
    let dead = false;
    fetch("/spoken.json").then((r) => (r.ok ? r.json() : null)).then((d) => { if (!dead && d) setBook(d); }).catch(() => {});
    return () => { dead = true; };
  }, [hindi, book]);

  const states = useMemo(() => [...new Set(parks.map((p) => p.state))].sort(), [parks]);
  const forests = useMemo(() => Object.keys(FOREST).filter((k) => parks.some((p) => p.forest_types.includes(k))), [parks]);
  const types = useMemo(() => Object.keys(TYPE).filter((k) => parks.some((p) => p.type === k)), [parks]);
  const animals = useMemo(() => ANIMALS.filter((a) => parks.some((p) => p.animals[a.key])), [parks]);

  const far = useMemo(() => new Map(from ? parks.map((p) => [p.slug, distanceKm(from.spot, p)]) : []), [parks, from]);
  const shown = useMemo(() => {
    // Hindi and Gujarati letters are turned into English ones, and then compared loosely: काजीरंगा finds Kaziranga.
    const read = (s: string) => (hindi ? sound(plain(s)) : plain(s));
    // Near but closed is no use, so inside each group of distances the places that are open come first.
    const shut = (p: ParkIndex) => (STATUS_RANK[status(p, month)] < STATUS_RANK.part ? 1 : 0);
    const byDistance = (a: ParkIndex, b: ParkIndex) => { const [x, y] = [far.get(a.slug)!, far.get(b.slug)!]; return bandOf(x) - bandOf(y) || shut(a) - shut(b) || x - y; };
    // " gir national park gujarat ...": a word fits when a name starts with it. "sher" must not find "kingfisher".
    const text = new Map(needle ? parks.map((p) => [p.slug, ` ${read(`${p.name} ${p.short} ${p.state} ${p.flagship.join(" ")} ${species?.[p.slug] ?? ""}`)}`]) : []);
    const seek = (q: string) => {
      const words = read(q).split(/\s+/).filter(Boolean); if (!words.length) return new Set<string>();
      const starts = (p: ParkIndex) => words.every((w) => text.get(p.slug)!.includes(` ${w}`));
      // People also write "nalsarovar" for Nal Sarovar, or remember only the middle of a name.
      const joined = words.join(""), inside = (p: ParkIndex) => words.every((w) => text.get(p.slug)!.includes(w)) || (joined.length > 3 && plain(`${p.name} ${p.short}`).replaceAll(" ", "").includes(joined));
      const fits = parks.some(starts) ? (p: ParkIndex) => starts(p) || (joined.length > 3 && plain(p.short).replaceAll(" ", "").startsWith(joined)) : inside;
      return new Set(parks.filter(fits).map((p) => p.slug));
    };
    const { fits, named } = needle && hindi && book ? spokenSearch(f.q, book, parks, seek) : { fits: needle ? seek(f.q) : null, named: new Set<string>() };
    return parks
      .filter((p) => (!only || (p.access !== "no_visits" && p.access !== "unclear")) &&
        (!f.state || p.state === f.state) && (!f.forest || p.forest_types.includes(f.forest)) && (!f.type || p.type === f.type) &&
        (!f.animal || p.animals[f.animal]) && (!fits || fits.has(p.slug)))
      .sort((a, b) => (from ? byDistance(a, b) : 0) || Number(named.has(b.slug)) - Number(named.has(a.slug)) || STATUS_RANK[status(b, month)] - STATUS_RANK[status(a, month)] || (f.animal ? CHANCE_RANK[b.animals[f.animal]] - CHANCE_RANK[a.animals[f.animal]] : 0) || knownRank(a.slug) - knownRank(b.slug) || a.short.localeCompare(b.short));
  }, [parks, needle, hindi, book, species, f, month, only, from, far]);
  const groups = useMemo(() => {
    if (!from) return [{ name: "", list: shown }];
    const all: { name: string; list: ParkIndex[] }[] = [];
    for (const p of shown) { const name = bandName(bandOf(far.get(p.slug)!)), last = all[all.length - 1]; if (last?.name === name) last.list.push(p); else all.push({ name, list: [p] }); }
    return all;
  }, [shown, from, far]);

  const pins: Pin[] = useMemo(() => shown.map((p) => ({ slug: p.slug, name: p.name, short: p.short, lat: p.lat, lng: p.lng, status: status(p, month), track: p.track })), [shown, month]);
  const best = shown.filter((p) => status(p, month) === "best").length;
  const filtered = only || KEYS.some((k) => f[k]);
  const animal = ANIMALS.find((a) => a.key === f.animal);
  const card = active ? parks.find((p) => p.slug === active) : null;
  const pick = useCallback((slug: string | null) => {
    setActive(slug);
    // Bring the matching row into view, inside the list only (on phones the list is below the map).
    const box = panel.current, row = slug ? box?.querySelector<HTMLElement>(`[data-slug="${slug}"]`) : null;
    if (box && row && box.scrollHeight > box.clientHeight + 4) box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 3;
  }, []);
  useEffect(() => {
    if (!active) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setActive(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [active]);

  const menus = KEYS.filter((k) => k !== "q" && f[k]).length;
  const title = from ? `${animal ? `Where to see ${phrase(animal.label)}` : "Parks"} near ${from.city ?? "you"}${month ? `, and how ${MONTHS_LONG[month - 1]} looks` : ""}`
    : !loaded || !month ? (animal ? `Where to see ${phrase(animal.label)}` : "Where to go to see wild India")
    : best === 0 ? `No park here is at its best in ${MONTHS_LONG[month - 1]}`
    : `${MONTHS_LONG[month - 1]}: ${best}\u00a0${best === 1 ? "park" : "parks"} at ${best === 1 ? "its" : "their"} best${animal ? ` for ${phrase(animal.label)}` : ""}`;

  const row = (p: ParkIndex) => {
    const st = status(p, month);
    return (
            <li key={p.slug} data-slug={p.slug} className={active === p.slug ? "on" : ""} onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(p.slug); }} onPointerLeave={() => setHover(null)}>
              <Link href={`/parks/${p.slug}`} prefetch={false} onClick={remember} onFocus={() => setHover(p.slug)} onBlur={() => setHover(null)}>
                <span className={`badge s-${st}`}><Track kind={p.track} /></span>
                <span className="r-main">
                  <span className="r-name">{p.short}<Opening /></span>
              {from && <span className="r-far">{cap(away(far.get(p.slug)!))} away</span>}
                  <span className="r-sub">{p.state}. {p.flagship.slice(0, 2).join(", ")}</span>
                  {(animal || say(p, month)) && <span className={`r-tag t-${st}`}>{[animal ? CHANCE[p.animals[animal.key]] : "", say(p, month)].filter(Boolean).join(". ")}</span>}
                  <YearStrip park={p} month={month} />
                </span>
              </Link>
            </li>
    );
  };

  return (
    <main className="explorer">
      <section className="stage" aria-label="Map and month">
        <p className="intro"><strong>When to visit wild India</strong> Tap a month or a park.</p>
        <div className="canvas">
          <ParkMap from={from} pins={pins} month={month} flyways={flyways} active={active} hover={hover} focusKey={[f.animal, f.state, f.forest, f.type].join("")} onPick={pick} onHover={setHover} />
          <NearButton near={near} onMap />
          {card && (
            <aside className="card" aria-label={`${card.short} at a glance`}>
              {card.photo && <img src={`/photos/${card.photo}-s.webp`} alt="" width={480} height={320} style={{ objectPosition: card.focus }} />}
              <div className="card-body">
                <h2>{card.short}</h2>
                <p>{card.state}. {card.flagship.join(", ")}</p>
                {from && <p className="far">{cap(away(far.get(card.slug)!))} from {from.city ?? "you"}</p>}
                <YearStrip park={card} month={month} />
                {card.access === "no_visits" ? <p className="say t-never">Not open to visitors</p> : month > 0 && <p className={`say t-${status(card, month)}`}>{MONTHS_LONG[month - 1]}: {say(card, month).toLowerCase()}{status(card, month) === "part" ? `, only ${card.partly_open!.what.replace(/,$/, "")}` : ""}</p>}
              </div>
              <div className="card-foot">
                <Link className="btn" href={`/parks/${card.slug}`} prefetch={false} onClick={remember}>Open the guide<Opening /></Link>
              </div>
              <button className="close" onClick={() => setActive(null)} aria-label="Close">×</button>
            </aside>
          )}
        </div>
          {flyways && keyOpen && (
            <aside className="flykey" aria-label="Migration routes">
              <h2>Migration routes{month ? ` in ${MONTHS_LONG[month - 1]}` : ""}</h2>
              <ul>
                {FLYWAYS.map((w) => {
                  const on = month === 0 || w.months.includes(month);
                  return <li key={w.key} className={on ? "" : "off"}><i style={{ background: w.colour }} /><div><strong>{w.name}</strong><p>{on ? w.about : "Not on the move this month."}</p></div></li>;
                })}
              </ul>
              <p className="fine">Routes show the general direction only.</p>
              <button className="close" onClick={() => setKeyOpen(false)} aria-label="Close the list of routes">×</button>
            </aside>
          )}
        <div className="legend">
          {month > 0 ? keyFor(pins.map((p) => p.status)).map(([s, l]) => <span key={s}><i className={`dot s-${s}`} />{l}</span>) : <><span>Pick a month to see which parks are open.</span>{keyFor(pins.map((p) => p.status)).filter(([s]) => s === "unknown" || s === "never").map(([s, l]) => <span key={s}><i className={`dot s-${s}`} />{l}</span>)}</>}
          <label className="toggle"><input type="checkbox" checked={flyways} onChange={(e) => { setFlyways(e.target.checked); setKeyOpen(true); setActive(null); }} />Bird routes</label>
        </div>
        <div className="months" role="group" aria-label="Month of your visit" ref={months}>
          <button aria-pressed={loaded && month === 0} onClick={() => setMonth(0)}>Any time</button>
          {MONTHS.map((m, i) => <button key={m} aria-pressed={month === i + 1} aria-label={MONTHS_LONG[i]} onClick={() => setMonth(i + 1)}>{m}</button>)}
        </div>
      </section>

      <section className="panel" aria-label="Find a park" ref={panel}>
        <h1>{title}</h1>
        <p className="by">
          <Link href="/gallery" prefetch={false} className="by-pics" aria-label="Ayaan&apos;s photo gallery">{his.map((f) => <img key={f} src={`/photos/${f}-s.webp`} width={480} height={320} alt="" />)}</Link>
          <span>A guide by <Link href="/about" prefetch={false}>Ayaan Patel</Link>, who has photographed wildlife since he was eight.</span>
        </p>
        <div className="find">
          <label className="search"><span className="sr">Search a park, state, animal or bird</span>
            <input type="search" name="q" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search parks or animals" enterKeyHint="search" autoComplete="off" />
          </label>
          <NearButton near={near} />
          <button className={`btn quiet fold${menus ? " set" : ""}`} aria-expanded={unfolded} aria-controls="menus" onClick={() => setUnfolded(!unfolded)}>{menus ? `Filters, ${menus} set` : "Filters"}</button>
        </div>
        <NearChoice near={near} />
        <div className={unfolded ? "filters open" : "filters"} id="menus">
          <Pick name="animal" label="Animal" any="Any animal" value={f.animal} onChange={(v) => set("animal", v)} options={animals.map((a) => [a.key, a.label])} />
          <Pick name="state" label="State" any="All of India" value={f.state} onChange={(v) => set("state", v)} options={states.map((s) => [s, s])} />
          <Pick name="forest" label="Landscape" any="Any landscape" value={f.forest} onChange={(v) => set("forest", v)} options={forests.map((k) => [k, FOREST[k]])} />
          <Pick name="type" label="Kind of park" any="Any kind of park" value={f.type} onChange={(v) => set("type", v)} options={types.map((k) => [k, TYPE[k]])} />
        </div>
        <label className="toggle only"><input type="checkbox" name="visit" checked={only} onChange={(e) => { setOnly(e.target.checked); setActive(null); }} />Only places that let visitors in</label>
        <p className="count" role="status">
          <span><strong>{shown.length}</strong> {filtered || from ? (shown.length === 1 ? "place" : "places") : `guides to ${official[0]} national parks and ${official[1]} sanctuaries`}{from ? ", nearest first" : month ? `, best in ${MONTHS_LONG[month - 1]} first` : ""}</span>
          {filtered && <button className="link" onClick={() => { setF(NONE); setOnly(false); setActive(null); }}>Clear filters</button>}
        </p>
        <p className="why save-first">No signal in the park? <a href="#save">Save all guides first</a></p>
        {from && shown.length > 0 && <p className="why">Distances are straight lines, so the road is longer. In each group, places {month ? `open in ${MONTHS_LONG[month - 1]}` : "that let visitors in"} come first.</p>}
        {shown.length === 0 && <p className="empty">{!menus && !only ? "No park or animal matches that. Check the spelling, or try the state." : f.q ? "No park matches all of those. Remove a filter, or try another name." : "No park matches all of those. Remove a filter."}</p>}
        {groups.map((g) => g.list.length > 0 && (
          <Fragment key={g.name}>
            {g.name && <h2 className="band">{g.name}</h2>}
            <ul className="results">{g.list.map(row)}</ul>
          </Fragment>
        ))}
        <SaveOffline slugs={parks.map((p) => p.slug)} />
      </section>
    </main>
  );
}

function Pick({ name, label, any, value, options, onChange }: { name: keyof Filters; label: string; any: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <label className={value ? "pick set" : "pick"}><span className="sr">{label}</span>
      <select name={name} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{any}</option>
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </label>
  );
}

/** Shown inside a link while its page is on the way, so a tap on weak signal does not look ignored. */
function Opening() { return useLinkStatus().pending ? <span className="opening" role="status"> Opening…</span> : null; }

/** "Tiger" reads as "tiger" inside a sentence; names like "Asiatic lion" keep their capital. */
const phrase = (label: string) => (/^(Asian|Asiatic|Himalayan|Great|Nilgiri|Hoolock|Hangul|Sangai)/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
