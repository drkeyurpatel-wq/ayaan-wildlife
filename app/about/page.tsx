import Link from "next/link";
import { allParks, photoOf, shortOf } from "@/lib/parks";

export const metadata = { title: "About the guide and Ayaan Patel", description: "Who is behind Wild India, where the park details come from, how far to trust them, and how to use the guide without signal.", alternates: { canonical: "/about" } };

/** The parks Ayaan has been to. Add one here after each trip. */
const VISITED = [
  { slug: "gir", name: "Gir" }, { slug: "tadoba", name: "Tadoba" }, { slug: "jawai", name: "Jawai" }, { slug: "corbett", name: "Corbett" },
  { slug: "pench", name: "Pench" }, { slug: "nagarhole", name: "Nagarhole (Kabini)" }, { slug: "ranthambore", name: "Ranthambore" },
];

export default function About() {
  const n = allParks().length;
  const photos = allParks().flatMap((p) => { const photo = photoOf(p.slug); return photo ? [{ p, photo }] : []; });
  return (
    <main className="page prose">
      <h1>About this guide</h1>
      <p className="lede">Wild India is a project by Ayaan Patel: one map for planning a visit to India&apos;s national parks and wildlife sanctuaries, whether it is your first safari or your fiftieth.</p>
      <h2 id="ayaan">About Ayaan</h2>
      <p>Ayaan Patel is a teenager from Ahmedabad, Gujarat. He photographs wildlife, and he likes computer science and maths.</p>
      <p>He has been taking pictures in India&apos;s parks for several years, and has visited seven of the places in this guide: {VISITED.map((v, i) => <span key={v.slug}>{i === 0 ? "" : i === VISITED.length - 1 ? " and " : ", "}<Link href={`/parks/${v.slug}`} prefetch={false}>{v.name}</Link></span>)}. The moment he remembers best is meeting a male Asiatic lion at a waterhole in Gir, close enough to hear it breathe.</p>
      <p>The idea for Wild India is his. He decides what the guide should show and which parks come first, and he is checking the guides for the parks he knows. The code was written with Claude, an AI assistant, following his decisions.</p>
      <h2>What is covered</h2>
      <p>The guide covers {n} parks and sanctuaries so far, starting with the best known. More are being added in batches.</p>
      <h2>Where the information comes from</h2>
      <p>Each park guide is put together from public web pages: forest department and tiger reserve sites, official booking portals, bird checklists and established travel references. The sources are listed at the foot of every guide, with the date the safari details were collected. Most details came from web searches and have not yet been checked against the official page; each guide says which.</p>
      <p>Safari timings, prices and booking rules change every season, and sometimes at short notice. Treat them as a planning aid and confirm on the official site before you pay for anything. Where something could not be confirmed, the guide says so instead of guessing.</p>
      <h2>Booking links</h2>
      <p>We link only to sites we believe the park or its forest department runs, and we say so when the address is not a .gov.in one. Many travel agents run sites that look official; if a site asks for a service fee on top of the permit price, it is probably one of them.</p>
      <h2>Places to stay</h2>
      <p>Stays are listed with a name and address, and a phone number where we found one, so you can book directly. This guide earns nothing from them.</p>
      {photos.length > 0 && (<>
      <h2 id="photos">Photos</h2>
      <p>These photos are shared by the people who took them, under licences that let anyone use them with credit. We made each one smaller, and the page may show it cropped. The location stored inside the file has been removed.</p>
      <details className="credits">
        <summary>All {photos.length} photo credits</summary>
        <ul>
          {photos.map(({ p, photo }) => (
            <li key={p.slug}><Link href={`/parks/${p.slug}`}>{shortOf(p)}</Link>: {photo.source ? <a href={photo.source} rel="noopener" target="_blank">{photo.title ?? photo.alt}</a> : photo.alt}, by {photo.credit}{photo.license && <>, {photo.license_url ? <a href={photo.license_url} rel="noopener license" target="_blank">{photo.license}</a> : photo.license}</>}</li>
          ))}
        </ul>
      </details>
      </>)}
      <h2>Bird migration routes</h2>
      <p>The routes on the map show the general direction birds travel. They are drawn from published flyway descriptions and are not tracking data.</p>
      <h2>Using it without signal</h2>
      <p>Add the site to your phone&apos;s home screen and press “Save all guides” below the list of parks while you still have a connection. The guides and the India map will then open inside the park, where there is usually no signal. Close-up gate maps are kept only for parks you have already looked at.</p>
      <h2>The map</h2>
      <p>The India map is drawn from Natural Earth outlines, using the version that follows the Indian view of the country’s borders. It is a picture for finding parks, not a legal boundary map. The close-up maps of park gates come from OpenStreetMap contributors, who draw their own boundaries.</p>
    </main>
  );
}
