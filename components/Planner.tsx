"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MONTHS_LONG, monthList } from "@/lib/labels";
import type { Gate, Slot } from "@/lib/types";

interface P {
  slug: string; name: string; state: string; forest_types: string[]; open_months: number[]; best_months: number[];
  closed_period: string | null; weekly_closure: string | null; birding_months: number[]; types: string[]; slots: Slot[];
  window: string | null; booking_url: string | null; booking_note: string | null; gate: Gate | null; flagship: string[];
}
const KEY = "wild-india-plan";

export default function Planner({ parks }: { parks: P[] }) {
  const [slug, setSlug] = useState("");
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [focus, setFocus] = useState<"sightseeing" | "photography" | "birding">("sightseeing");
  const [packed, setPacked] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (s.slug) setSlug(s.slug); if (s.month) setMonth(s.month); if (s.focus) setFocus(s.focus); if (s.packed) setPacked(s.packed);
    } catch {}
    const q = new URLSearchParams(window.location.search).get("park");
    if (q) setSlug(q);
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem(KEY, JSON.stringify({ slug, month, focus, packed })); }, [slug, month, focus, packed, loaded]);

  const park = parks.find((p) => p.slug === slug);
  const list = useMemo(() => (park ? packing(park, month, focus) : []), [park, month, focus]);
  const st = !park ? null : park.best_months.includes(month) ? "best" : park.open_months.length === 0 ? "unknown" : park.open_months.includes(month) ? "open" : "closed";
  const done = list.filter((i) => packed[i]).length;

  return (
    <main className="page planner">
      <h1>Plan a trip</h1>
      <p className="lede">Choose a park and a month. You get a go or no-go for the season, what to book and when, and a packing list you can tick off. Your plan is kept on this device.</p>
      <div className="plan-form">
        <label className="field"><span>Park</span>
          <select value={slug} onChange={(e) => setSlug(e.target.value)}>
            <option value="">Choose a park</option>
            {parks.map((p) => <option key={p.slug} value={p.slug}>{p.name}, {p.state}</option>)}
          </select>
        </label>
        <label className="field"><span>Month</span>
          <select value={month} onChange={(e) => setMonth(+e.target.value)}>{MONTHS_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        </label>
        <label className="field"><span>I am going for</span>
          <select value={focus} onChange={(e) => setFocus(e.target.value as typeof focus)}>
            <option value="sightseeing">A relaxed holiday</option><option value="photography">Serious photography</option><option value="birding">Birding</option>
          </select>
        </label>
      </div>

      {!park ? <p className="empty">Choose a park to start your plan.</p> : (
        <div className="plan">
          <section className={`verdict v-${st}`}>
            <h2>{st === "best" ? `${MONTHS_LONG[month - 1]} is one of the best months for ${park.name}.` : st === "open" ? `${park.name} is open in ${MONTHS_LONG[month - 1]}, though it is not the peak season.` : st === "closed" ? `${park.name} is closed in ${MONTHS_LONG[month - 1]}.` : `We do not have season dates for ${park.name} yet.`}</h2>
            <p>Best months: {monthList(park.best_months)}. Open: {monthList(park.open_months)}.{park.closed_period ? ` Closed: ${park.closed_period}.` : ""}{park.weekly_closure ? ` Weekly closure: ${park.weekly_closure}.` : ""}</p>
            {focus === "birding" && park.birding_months.length > 0 && <p>{park.birding_months.includes(month) ? "Good month for birds: the winter visitors are in." : `For birds, come in ${monthList(park.birding_months)}.`}</p>}
          </section>

          <section>
            <h2>What to do, in order</h2>
            <ol className="steps">
              <li><strong>Book the safari first.</strong> {park.window ? `${park.window}. ` : "Popular zones sell out weeks ahead. "}{park.booking_url ? <a href={park.booking_url} target="_blank" rel="noopener">Open the booking site</a> : "This park has no online booking that we could find; see the park guide for how to arrange entry."}{park.booking_note ? ` ${park.booking_note}` : ""}</li>
              <li><strong>Then book travel.</strong> {park.gate ? <>For {park.gate.name}: {park.gate.nearest_railway?.name ? `train to ${park.gate.nearest_railway.name}${km(park.gate.nearest_railway.distance_km)}` : "no railway station found"}; {park.gate.nearest_airport?.name ? `fly to ${park.gate.nearest_airport.name}${km(park.gate.nearest_airport.distance_km)}` : "no airport found"}.</> : "See the park guide for stations and airports."}</li>
              <li><strong>Then a place to stay</strong> near the gate your safari leaves from. <Link href={`/parks/${park.slug}#stay`}>See places to stay</Link></li>
              <li><strong>Carry the same photo ID</strong> you used for the booking. It is checked at the gate.</li>
            </ol>
            {park.slots.length > 0 && <p className="note">Safari slots: {park.slots.map((s) => `${s.name ?? ""} ${s.time ?? ""}`.trim()).join("; ")}.</p>}
          </section>

          <section>
            <h2>Packing list <span className="tally">{done} of {list.length} packed</span></h2>
            <ul className="pack">
              {list.map((item) => (
                <li key={item}><label><input type="checkbox" checked={!!packed[item]} onChange={(e) => setPacked({ ...packed, [item]: e.target.checked })} /><span>{item}</span></label></li>
              ))}
            </ul>
            <button className="btn ghost" onClick={() => setPacked({})}>Untick everything</button>
          </section>
          <p><Link className="btn" href={`/parks/${park.slug}`}>Open the full guide to {park.name}</Link></p>
        </div>
      )}
    </main>
  );
}

const km = (d?: number | null) => (typeof d === "number" ? ` (${d} km)` : "");

function packing(p: P, month: number, focus: string): string[] {
  const f = new Set(p.forest_types);
  const cold = f.has("alpine") || f.has("montane_temperate");
  const winter = [11, 12, 1, 2].includes(month), summer = [4, 5, 6].includes(month), rains = [6, 7, 8, 9].includes(month);
  const out = ["Photo ID used for the booking, and a printout of the permit", "Clothes in dull colours: olive, khaki, brown or grey", "Refillable water bottle", "Cap or hat, and sunglasses", "Basic medicines and a small first-aid kit", "Cash: many park gates and guides do not take cards", "Power bank"];
  if (cold) out.push("Layers: thermal base, fleece and a windproof jacket", "Sturdy walking boots, already broken in", "Sunscreen and lip balm for high altitude", "Ask a doctor about altitude sickness tablets");
  else if (winter) out.push("Warm jacket, gloves and a woollen cap: open jeeps are very cold at dawn");
  if (summer && !cold) out.push("Light cotton full sleeves, a scarf for dust, and oral rehydration salts");
  if (rains || f.has("tropical_wet_evergreen") || f.has("shola_grassland")) out.push("Rain jacket and a dry bag for electronics", "Leech socks");
  if (f.has("mangrove") || f.has("wetland") || f.has("coastal_marine")) out.push("Mosquito repellent", "Sandals that can get wet");
  if (f.has("desert") || f.has("salt_marsh") || f.has("thorn_scrub")) out.push("Scarf or buff against dust and sun", "Extra water: there is little shade");
  if (f.has("coastal_marine")) out.push("Swimwear and reef-safe sunscreen");
  if (p.types.includes("walking")) out.push("Day pack and comfortable walking shoes");
  if (focus === "photography") out.push("Long lens (400 mm or more) and a second body if you have one", "Bean bag: tripods rarely fit in a jeep", "Dust cover for the camera, blower and lens cloth", "Spare batteries and memory cards");
  if (focus === "birding") out.push("Binoculars (8x42 is a good all-round choice)", "A field guide or the Merlin bird app with the India pack downloaded", "Notebook for your checklist");
  if (focus === "sightseeing") out.push("Binoculars: even a small pair changes the trip");
  return out;
}
