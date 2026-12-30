"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ParkMap, { type Pin } from "./ParkMap";
import { ANIMALS, CHANCE, CHANCE_RANK, FOREST, MONTHS, MONTHS_LONG, TYPE } from "@/lib/labels";
import { FLYWAYS } from "@/lib/flyways";
import type { ParkIndex } from "@/lib/types";

export default function Explorer({ parks }: { parks: ParkIndex[] }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [forest, setForest] = useState("");
  const [animal, setAnimal] = useState("");
  const [type, setType] = useState("");
  const [month, setMonth] = useState(0);
  const [flyways, setFlyways] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("animal")) setAnimal(p.get("animal")!);
    if (p.get("birds")) setFlyways(true);
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const on = (e: MessageEvent) => { if (e.data?.type === "saved-all") setSaved(`Saved ${e.data.done} of ${e.data.total} park guides on this device.`); };
    navigator.serviceWorker.addEventListener("message", on);
    return () => navigator.serviceWorker.removeEventListener("message", on);
  }, []);

  const states = useMemo(() => [...new Set(parks.map((p) => p.state))].sort(), [parks]);
  const forests = useMemo(() => Object.keys(FOREST).filter((k) => parks.some((p) => p.forest_types.includes(k))), [parks]);
  const types = useMemo(() => Object.keys(TYPE).filter((k) => parks.some((p) => p.type === k)), [parks]);
  const animals = useMemo(() => ANIMALS.filter((a) => parks.some((p) => p.animals[a.key])), [parks]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return parks
      .filter((p) =>
        (!state || p.state === state) && (!forest || p.forest_types.includes(forest)) && (!type || p.type === type) &&
        (!animal || p.animals[animal]) &&
        (!needle || p.name.toLowerCase().includes(needle) || p.state.toLowerCase().includes(needle) || p.species.some((s) => s.toLowerCase().includes(needle))))
      .sort((a, b) => (animal ? CHANCE_RANK[b.animals[animal]] - CHANCE_RANK[a.animals[animal]] : 0) || rank(b, month) - rank(a, month) || a.name.localeCompare(b.name));
  }, [parks, q, state, forest, animal, type, month]);

  const pins: Pin[] = useMemo(() => shown.map((p) => ({
    slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, status: status(p, month),
    sub: `${p.state}. ${p.flagship.join(", ")}`,
  })), [shown, month]);

  const filtered = q || state || forest || animal || type;
  const clear = () => { setQ(""); setState(""); setForest(""); setAnimal(""); setType(""); };
  const saveAll = () => {
    if (!navigator.serviceWorker?.controller) { setSaved("Offline saving starts after the page has loaded once. Reload and try again."); return; }
    setSaved("Saving park guides…");
    navigator.serviceWorker.controller.postMessage({ type: "save-all", urls: parks.map((p) => `/parks/${p.slug}`) });
  };

  return (
    <main className="explorer">
      <section className="panel" aria-label="Find a park">
        <h1>Where do you want to go?</h1>
        <label className="field search">
          <span>Search a park, state, animal or bird</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “hornbill” or “Assam”" />
        </label>
        <div className="grid2">
          <label className="field"><span>I want to see</span>
            <select value={animal} onChange={(e) => setAnimal(e.target.value)}>
              <option value="">Any animal</option>
              {animals.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
            </select>
          </label>
          <label className="field"><span>State</span>
            <select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All of India</option>
              {states.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="field"><span>Kind of forest</span>
            <select value={forest} onChange={(e) => setForest(e.target.value)}>
              <option value="">Any landscape</option>
              {forests.map((f) => <option key={f} value={f}>{FOREST[f]}</option>)}
            </select>
          </label>
          <label className="field"><span>Kind of park</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Any</option>
              {types.map((t) => <option key={t} value={t}>{TYPE[t]}</option>)}
            </select>
          </label>
        </div>

        <div className="count" aria-live="polite">
          <strong>{shown.length}</strong> {shown.length === 1 ? "park" : "parks"}
          {animal ? `, best chances first` : month ? `, best in ${MONTHS_LONG[month - 1]} first` : ""}
          {filtered ? <button className="link" onClick={clear}>Clear filters</button> : null}
        </div>

        {shown.length === 0 ? (
          <p className="empty">No park matches all of those. Remove a filter, or search a different name.</p>
        ) : (
          <ul className="results">
            {shown.map((p) => {
              const st = status(p, month);
              return (
                <li key={p.slug} className={active === p.slug ? "on" : ""} onMouseEnter={() => setActive(p.slug)}>
                  <Link href={`/parks/${p.slug}`}>
                    <span className={`dot pin-${st}`} aria-hidden="true" />
                    <span className="r-main">
                      <span className="r-name">{p.name}</span>
                      <span className="r-sub">{p.state}{p.flagship.length ? `, known for ${p.flagship.slice(0, 3).join(", ").toLowerCase()}` : ""}</span>
                      {animal && <span className="r-tag">{CHANCE[p.animals[animal]]}</span>}
                      {!animal && month > 0 && <span className={`r-tag t-${st}`}>{st === "best" ? `Best time to go` : st === "open" ? "Open" : `Closed in ${MONTHS[month - 1]}`}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <div className="offline">
          <button className="btn ghost" onClick={saveAll}>Save all park guides for offline use</button>
          {saved && <p aria-live="polite">{saved}</p>}
        </div>
      </section>

      <section className="stage" aria-label="Map">
        <ParkMap pins={pins} month={month} flyways={flyways} active={active} onPick={setActive} />
        <div className="ribbon">
          <div className="months" role="group" aria-label="Month of your visit">
            <button className={month === 0 ? "on" : ""} onClick={() => setMonth(0)}>Any time</button>
            {MONTHS.map((m, i) => (
              <button key={m} className={month === i + 1 ? "on" : ""} aria-pressed={month === i + 1} onClick={() => setMonth(i + 1)}>{m}</button>
            ))}
          </div>
          <div className="legend">
            {month > 0 ? (<>
              <span><i className="dot pin-best" />Best time</span><span><i className="dot pin-open" />Open</span><span><i className="dot pin-closed" />Closed</span>
            </>) : <span>Pick a month to see which parks are open and at their best.</span>}
            <label className="toggle"><input type="checkbox" checked={flyways} onChange={(e) => setFlyways(e.target.checked)} />Bird migration routes</label>
          </div>
        </div>
        {flyways && (
          <aside className="flykey" aria-label="Migration routes">
            <h2>Migration routes{month ? ` in ${MONTHS_LONG[month - 1]}` : ""}</h2>
            <ul>
              {FLYWAYS.map((f) => {
                const on = month === 0 || f.months.includes(month);
                return <li key={f.key} className={on ? "" : "off"}><i style={{ background: f.colour }} /><div><strong>{f.name}</strong><p>{on ? f.about : "Not on the move this month."}</p></div></li>;
              })}
            </ul>
            <p className="fine">Routes are indicative, drawn from published flyway descriptions.</p>
          </aside>
        )}
      </section>
    </main>
  );
}

function status(p: ParkIndex, month: number): Pin["status"] {
  if (!month) return "any";
  if (p.best_months.includes(month)) return "best";
  if (p.open_months.length === 0 || p.open_months.includes(month)) return "open";
  return "closed";
}
const rank = (p: ParkIndex, month: number) => ({ best: 2, open: 1, any: 0, closed: -1 }[status(p, month)]);
