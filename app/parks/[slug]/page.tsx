import Link from "next/link";
import { notFound } from "next/navigation";
import GateMap from "@/components/GateMap";
import { CHANCE, FOREST, MONTHS, TYPE, monthList, rupees } from "@/lib/labels";
import { allParks, getPark } from "@/lib/parks";
import type { Gate, Station, Stay } from "@/lib/types";

export function generateStaticParams() { return allParks().map((p) => ({ slug: p.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = getPark((await params).slug);
  return p ? { title: p.name, description: p.summary } : {};
}

export default async function ParkPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = getPark((await params).slug);
  if (!p) notFound();
  const gates = p.gates.filter((g) => typeof g.lat === "number" && typeof g.lng === "number") as (Gate & { lat: number; lng: number })[];
  const sources = [...new Set([...p.safari.sources, ...p.season.sources, ...p.birds.sources, ...p.stays.sources])];
  const book = p.safari.booking;

  return (
    <main className="park">
      <header className="park-head">
        <p className="crumbs"><Link href="/">Map</Link> / {p.state}</p>
        <h1>{p.name}</h1>
        <p className="lede">{p.summary}</p>
        <dl className="facts">
          <div><dt>Kind</dt><dd>{TYPE[p.type] ?? p.type}</dd></div>
          <div><dt>State</dt><dd>{p.state}{p.districts.length ? ` (${p.districts.join(", ")})` : ""}</dd></div>
          {p.area_sq_km ? <div><dt>Area</dt><dd>{p.area_sq_km.toLocaleString("en-IN")} sq km</dd></div> : null}
          {p.established ? <div><dt>Protected since</dt><dd>{p.established}</dd></div> : null}
          <div><dt>Landscape</dt><dd>{p.forest_types.map((f) => FOREST[f] ?? f).join(", ") || "Not recorded"}</dd></div>
        </dl>
        {p.designations.length > 0 && <ul className="tags">{p.designations.map((d) => <li key={d}>{d}</li>)}</ul>}
      </header>

      <nav className="jump" aria-label="On this page">
        <a href="#when">When to go</a><a href="#animals">Animals</a><a href="#birds">Birds</a><a href="#reach">Getting there</a><a href="#safari">Safari and booking</a><a href="#stay">Where to stay</a>
      </nav>

      <section id="when">
        <h2>When to go</h2>
        <div className="year" role="img" aria-label={`Open ${monthList(p.season.open_months)}. Best ${monthList(p.season.best_months)}.`}>
          {MONTHS.map((m, i) => {
            const n = i + 1;
            const st = p.season.best_months.includes(n) ? "best" : p.season.open_months.includes(n) ? "open" : p.season.open_months.length ? "closed" : "unknown";
            return <div key={m} className={`m m-${st}`}><span>{m}</span></div>;
          })}
        </div>
        <p className="key"><span><i className="sw m-best" />Best months</span><span><i className="sw m-open" />Open</span><span><i className="sw m-closed" />Closed</span></p>
        <dl className="rows">
          <div><dt>Best months</dt><dd>{monthList(p.season.best_months)}</dd></div>
          <div><dt>Open</dt><dd>{monthList(p.season.open_months)}</dd></div>
          {p.season.closed_period && <div><dt>Closed</dt><dd>{p.season.closed_period}</dd></div>}
          {p.season.weekly_closure && <div><dt>Weekly closure</dt><dd>{p.season.weekly_closure}</dd></div>}
        </dl>
        <p><Link className="btn ghost" href={`/plan?park=${p.slug}`}>Plan a trip here</Link></p>
      </section>

      <section id="animals">
        <h2>Animals</h2>
        {p.forest_notes && <p className="note">{p.forest_notes}</p>}
        {p.mammals.length ? (
          <table className="tbl">
            <thead><tr><th>Animal</th><th>Chance of seeing it</th><th>Status</th></tr></thead>
            <tbody>{p.mammals.map((m) => (
              <tr key={m.name}><td>{m.name}{m.scientific && <em>{m.scientific}</em>}</td>
                <td>{m.sighting_chance ? <span className={`chance c-${m.sighting_chance}`}>{CHANCE[m.sighting_chance]}</span> : "—"}</td>
                <td>{iucn(m.iucn)}</td></tr>))}</tbody>
          </table>
        ) : <p className="note">No animal list yet for this park.</p>}
        {p.reptiles_and_others.length > 0 && <p><strong>Also here:</strong> {p.reptiles_and_others.join(", ")}.</p>}
      </section>

      <section id="birds">
        <h2>Birds</h2>
        <dl className="rows">
          {p.birds.species_count ? <div><dt>Species recorded</dt><dd>About {p.birds.species_count}</dd></div> : null}
          <div><dt>Best birding</dt><dd>{monthList(p.birds.best_birding_months)}</dd></div>
        </dl>
        {p.birds.migratory.length > 0 && (<>
          <h3>Visitors, and the months they are here</h3>
          <div className="scroll">
            <table className="cal">
              <thead><tr><th>Bird</th>{MONTHS.map((m) => <th key={m} title={m}>{m[0]}</th>)}<th>Comes from</th></tr></thead>
              <tbody>{p.birds.migratory.map((b) => (
                <tr key={b.name}><td>{b.name}{b.scientific && <em>{b.scientific}</em>}</td>
                  {MONTHS.map((_, i) => <td key={i} className={b.months_present?.includes(i + 1) ? "here" : ""} aria-label={b.months_present?.includes(i + 1) ? `Here in ${MONTHS[i]}` : undefined} />)}
                  <td className="from">{b.comes_from || "—"}{b.flyway ? <small>{b.flyway}</small> : null}</td></tr>))}</tbody>
            </table>
          </div>
          <p><Link href="/?birds=1">See the migration routes on the map</Link></p>
        </>)}
        {p.birds.resident.length > 0 && (<>
          <h3>Here all year</h3>
          <ul className="cols">{p.birds.resident.map((b) => <li key={b.name}>{b.name}{b.scientific && <em>{b.scientific}</em>}</li>)}</ul>
        </>)}
      </section>

      <section id="reach">
        <h2>Getting there</h2>
        {gates.length > 0 && <GateMap center={[p.center.lat, p.center.lng]} gates={gates.map((g) => ({ name: g.name, lat: g.lat, lng: g.lng }))} />}
        {p.gates.length ? (
          <div className="gates">{p.gates.map((g) => (
            <article key={g.name}>
              <h3>{g.name}</h3>
              {g.zones?.length ? <p className="note">Zones: {g.zones.join(", ")}</p> : null}
              <dl className="rows">
                <div><dt>Railway station</dt><dd>{station(g.nearest_railway)}{g.major_railway?.name ? <><br />Bigger station: {station(g.major_railway)}</> : null}</dd></div>
                <div><dt>Airport</dt><dd>{station(g.nearest_airport)}</dd></div>
                <div><dt>Highway</dt><dd>{g.highway || "Not found"}</dd></div>
                {g.nearest_town && <div><dt>Nearest town</dt><dd>{g.nearest_town}</dd></div>}
              </dl>
              {typeof g.lat === "number" && typeof g.lng === "number" && <a href={`https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`} rel="noopener" target="_blank">Directions to this gate</a>}
            </article>))}</div>
        ) : <p className="note">Gate details not found yet.</p>}
      </section>

      <section id="safari">
        <h2>Safari and booking</h2>
        <div className="book">
          {book.official_url ? (<>
            <a className="btn" href={book.official_url} rel="noopener" target="_blank">{isGov(book.official_url) ? "Book on the government site" : "Open the booking site"}</a>
            <p>{book.authority ? `Run by ${book.authority}. ` : ""}<span className="url">{host(book.official_url)}</span></p>
            {!isGov(book.official_url) && <p className="note">This is not a .gov.in address. We believe the park or forest department runs it, but call the park office before you pay.</p>}
          </>) : <p><strong>No official online booking found.</strong></p>}
          {book.note && <p>{book.note}</p>}
          {p.safari.advance_booking_window && <p><strong>How far ahead:</strong> {p.safari.advance_booking_window}</p>}
        </div>
        {p.safari.types.length > 0 && <p><strong>Ways to go in:</strong> {p.safari.types.join(", ")}</p>}
        {p.safari.slots.length > 0 && (<>
          <h3>Timings</h3>
          <table className="tbl"><thead><tr><th>Slot</th><th>Time</th><th>When</th></tr></thead>
            <tbody>{p.safari.slots.map((s, i) => <tr key={i}><td>{s.name || "—"}</td><td>{s.time || "—"}</td><td>{s.months || ""}{s.note ? <small>{s.note}</small> : null}</td></tr>)}</tbody></table>
        </>)}
        {p.safari.prices.length > 0 && (<>
          <h3>Prices</h3>
          <div className="scroll"><table className="tbl"><thead><tr><th>What</th><th>Indian visitors</th><th>Foreign visitors</th></tr></thead>
            <tbody>{p.safari.prices.map((s, i) => <tr key={i}><td>{s.item || "—"}{s.note ? <small>{s.note}</small> : null}{s.as_of ? <small>As of {s.as_of}</small> : null}</td><td>{rupees(s.indian_inr)}</td><td>{rupees(s.foreigner_inr)}</td></tr>)}</tbody></table></div>
        </>)}
        {p.safari.extra_costs && <p><strong>Extra costs:</strong> {p.safari.extra_costs}</p>}
        <p className="verified">Timings and prices change every season. {p.safari.last_verified ? `Checked against the official page on ${fmt(p.safari.last_verified)}. ` : `Collected from web searches${p.safari.collected_on ? ` on ${fmt(p.safari.collected_on)}` : ""} and not yet checked against the official page. `}Confirm timings, prices and phone numbers before you travel or pay.</p>
        {p.rules.length > 0 && (<><h3>Park rules</h3><ul className="rules">{p.rules.map((r) => <li key={r}>{r}</li>)}</ul></>)}
      </section>

      <section id="stay">
        <h2>Where to stay</h2>
        <p className="note">Call the property to reserve. This guide takes no commission and has no booking links.</p>
        <div className="stays">
          <StayGroup title="Top-end lodges" list={p.stays.premium} />
          <StayGroup title="Good value" list={p.stays.budget} />
          <StayGroup title="Homestays and government rest houses" list={p.stays.homestay_or_government} />
        </div>
      </section>

      <section className="small">
        {p.confidence_notes && (<><h2>What we could not confirm</h2><p>{p.confidence_notes}</p></>)}
        {sources.length > 0 && (<><h2>Sources</h2><ul className="sources">{sources.map((s) => <li key={s}><a href={s} rel="noopener nofollow" target="_blank">{host(s)}</a></li>)}</ul></>)}
      </section>
    </main>
  );
}

const isGov = (u: string) => /\.(gov|nic)\.in$/.test(new URL(u).hostname);

function StayGroup({ title, list }: { title: string; list: Stay[] }) {
  return (
    <div>
      <h3>{title}</h3>
      {list.length === 0 ? <p className="note">None found yet.</p> : (
        <ul>{list.map((s) => (
          <li key={s.name}><strong>{s.name}</strong>
            {s.note && <span>{s.note}</span>}
            {s.address && <span>{s.address}</span>}
            {s.phone && <a href={`tel:${s.phone.split(/[,/]/)[0].replace(/[^+\d]/g, "")}`}>{s.phone}</a>}
          </li>))}</ul>)}
    </div>
  );
}

const station = (s?: Station | null) => !s?.name ? "Not found" : `${s.name}${s.code || s.iata ? ` (${s.code || s.iata})` : ""}${typeof s.distance_km === "number" ? `, ${s.distance_km} km` : ""}`;
const IUCN: Record<string, string> = { CR: "Critically endangered", EN: "Endangered", VU: "Vulnerable", NT: "Near threatened", LC: "Least concern", DD: "Data deficient" };
const iucn = (c?: string | null) => (c ? IUCN[c] ?? c : "—");
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const fmt = (d: string) => { const t = new Date(d); return isNaN(+t) ? d : t.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }); };
