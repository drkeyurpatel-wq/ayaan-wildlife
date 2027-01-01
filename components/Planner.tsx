"use client";
import AlertNote from "./AlertNote";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MONTHS_LONG, monthList } from "@/lib/labels";
import { railOf } from "@/lib/labels";
import TripSwitch from "./trip/TripSwitch";
import { closureLabel, status } from "@/lib/season";
import type { Access, Gate, PartlyOpen, Slot } from "@/lib/types";

interface P {
  slug: string; name: string; short: string; state: string; lat: number; lng: number; forest_types: string[]; open_months: number[]; best_months: number[]; no_official_closure?: boolean; partly_open?: PartlyOpen;
  closed_period: string | null; weekly_closure: string | null; birding_months: number[]; types: string[]; slots: Slot[];
  window: string | null; booking_kind: "none" | "doubt" | "info" | "book"; booking_url: string | null; booking_note: string | null; gate: Gate | null; flagship: string[]; first_step?: string; stays: number; access?: Access["status"]; alert_stop?: boolean; access_note?: string; alert?: string; wet_kit?: string[];
}
const KEY = "wild-india-plan";
/** The month last chosen on the map or here. Kept until the app is closed. */
const MONTH = "wild-month";

export default function Planner({ parks }: { parks: P[] }) {
  const [slug, setSlug] = useState("");
  const [month, setMonth] = useState(1);
  const [focus, setFocus] = useState<"sightseeing" | "photography" | "birding">("sightseeing");
  const [packed, setPacked] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  const [trip, setTrip] = useState<string[]>([]); // the parks of a saved trip, by name

  useEffect(() => {
    setMonth(new Date().getMonth() + 1);
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (parks.some((p) => p.slug === s.slug)) setSlug(s.slug); if (s.month >= 1 && s.month <= 12) setMonth(s.month); if (["sightseeing", "photography", "birding"].includes(s.focus)) setFocus(s.focus); if (s.packed && typeof s.packed === "object") setPacked(s.packed);
    } catch {}
    const q = new URLSearchParams(window.location.search).get("park");
    if (q && parks.some((p) => p.slug === q)) {
      setSlug(q);
      try { const m = Number(sessionStorage.getItem(MONTH)); if (m >= 1 && m <= 12) setMonth(m); } catch {}
    }
    try {
      const stops = JSON.parse(localStorage.getItem("wild-india-trip") || "{}").trip?.stops;
      if (Array.isArray(stops)) setTrip(stops.map((s: { slug?: string }) => parks.find((p) => p.slug === s?.slug)?.short).filter((n) => n !== undefined));
    } catch {}
    // The choice is kept on the device from here on; leaving it in the address would undo later changes.
    // Next keeps its own notes in history.state, and needs them back for the Back button to work.
    if (q) window.history.replaceState(window.history.state, "", "/plan");
    setLoaded(true);
  }, [parks]);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(KEY, JSON.stringify({ slug, month, focus, packed })); } catch {}
  }, [slug, month, focus, packed, loaded]);

  const park = parks.find((p) => p.slug === slug);
  const list = useMemo(() => (park ? packing(park, month, focus) : []), [park, month, focus]);
  const st = park ? status({ ...park, alert: !!park.alert, alert_stop: park.alert_stop }, month) : null, closure = park ? closureLabel({ ...park, alert: !!park.alert }) : null, unsure = park?.access === "unclear";
  // Told not to go: nothing to book, so show the warning and not the steps.
  const halt = !!park?.alert_stop, usual = park ? status({ ...park, alert: false, alert_stop: false }, month) : null;
  // Some parks change their hours with the season. Show only the ones that apply.
  const seasonal = !!park?.slots.some((s) => s.in_months), slots = park?.slots.filter((s) => (s.in_months ? s.in_months.includes(month) : st !== "part")) ?? [];
  const untimed = seasonal && !slots.length && st !== "part" && st !== "closed" && st !== "off";
  const done = list.filter((i) => packed[i]).length;

  return (
    <main className="page planner">
      <TripSwitch here="one" />
      <h1>Plan a trip</h1>
      <p className="lede">Choose a park and a month. We tell you if it is a good month to go, what to book and when, and give you a packing list to tick off. Your plan is kept on this device.</p>
      {trip.length > 1 && <p className="your-trip"><b>Your trip:</b> {trip.slice(0, -1).join(", ")} and {trip[trip.length - 1]}. <Link href="/trip">Open your trip</Link></p>}
      <div className="plan-form">
        <label className="field"><span>Park</span>
          <select value={slug} onChange={(e) => setSlug(e.target.value)}>
            <option value="">Choose a park</option>
            {parks.map((p) => <option key={p.slug} value={p.slug}>{p.short}, {p.state}</option>)}
          </select>
        </label>
        <label className="field"><span>Month</span>
          <select value={month} onChange={(e) => { setMonth(+e.target.value); try { sessionStorage.setItem(MONTH, e.target.value); } catch {} }}>{MONTHS_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        </label>
        <label className="field"><span>I am going for</span>
          <select value={focus} onChange={(e) => setFocus(e.target.value as typeof focus)}>
            <option value="sightseeing">A relaxed holiday</option><option value="photography">Serious photography</option><option value="birding">Birding</option>
          </select>
        </label>
      </div>

      {!park ? <p className="empty">Choose a park to start your plan.</p> : (
        <div className="plan">
          <section className={`verdict s-${st}`}>
            <h2>{halt ? `Do not go to ${park.short} for now.` : st === "best" ? `${MONTHS_LONG[month - 1]} is one of the best months for ${park.short}.` : st === "open" ? `${park.short} is open in ${MONTHS_LONG[month - 1]}, though it is not the peak season.` : st === "part" ? `In ${MONTHS_LONG[month - 1]} only ${park.partly_open!.what} at ${park.short} can be visited.` : st === "closed" ? `${park.short} is closed in ${MONTHS_LONG[month - 1]}.` : st === "off" ? `${MONTHS_LONG[month - 1]} is off season at ${park.short}. We found no official closing date, so ask before you go.` : park.access === "unclear" ? `We could not confirm that ${park.short} lets visitors in.` : `We do not have season dates for ${park.short} yet.`}</h2>
            {halt && <p>{usual === "best" || usual === "open" ? usual === "best" ? `In most years ${MONTHS_LONG[month - 1]} is one of the best months here. ` : `In most years it is open in ${MONTHS_LONG[month - 1]}. ` : ""}Do not book anything yet. Read the warning below, and look here again before you plan.</p>}
            {park.access_note && <p><b>{park.access === "permission" ? "You need a permit." : "Ask before you travel."}</b> {park.access_note}</p>}
            {(park.open_months.length > 0 || park.best_months.length > 0 || !park.access || closure || park.weekly_closure) && <p>{park.best_months.length > 0 || !park.access ? `Best months${unsure ? ", if visitors are let in" : ""}: ${monthList(park.best_months)}. ` : ""}{!unsure && (park.open_months.length > 0 || !park.access) ? `${park.no_official_closure ? "Main season" : "Open"}: ${monthList(park.open_months)}.` : ""}{closure ? ` ${closure === "Good to know" ? "" : `${closure}: `}${stop(park.closed_period!)}` : ""}{park.weekly_closure ? ` Weekly closure: ${stop(park.weekly_closure)}` : ""}</p>}
            {focus === "birding" && park.birding_months.length > 0 && <p>{park.birding_months.includes(month) ? `${MONTHS_LONG[month - 1]} is a good month for birds here.` : `For birds, come in ${monthList(park.birding_months)}.`}</p>}
          </section>

          {park.alert && <AlertNote alert={park.alert} stop={park.alert_stop} />}

          {!halt && <section>
            <h2>What to do, in order</h2>
            <ol className="steps">
              <li><strong>{firstStep(park)}</strong> {park.window ? `${stop(park.window)} ` : ""}{park.booking_kind === "book" ? <><a href={park.booking_url!} target="_blank" rel="noopener">Open the booking site</a>. </> : park.booking_kind === "info" ? <><a href={park.booking_url!} target="_blank" rel="noopener">Visit the official site</a>. </> : park.booking_kind === "doubt" ? <><Link href={`/parks/${park.slug}#safari`} prefetch={false}>Read how to book safely</Link>. </> : ""}{park.booking_note || (park.booking_kind === "none" ? "We found no online booking; see the park guide for how to arrange entry." : "")}</li>
              <li><strong>{unsure ? "Once you have a clear yes, book travel." : "Then book travel."}</strong> {park.gate ? <>For {park.gate.name}: {railOf(park.gate) ? `train to ${railOf(park.gate)!.name}${km(railOf(park.gate)!.distance_km)}` : "no railway station found"}; {park.gate.nearest_airport?.name ? `fly to ${park.gate.nearest_airport.name}${km(park.gate.nearest_airport.distance_km)}` : "no airport found"}.</> : "We have no station or airport details for this place yet."}</li>
              <li><strong>Then a place to stay</strong>{park.stays ? <> near the gate you will use. <Link href={`/parks/${park.slug}#stay`} prefetch={false}>See places to stay</Link></> : ". We have none listed here yet, so look in the nearest town."}</li>
              <li><strong>Carry photo ID</strong>, the same one if you booked ahead. It is checked at the gate.</li>
            </ol>
            {slots.length > 0 && st !== "closed" && (<>
              <h3>Timings {seasonal ? `in ${MONTHS_LONG[month - 1]}` : ""}</h3>
              <ul className="lines">{slots.map((s, i) => <li key={i}><strong>{s.time || "Time not known"}</strong><span>{[s.name, s.months].filter(Boolean).join(", ")}</span></li>)}</ul>
            </>)}
            {untimed && <p className="note">No timings found for {MONTHS_LONG[month - 1]}. Ask the park before you travel.</p>}
          </section>}

          {!halt && <section>
            <h2>Packing list <span className="tally">{done} of {list.length} packed</span></h2>
            <ul className="pack">
              {list.map((item) => (
                <li key={item}><label><input type="checkbox" checked={!!packed[item]} onChange={(e) => setPacked({ ...packed, [item]: e.target.checked })} /><span>{item}</span></label></li>
              ))}
            </ul>
            <button className="btn quiet" onClick={() => setPacked({})}>Untick everything</button>
          </section>}
          <p className="row"><Link className="btn" href={`/parks/${park.slug}`} prefetch={false}>Open the full guide to {park.short}</Link>{halt ? <Link className="btn quiet" href="/" prefetch={false}>Choose another park</Link> : <Link className="btn quiet" href={`/trip?add=${park.slug}&month=${month}`} prefetch={false}>Add to a trip with other parks</Link>}</p>
        </div>
      )}
    </main>
  );
}

/** Ends a sentence once, whether or not the data already did. */
const stop = (t: string) => t.trim().replace(/[.\s]*$/, ".");
/** Not every park has a jeep safari: some are walked, and some are seen from a boat. */
function firstStep(p: P) {
  if (p.first_step) return p.first_step;
  if (p.access === "unclear") return "Ask the forest office if visitors are let in.";
  const how = (...t: string[]) => t.some((x) => p.types.includes(x));
  if (how("jeep", "canter", "bus", "elephant")) return p.booking_kind === "book" ? "Book the safari first." : "Arrange the safari first.";
  if (how("boat")) return "Arrange entry and the boat first.";
  return "Arrange entry first.";
}
const km = (d?: number | null) => (typeof d === "number" ? ` (${d} km)` : "");

function packing(p: P, month: number, focus: string): string[] {
  const f = new Set(p.forest_types);
  // Namdapha has snow peaks, but visitors stay in the warm valley. Dachigam's usual walk is in the valley too.
  const cold = p.lat > 20 && p.slug !== "namdapha" && (f.has("alpine") || f.has("montane_temperate")), high = cold && f.has("alpine") && p.slug !== "dachigam";
  // Winters are mild in the south, on the coast, and on the west coast up to Mumbai.
  const mild = p.lat < 18 || (p.lat < 20 && p.lng < 73.5) || f.has("coastal_marine"), hills = f.has("shola_grassland") && !cold;
  const jeep = p.types.includes("jeep") || p.types.includes("canter"), dry = f.has("desert") || f.has("salt_marsh") || f.has("thorn_scrub");
  const winter = [11, 12, 1, 2].includes(month), summer = [4, 5, 6].includes(month), rains = [6, 7, 8, 9].includes(month);
  const out = [p.booking_kind === "book" ? "Photo ID used for the booking, and a printout of the permit" : "Photo ID", "Clothes in dull colours: olive, khaki, brown or grey", "Refillable water bottle", "Cap or hat, and sunglasses", "Basic medicines and a small first-aid kit", "Cash: many park gates and guides do not take cards", "Power bank"];
  if (cold) out.push("Layers: thermal base, fleece and a windproof jacket", "Sturdy walking boots, already broken in");
  else if (winter && hills) out.push("Warm jacket: hill mornings are cold");
  else if (winter && !mild) out.push(`Warm jacket, gloves and a woollen cap: it is very cold at dawn${jeep ? ", above all in an open jeep" : ""}`);
  else if (winter && !(f.has("coastal_marine") && p.lat < 14)) out.push("Light jacket for early mornings");
  if (high) out.push("Sunscreen and lip balm for high altitude", "Ask a doctor about altitude sickness tablets");
  if (summer && !cold) out.push("Light cotton full sleeves, a scarf for dust, and oral rehydration salts");
  if (rains || f.has("tropical_wet_evergreen") || f.has("shola_grassland")) out.push("Rain jacket and a dry bag for electronics");
  if (rains && (f.has("tropical_wet_evergreen") || f.has("semi_evergreen") || f.has("shola_grassland") || f.has("moist_deciduous")) && !f.has("coastal_marine")) out.push("Leech socks");
  if (f.has("mangrove") || f.has("wetland") || f.has("coastal_marine")) out.push("Mosquito repellent", ...(p.wet_kit ?? ["Sandals that can get wet"]));
  if (dry) out.push("Scarf or buff against dust and sun", "Extra water: there is little shade");
  if (p.types.includes("walking")) out.push("Day pack and comfortable walking shoes");
  if (focus === "photography") out.push("Long lens (400 mm or more) and a second body if you have one", jeep ? "Bean bag: tripods rarely fit in a jeep" : "Light tripod or monopod", "Dust cover for the camera, blower and lens cloth", "Spare batteries and memory cards");
  if (focus === "birding") out.push("Binoculars (8x42 is a good all-round choice)", "A field guide or the Merlin bird app with the India pack downloaded", "Notebook for your checklist");
  if (focus === "sightseeing") out.push("Binoculars: even a small pair changes the trip");
  return out;
}
