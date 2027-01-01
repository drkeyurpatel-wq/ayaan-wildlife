import AlertNote from "@/components/AlertNote";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import GateMap from "@/components/GateMap";
import Shots, { Rows } from "@/components/Shots";
import ThisMonth from "@/components/ThisMonth";
import Track from "@/components/Track";
import { CHANCE, FOREST, MONTHS, TYPE, monthList, railOf, rupees } from "@/lib/labels";
import { allParks, getPark, photoOf, shortOf, trackOf } from "@/lib/parks";
import { bookingKind, isGov, isWeb } from "@/lib/booking";
import { STATUS_LABEL, closureLabel, keyFor, status } from "@/lib/season";
import { GALLERY, shotsFor } from "@/lib/gallery";
import { src, srcSet } from "@/lib/sizes";
import { EMAIL, SITE, canWrite, reportPark } from "@/lib/site";
import { checklist } from "@/lib/wildlife";
import type { Animal, Gate, Migrant, Park, Station, Stay } from "@/lib/types";

export const dynamicParams = false;
export function generateStaticParams() { return allParks().map((p) => ({ slug: p.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = getPark((await params).slug);
  if (!p) return {};
  const photo = photoOf(p.slug), title = `${shortOf(p)}, ${p.state}: ${p.access?.status === "no_visits" ? "not open to visitors" : p.access?.status === "unclear" ? "what we know about visiting" : "when to go and how to book"}`;
  return {
    title, description: p.summary, alternates: { canonical: `/parks/${p.slug}` },
    openGraph: { type: "website", siteName: "Wild India", url: `/parks/${p.slug}`, title, description: p.summary, images: photo ? [{ url: `/photos/${photo.file}.webp`, width: photo.width, height: photo.height, alt: photo.alt }] : [{ url: "/og.png", width: 1200, height: 630 }] },
  };
}

export default async function ParkPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = getPark((await params).slug);
  if (!p) notFound();
  const short = shortOf(p), track = trackOf(p), photo = photoOf(p.slug), shots = shotsFor(p.slug, photo?.file), all = GALLERY.find((x) => x.slug === p.slug)?.photos.length ?? 0;
  const gates = p.gates.map((g, i) => ({ ...g, n: i + 1 })).filter((g) => typeof g.lat === "number" && typeof g.lng === "number") as (Gate & { n: number; lat: number; lng: number })[];
  const season = { ...p.season, access: p.access?.status, alert: !!p.alert, alert_stop: false }, seasons = MONTHS.map((_, i) => status(season, i + 1)), closure = closureLabel(season);
  const rules = tigerReserve(p) && !p.rules.some((r) => /\bphones?\b/i.test(r)) ? [...p.rules, PHONES] : p.rules;
  const sources = [...new Set([...p.safari.sources, ...p.season.sources, ...p.birds.sources, ...p.stays.sources])].filter(isWeb);
  const book = p.safari.booking, bookUrl = isWeb(book.official_url) ? book.official_url! : null, kind = bookingKind(book);
  const g0 = p.gates[0];
  // Closed and little-known places have short guides: a section with nothing in it is left out.
  const way = p.access, closed = way?.status === "no_visits", dated = p.season.open_months.length > 0 || p.season.best_months.length > 0;
  const strip = !way || (way.status === "permission" && dated);
  const beasts = p.mammals.length > 0 || p.reptiles_and_others.length > 0 || !way;
  const has = { when: !closed && (strip || dated || !!closure || !!p.season.weekly_closure), safari: !closed && (!way || !!bookUrl || !!book.authority || p.safari.slots.length > 0 || p.safari.prices.length > 0), reach: p.gates.length > 0 || !way, animals: beasts || p.forest_types.length > 0, birds: !!p.birds.species_count || p.birds.resident.length > 0 || p.birds.migratory.length > 0 || !way };
  const allStays = [...p.stays.premium, ...p.stays.budget, ...p.stays.homestay_or_government], stays = allStays.length;
  const listed = !closed && !!checklist().parks[p.slug];
  const tick = !listed ? null : <p><Link className="go" href={`/checklist?park=${p.slug}`} prefetch={false}>Tick what you see here</Link></p>;
  const about = { "@context": "https://schema.org", "@type": "TouristAttraction", name: p.name, description: p.summary, url: `${SITE}/parks/${p.slug}`, geo: { "@type": "GeoCoordinates", latitude: p.center.lat, longitude: p.center.lng }, address: { "@type": "PostalAddress", addressRegion: p.state, addressCountry: "IN" } };

  return (
    <main className="park">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about).replace(/</g, "\\u003c") }} />
      <header className={photo ? "hero has-photo" : "hero"}>
        <div className="hero-text">
          <p className="crumbs"><Link href={`/?state=${encodeURIComponent(p.state)}`}>{p.state}</Link></p>
          <h1>{short}</h1>
          {p.name !== short && <p className="full">{p.name}</p>}
          <p className="lede">{p.summary}</p>
        </div>
        {photo ? (
          <figure>
            <img src={src(photo.file)} srcSet={srcSet(photo.file, photo.width)} sizes="(max-width: 860px) 100vw, 50vw" width={photo.width} height={photo.height} alt={photo.alt} style={{ objectPosition: photo.focus }} fetchPriority="high" />
            <figcaption>{photo.source ? <a href={photo.source} rel="noopener" target="_blank">Photo: {photo.credit}</a> : <>Photo: {photo.credit}</>}{photo.license && <>, {photo.license_url ? <a href={photo.license_url} rel="noopener license" target="_blank">{photo.license}</a> : photo.license}</>}</figcaption>
          </figure>
        ) : <div className="trail" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((i) => <Track key={i} kind={track} />)}</div>}
      </header>

      {way && <p className="alert"><strong>{closed ? "Not open to visitors." : way.status === "permission" ? "You need a permit." : "We could not confirm that visitors are let in."}</strong> {way.note}</p>}
      {p.alert && <AlertNote alert={p.alert} stop={p.alert_stop} />}
      {p.high_m && <p className="alert"><strong>The air is thin here.</strong> Visitors go up to about {p.high_m.toLocaleString("en-IN")} metres. Spend two nights lower down first and go up slowly. Ask a doctor before you bring small children, older people or anyone with a heart or lung illness. If someone gets a bad headache, feels sick or cannot catch their breath, go down at once.</p>}
      <dl className="quick">
        <div><dt>Right now</dt><dd><ThisMonth season={{ open_months: p.season.open_months, best_months: p.season.best_months, no_official_closure: p.season.no_official_closure, partly_open: p.season.partly_open, access: way?.status, alert: !!p.alert, alert_stop: p.alert_stop, closed_dates: p.season.closed_dates }} /></dd></div>
        {p.flagship_species.length > 0 && <div><dt>Known for</dt><dd>{p.flagship_species.slice(0, 3).map((s) => s.replace(/\s*\([^)]*\)/g, "")).join(", ")}</dd></div>}
        {(!way || (g0 && railOf(g0)?.name)) && <div><dt>Nearest station</dt><dd>{station(g0 && railOf(g0))}</dd></div>}
        {(!way || g0?.nearest_airport?.name) && <div><dt>Nearest airport</dt><dd>{station(g0?.nearest_airport)}</dd></div>}
        {!g0 && way && p.districts.length > 0 && <div><dt>{p.districts.length === 1 ? "District" : "Districts"}</dt><dd>{p.districts.join(", ")}</dd></div>}
      </dl>
      {!closed && p.alert_stop ? <p className="row actions">
        <Link className="btn" href="/">Choose another park</Link>
        {listed && <Link className="btn quiet" href={`/checklist?park=${p.slug}`}>Tick list</Link>}
      </p> : !closed && <p className="row actions">
        {!has.safari ? null : kind === "book" && way?.status !== "unclear" ? <a className="btn" href={bookUrl!} rel="noopener" target="_blank">{isGov(bookUrl!) ? "Book on the government site" : "Open the booking site"}</a> : <a className="btn" href="#safari">{way?.status === "unclear" ? "See who to ask" : kind === "doubt" ? "See how to book" : "See how to arrange entry"}</a>}
        {way?.status !== "unclear" && <Link className="btn quiet" href={`/plan?park=${p.slug}`}>Plan a trip here</Link>}
        {listed && <Link className="btn quiet" href={`/checklist?park=${p.slug}`}>Tick list</Link>}
      </p>}

      <nav className="jump" aria-label="On this page">
        {has.when && <a href="#when">When</a>}{has.safari && <a href="#safari">{way ? "Visiting" : "Safari"}</a>}{has.reach && <a href="#reach">Getting there</a>}{has.animals && <a href="#animals">{beasts ? "Animals" : "Landscape"}</a>}{shots.length > 0 && <a href="#photos">Photos</a>}{has.birds && <a href="#birds">Birds</a>}{stays > 0 && <a href="#stay">Stays</a>}
      </nav>

      {has.when && <section id="when">
        <h2>When to go</h2>
        {strip && <><ol className="year">
          {MONTHS.map((m, i) => <li key={m} className={`s-${seasons[i]}`}>{m}<span className="sr">: {STATUS_LABEL[seasons[i]].toLowerCase()}</span></li>)}
        </ol>
        <p className="key" aria-hidden="true">{keyFor(seasons).map(([s, l]) => <span key={s}><i className={`dot s-${s}`} />{l}</span>)}</p></>}
        <dl className="rows">
          {strip && <div><dt>{p.season.no_official_closure ? "Main season" : "Open"}</dt><dd>{monthList(p.season.open_months)}</dd></div>}
          {!strip && p.season.best_months.length > 0 && <div><dt>Best months</dt><dd>{monthList(p.season.best_months)}, if visitors are let in</dd></div>}
          {p.season.partly_open && <div><dt>Partly open</dt><dd>{monthList(p.season.partly_open.months)}: only {p.season.partly_open.what.replace(/,$/, "")}</dd></div>}
          {closure && <div><dt>{closure}</dt><dd>{p.season.closed_period}</dd></div>}
          {p.season.weekly_closure && <div><dt>Weekly closure</dt><dd>{p.season.weekly_closure}</dd></div>}
        </dl>
      </section>}

      {has.safari && <section id="safari">
        <h2>{way ? "Visiting" : "Safari and booking"}</h2>
        <p className="check">{p.safari.last_verified ? `Checked against the official page on ${fmt(p.safari.last_verified)}. ` : p.safari.compared_on ? `Partly checked against official pages on ${fmt(p.safari.compared_on)}. Some details could not be confirmed. ` : `Collected from web searches${p.safari.collected_on ? ` on ${fmt(p.safari.collected_on)}` : ""} and not yet checked against the official page. `}Confirm timings, prices and phone numbers before you travel or pay.{canWrite && <> <a href={reportPark(shortOf(p), p.slug)}>Tell us if something has changed</a>.</>}</p>
        <dl className="rows">
          <div><dt>{kind === "info" ? "Official site" : "Where to book"}</dt><dd>
            {bookUrl ? <><a href={bookUrl} rel="noopener" target="_blank">{host(bookUrl)}</a>{book.authority && kind !== "doubt" ? `, run by ${book.authority}` : ""}{!isGov(bookUrl) && <small>This is not a .gov.in address. {book.confirmed_official ? "We believe the park or its forest department runs it" : "We could not confirm who runs it"}, {officePhone(p) ? "so call the park office before you pay." : "and we found no phone number for the park office. Ask your hotel or the office itself before you pay."}</small>}</> : saysNone(book.note) ? book.note : "No official online booking found."}
            {book.note && !(kind === "none" && saysNone(book.note)) && <small>{book.note}</small>}
          </dd></div>
          {book.authority && (kind === "doubt" || kind === "none") && <div><dt>Park authority</dt><dd>{book.authority}</dd></div>}
          {p.safari.advance_booking_window && <div><dt>How far ahead</dt><dd>{p.safari.advance_booking_window}</dd></div>}
          {p.safari.types.length > 0 && <div><dt>Ways to go in</dt><dd>{p.safari.types.map((t) => t.replace(/^e_/, "e-").replace(/_/g, " ")).join(", ")}</dd></div>}
          {p.safari.extra_costs && <div><dt>Extra costs</dt><dd>{p.safari.extra_costs}</dd></div>}
        </dl>
        <div className="two">
          {p.safari.slots.length > 0 && <div><h3>Timings</h3><ul className="lines">{p.safari.slots.map((s, i) => <li key={i}><strong>{s.time || "Time not known"}</strong><span>{[s.name, s.months].filter(Boolean).join(", ")}{s.note ? <small>{s.note}</small> : null}</span></li>)}</ul></div>}
          {rules.length > 0 && <div><h3>Park rules</h3><ul className="rules">{rules.map((r) => <li key={r}>{r}</li>)}</ul></div>}
        </div>
        {p.safari.prices.length > 0 && (<>
          <h3>Prices</h3>
          <div className="scroll prices"><table role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">What</th><th role="columnheader" scope="col">Indian visitors</th><th role="columnheader" scope="col">Foreign visitors</th></tr></thead>
            <tbody role="rowgroup">{p.safari.prices.map((s, i) => <tr key={i} role="row"><th role="rowheader" scope="row">{s.item || "Not named"}{s.note ? <small>{s.note}</small> : null}{s.as_of ? <small>{asOf(s.as_of)}</small> : null}</th><td role="cell" data-who="Indian visitors">{rupees(s.indian_inr)}</td><td role="cell" data-who="Foreign visitors">{rupees(s.foreigner_inr)}</td></tr>)}</tbody></table></div>
        </>)}
      </section>}

      {has.reach && <section id="reach">
        <h2>Getting there</h2>
        {p.last_part && <p><strong>The last part:</strong> {p.last_part}</p>}
        {gates.length > 0 && <GateMap park={shortOf(p)} center={[p.center.lat, p.center.lng]} gates={gates.map((g) => ({ n: g.n, name: g.name, lat: g.lat, lng: g.lng }))} />}
        {gates.length > 0 && <p className="note">The numbers match the gates below. Their places are approximate and can be a kilometre off, so ask the park office where to report. If you see a dark dot, it marks the middle of the park.</p>}
        {p.gates.length ? (
          <div className="gates">{p.gates.map((g, i) => (
            <article key={g.name} id={`gate-${i + 1}`}>
              <h3>{typeof g.lat === "number" && typeof g.lng === "number" && <span className="spot gate" aria-hidden="true">{i + 1}</span>}{g.name}</h3>
              {g.zones?.length ? <p className="note">For {g.zones.join(", ")}</p> : null}
              <dl className="rows tight">
                {(!way || railOf(g)?.name) && <div><dt>Train</dt><dd>{station(g.nearest_railway)}{g.major_railway?.name ? <small>Bigger station: {station(g.major_railway)}</small> : null}</dd></div>}
                {(!way || g.nearest_airport?.name) && <div><dt>Flight</dt><dd>{station(g.nearest_airport)}</dd></div>}
                {(!way || g.highway) && <div><dt>Road</dt><dd>{g.highway || "Not found"}</dd></div>}
                {g.nearest_town && <div><dt>Town</dt><dd>{g.nearest_town}</dd></div>}
              </dl>
              {typeof g.lat === "number" && typeof g.lng === "number" && <a className="go" href={`https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`} rel="noopener" target="_blank">Directions to this gate</a>}
            </article>))}</div>
        ) : <p className="note">Gate details not found yet.</p>}
      </section>}

      {has.animals && <section id="animals">
        <h2>{beasts ? "Animals" : "Landscape"}</h2>
        {tick}
        {p.forest_types.length > 0 && <p className="note">{p.forest_types.map((f) => FOREST[f] ?? f).join(", ")}.{p.forest_notes ? ` ${p.forest_notes}` : ""}</p>}
        {p.mammals.length ? (
<>
          <Beasts list={p.mammals.slice(0, 8)} />
          {p.mammals.length > 8 && <details><summary>{p.mammals.length - 8} more {p.mammals.length === 9 ? "animal" : "animals"}</summary><Beasts list={p.mammals.slice(8)} /></details>}
          </>
        ) : way ? null : <p className="note">No animal list yet for this park.</p>}
        {p.reptiles_and_others.length > 0 && <p><strong>Also here:</strong> {p.reptiles_and_others.join(", ")}.</p>}
      </section>}

      {shots.length > 0 && (
        <section id="photos">
          <h2>Ayaan&apos;s {shots.length === 1 ? "photo" : "photos"} from {short}</h2>
          <Shots list={shots}><Rows list={shots} /></Shots>
          <p><Link className="go" href={`/gallery#${p.slug}`} prefetch={false}>{all > shots.length + 1 ? `See all ${all} from ${short}` : "See the whole gallery"}</Link></p>
        </section>
      )}

      {has.birds && <section id="birds">
        <h2>Birds</h2>
        {!has.animals && tick}
        <p className="note">{p.birds.species_count ? `About ${p.birds.species_count} species recorded. ` : ""}{p.birds.best_birding_months.length > 0 || !way ? `Best birding: ${monthList(p.birds.best_birding_months)}.` : ""}</p>
        {p.birds.migratory.length > 0 && (<>
          <h3>Visitors, and the months they are here</h3>
          <div className="visitors">
            <p className="vhead" aria-hidden="true"><span className="strip12">{MONTHS.map((m) => <i key={m}>{m[0]}</i>)}</span></p>
            <Visitors list={p.birds.migratory.slice(0, 6)} />
            {p.birds.migratory.length > 6 && <details><summary>{p.birds.migratory.length - 6} more visiting {p.birds.migratory.length === 7 ? "bird" : "birds"}</summary><Visitors list={p.birds.migratory.slice(6)} /></details>}
          </div>
          <p><Link href="/?birds=1">See the migration routes on the map</Link></p>
        </>)}
        {p.birds.resident.length > 0 && (
          <details><summary>{p.birds.resident.length} {p.birds.resident.length === 1 ? "bird that lives" : "birds that live"} here all year</summary>
            <ul className="cols">{p.birds.resident.map((b) => <li key={b.name}>{b.name}{b.scientific && <em>{b.scientific}</em>}</li>)}</ul>
          </details>
        )}
      </section>}

      {stays > 0 && (
        <section id="stay">
          <h2>Where to stay</h2>
          <p className="note">{allStays.every(noPhone) ? "We could not find phone numbers for these, so look the property up by name and address." : allStays.some(noPhone) ? "Call the property to reserve. We could not find a number for every one." : "Call the property to reserve."} This guide takes no commission and has no booking links.</p>
          <div className="stays">
            <StayGroup title="Top-end lodges" list={p.stays.premium} />
            <StayGroup title="Good value" list={p.stays.budget} />
            <StayGroup title="Homestays and government rest houses" list={p.stays.homestay_or_government} />
          </div>
        </section>
      )}

      <section className="small">
        <h2>About this park</h2>
        <dl className="rows">
          {(p.covers.length > 1) && <div><dt>This guide covers</dt><dd>{p.covers.map((c) => c.name).join(", ")}</dd></div>}
          <div><dt>Kind</dt><dd>{[TYPE[p.type] ?? p.type, ...p.designations].filter((x, i, a) => a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(", ")}</dd></div>
          {p.districts.length > 0 && <div><dt>Districts</dt><dd>{p.districts.join(", ")}</dd></div>}
          {p.area_sq_km ? <div><dt>Area</dt><dd>{p.area_sq_km.toLocaleString("en-IN")} sq km</dd></div> : null}
          {p.established ? <div><dt>Protected since</dt><dd>{p.established}</dd></div> : null}
        </dl>
        {p.confidence_notes && <details><summary>What we could not confirm</summary><p>{p.confidence_notes}</p></details>}
        {sources.length > 0 && <details><summary>{sources.length} sources</summary><p className="note">Some of these are private travel sites. {kind === "book" ? `Book only through the link under ${way ? "Visiting" : "Safari and booking"}.` : "Do not book or pay through them unless the park office says so."}</p><ul className="sources">{sources.map((s) => <li key={s}><a href={s} rel="noopener nofollow" target="_blank">{host(s)}</a></li>)}</ul></details>}
      </section>

      {canWrite && <section className="tell">
        <h2>Something wrong or out of date?</h2>
        <p>If you have been here, you may know better than we do. We check every correction before we change a guide.</p>
        <p><a className="btn quiet" href={reportPark(shortOf(p), p.slug)}>Email a correction</a></p>
        <p className="note">This opens your email app. You can also write to {EMAIL}.</p>
      </section>}
    </main>
  );
}

function Beasts({ list }: { list: Animal[] }) {
  return (
    <table className="beasts">
      <thead><tr><th scope="col">Animal</th><th scope="col">Chance of seeing it</th><th scope="col">Status</th></tr></thead>
      <tbody>{list.map((m) => (
        <tr key={m.name}><th scope="row">{m.name}{m.scientific && <em>{m.scientific}</em>}</th>
          <td>{m.sighting_chance ? <span className={`chance c-${m.sighting_chance}`}>{CHANCE[m.sighting_chance]}</span> : "Not known"}</td>
          <td>{iucn(m.iucn)}</td></tr>))}</tbody>
    </table>
  );
}

function Visitors({ list }: { list: Migrant[] }) {
  return (
    <ul>{list.map((b) => (
      <li key={b.name}>
        <span><strong>{b.name}</strong>{b.scientific && <em>{b.scientific}</em>}{b.comes_from && <small>From {b.comes_from}{b.flyway ? ` (${b.flyway})` : ""}</small>}</span>
        <span className="strip12 bars" role="img" aria-label={`Here ${monthList(b.months_present ?? [])}`}>{MONTHS.map((m, i) => <i key={m} className={b.months_present?.includes(i + 1) ? "here" : ""} />)}</span>
      </li>))}</ul>
  );
}

function StayGroup({ title, list }: { title: string; list: Stay[] }) {
  if (!list.length) return null;
  return (
    <div>
      <h3>{title}</h3>
      <ul>{list.map((s) => (
        <li key={s.name}><strong>{s.name}</strong>
          {s.note && <span>{s.note}</span>}
          {s.address && <span>{s.address}</span>}
          {s.phone ? <a href={`tel:${s.phone.split(/[,/;]/)[0].replace(/[^+\d]/g, "")}`}>{s.phone}</a> : !/phone/i.test(s.note ?? "") && <span>No phone number found.</span>}
        </li>))}</ul>
    </div>
  );
}

const tigerReserve = (p: Park) => p.type === "tiger_reserve" || p.designations.some((d) => /tiger reserve/i.test(d) && !/proposed|managed with/i.test(d));
const PHONES = "Mobile phones are barred in the core tourism areas of tiger reserves by a November 2025 Supreme Court order. Ask at the gate before you carry one in";
/** Is there any number for the park itself, as opposed to the hotels? */
const officePhone = (p: Park) => /\d[\d\s-]{7,}\d/.test([p.safari.booking.note, p.safari.booking.authority, p.safari.advance_booking_window, p.safari.extra_costs, p.season.closed_period, p.confidence_notes].join(" | ").replace(/₹[\d,]+|\b(19|20)\d\d\b/g, ""));
const saysNone = (note?: string | null) => /\bno (confirmed |official |confirmed official )*online (safari |park )?booking/i.test(note ?? "");
/** "December 2026" reads "As of December 2026"; anything longer already says where the price came from. */
const asOf = (t: string) => (/^(\d|(January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/.test(t) ? `As of ${t}` : t.charAt(0).toUpperCase() + t.slice(1));
const noPhone = (s: Stay) => !s.phone;
const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");
const station = (s?: Station | null) => !s?.name ? "Not found" : `${s.name}${s.code || s.iata ? ` (${s.code || s.iata})` : ""}${typeof s.distance_km === "number" ? `, ${s.distance_km} km` : ""}`;
const IUCN: Record<string, string> = { CR: "Critically endangered", EN: "Endangered", VU: "Vulnerable", NT: "Near threatened", LC: "Least concern", DD: "Data deficient" };
const iucn = (c?: string | null) => (c ? IUCN[c] ?? c : "Not listed");
const fmt = (d: string) => { const t = new Date(d); return isNaN(+t) ? d : t.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }); };
