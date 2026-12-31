import Link from "next/link";
import { allParks, photoOf, shortOf } from "@/lib/parks";

export const metadata = { title: "About the guide and Ayaan Patel", description: "Who is behind Wild India, where the park details come from, how far to trust them, and how to use the guide without signal.", alternates: { canonical: "/about" } };

/** Ayaan's own photos for his profile, below the big one. `at` moves the crop to the animal. */
const HIS: { caption: string; photos: { file: string; alt: string; width: number; height: number; at?: string }[] }[] = [
  { caption: "A lion at rest, a sleeping lion's paw, an owl at home and a young lion, Gir, May 2024", photos: [
    { file: "ayaan-lion-watching", alt: "A male lion lying down with crossed paws, looking past the camera", width: 1600, height: 901 },
    { file: "ayaan-lion-paw", alt: "The upturned paw of a lion asleep on dry leaves", width: 1600, height: 901, at: "30% 100%" },
    { file: "ayaan-owl", alt: "A small owl looking out of a hole in a tree", width: 1351, height: 901 },
    { file: "ayaan-young-lion", alt: "A young lion sitting on a bare rock, looking at the camera", width: 1600, height: 901 },
  ] },
  { caption: "The lions of Gir, May 2026", photos: [
    { file: "ayaan-lioness", alt: "A lioness walking towards the camera, framed by tree trunks", width: 1600, height: 1067 },
    { file: "ayaan-cub", alt: "A lion cub standing in evening light", width: 1600, height: 1067 },
    { file: "ayaan-cubs", alt: "Two lion cubs looking out beside their mother", width: 1600, height: 900 },
    { file: "ayaan-lions-asleep", alt: "Lions asleep in the shade, one paw against a tree", width: 1600, height: 1067 },
  ] },
  { caption: "Tigers, a leopard and a crocodile, from a trip to Pench and Tadoba", photos: [
    { file: "ayaan-tiger-road", alt: "A tiger walking straight towards the camera on a tarred road", width: 960, height: 520 },
    { file: "ayaan-tiger-pool", alt: "A tiger lying in a muddy pool under a fallen tree, looking at the camera", width: 1600, height: 990 },
    { file: "ayaan-leopard", alt: "A leopard walking beside a red dirt track", width: 1600, height: 1067 },
    { file: "ayaan-crocodile", alt: "A crocodile coming out of the water towards the camera", width: 852, height: 1080, at: "50% 82%" },
  ] },
];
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
      <section className="maker" aria-labelledby="ayaan">
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/ayaan-lion-waterhole.webp" srcSet="/photos/ayaan-lion-waterhole-s.webp 480w, /photos/ayaan-lion-waterhole.webp 1600w" sizes="(max-width: 48rem) 100vw, 46rem" width={1600} height={1067} alt="A male Asiatic lion resting at the edge of a waterhole, looking towards the camera, with its reflection below" />
          <figcaption>Asiatic lion, Gir, May 2026. Photo: Ayaan Patel</figcaption>
        </figure>
        <h2 id="ayaan">Ayaan Patel</h2>
        <p className="role">Creator of Wild India and wildlife photographer, Ahmedabad</p>
        <p className="lede">At a waterhole in Gir, Ayaan came face to face with a male Asiatic lion, close enough to hear it breathe.</p>
        <p>He is in Grade 10 and has photographed wildlife since he was eight. He taught himself, in seven parks so far: among the leopards of Jawai&apos;s granite hills and the lions of Gir, in the tiger forests of Tadoba, Pench and Ranthambore, and from the foothills of Corbett to the Kabini river in the south.</p>
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/ayaan-at-work.webp" srcSet="/photos/ayaan-at-work-s.webp 480w, /photos/ayaan-at-work.webp 1351w" sizes="(max-width: 48rem) 100vw, 46rem" width={1351} height={900} loading="lazy" alt="Ayaan lying on the ground beside a jeep, steadying a camera with a long lens on a rock" />
          <figcaption>Ayaan at work in Jawai, May 2024</figcaption>
        </figure>
        <h3>From a handwritten file to a map</h3>
        <p>Ayaan has compiled a file, by hand, on nearly 190 species of birds, reptiles, amphibians and spiders, with pencil sketches. Wild India takes the same habit to the parks themselves.</p>
        <p>Anyone planning a safari needs to know which month to go, which gate to use and which booking site is the real one. The answers are scattered over dozens of websites, and they often disagree. Putting them on one map was Ayaan&apos;s idea. He decided what it should show and which parks should come first.</p>
        <p>Some of its hardest problems belong to computer science and mathematics, the subjects he is drawn to. How do you show what is known about a park without hiding what is not? How does a small screen choose which of {n} names to print so that none overlap? How does a map keep working deep in a forest, where there is no signal?</p>
        <p>The code was written with Claude, an AI assistant, following his decisions.</p>
        <h3>Away from the forest</h3>
        <p>At tennis practice, Ayaan noticed how fast the drinking water warmed up. His answer was CoolNest, a reusable sleeve that keeps a bottle cool. His team of four built a working prototype and finished third of 13 teams in TiE Young Entrepreneurs, Product and Concept, in 2025–26.</p>
        <p>He has played tennis since he was six and has reached five semi-finals in Gujarat State Ranking tournaments. He also paints: about 50 of his abstract works are on display.</p>
        <figure>
          <video src="/videos/ayaan-lion-walking.mp4" poster="/photos/ayaan-lion-walking.webp" width={1280} height={720} controls muted playsInline preload="none" aria-label="A male Asiatic lion walks towards the camera. No sound." />
          <figcaption>A male lion walks towards the camera, Gir, May 2024. Six seconds, no sound. Video: Ayaan Patel</figcaption>
        </figure>
        {HIS.map((set) => (
          <figure key={set.caption}>
            <div className="his">
              {set.photos.map((x) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={x.file} src={`/photos/${x.file}.webp`} srcSet={`/photos/${x.file}-s.webp 480w, /photos/${x.file}.webp ${x.width}w`} sizes="(max-width: 48rem) 50vw, 23rem" width={x.width} height={x.height} style={{ objectPosition: x.at }} loading="lazy" alt={x.alt} />
              ))}
            </div>
            <figcaption>{set.caption}. Photos: Ayaan Patel</figcaption>
          </figure>
        ))}
        <p className="been"><b>Parks he has visited:</b> {VISITED.map((v, i) => <span key={v.slug}>{i ? ", " : ""}<Link href={`/parks/${v.slug}`} prefetch={false}>{v.name}</Link></span>)}</p>
      </section>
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
      <p>Photos credited to Ayaan Patel are his own. The others are shared by the people who took them, under licences that let anyone use them with credit. We made each one smaller, and the page may show it cropped. The location stored inside the file has been removed.</p>
      <details className="credits">
        <summary>{photos.length === 1 ? "The photo credit" : `All ${photos.length} photo credits`} for the park guides</summary>
        <ul>
          {photos.map(({ p, photo }) => (
            <li key={p.slug}><Link href={`/parks/${p.slug}`}>{shortOf(p)}</Link>: {photo.source ? <a href={photo.source} rel="noopener" target="_blank">{photo.title ?? photo.alt}</a> : photo.title ?? photo.alt}, by {photo.credit}{photo.license && <>, {photo.license_url ? <a href={photo.license_url} rel="noopener license" target="_blank">{photo.license}</a> : photo.license}</>}</li>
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
