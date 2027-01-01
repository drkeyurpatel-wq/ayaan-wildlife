import { srcSet } from "@/lib/sizes";
import Link from "next/link";
import Shots, { Rows } from "@/components/Shots";
import Track from "@/components/Track";
import { shot, shotCount } from "@/lib/gallery";
import { allParks, covered, photoOf, shortOf } from "@/lib/parks";
import { EMAIL, canWrite, sayAnything } from "@/lib/site";

export const metadata = { title: "About the guide and Ayaan Patel", description: "Who is behind Wild India, where the park details come from, how far to trust them, and how to use the guide without signal.", alternates: { canonical: "/about" } };

/** Ayaan's years with a camera, oldest first. The photos come from data/gallery.json. */
const YEARS: { grade: string; when: string; title: string; text: string; files: string[] }[] = [
  { grade: "Grade 5", when: "2022", title: "Where this story starts", files: ["ayaan-tiger-stare", "tadoba"],
    text: "In May, from an open jeep in Ranthambore, he rested a long lens on the roll bar and looked through it. A tiger lying in the shade looked straight back. In June, in Tadoba, another walked down the road towards him." },
  { grade: "Grade 7", when: "2024", title: "Two forests, one month", files: [],
    text: "In May he went to Gir for its lions and then straight on to Jawai, where leopards live among granite hills. To keep a long lens steady there, he lay flat on the ground and rested it on a rock." },
  { grade: "Grade 8", when: "2025", title: "A leopard overhead", files: ["ayaan-leopard-branch", "ayaan-kingfisher"],
    text: "In Pench that May he photographed a leopard on a branch, a tiger in tall dry grass, a peacock in full display and a kingfisher." },
  { grade: "Grade 9", when: "2026", title: "Back to the lions", files: ["ayaan-cubs-yawn", "ayaan-lion-evening"],
    text: "In May he returned to Gir. The lion at the top of this page is from that trip, and so are these." },
  { grade: "Grade 10", when: "now", title: "A map for everyone else", files: [],
    text: "In August 2026 he entered his photographs in the Wildlens Initiative contest. And he had the idea for this guide, so that anyone can plan a trip like his." },
];
const YEAR_SHOTS = YEARS.flatMap((y) => y.files.map(shot));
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
      <p className="lede">Wild India is a project by Ayaan Patel: one map for planning a visit to India&apos;s national parks and wildlife sanctuaries.</p>
      <section className="maker" aria-labelledby="ayaan">
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/ayaan-lion-waterhole.webp" srcSet={srcSet("ayaan-lion-waterhole", 1600)} sizes="(max-width: 48rem) 100vw, 46rem" width={1600} height={1067} alt="A male Asiatic lion resting at the edge of a waterhole, looking towards the camera, with its reflection below" />
          <figcaption>Asiatic lion, Gir, May 2026. Photo: Ayaan Patel</figcaption>
        </figure>
        <h2 id="ayaan">Ayaan Patel</h2>
        <p className="role">Creator of Wild India and wildlife photographer, Ahmedabad</p>
        <p className="lede">From a safari vehicle in Gir, Ayaan watched a male Asiatic lion at a waterhole, close enough to hear it breathe.</p>
        <p>He was eight when he began photographing wildlife, and he taught himself. He is in Grade 10 now and has visited seven parks, from the foothills of Corbett to the Kabini river in the south. This is how a boy with a camera came to imagine a map of wild India.</p>
        <h3>From Grade 5 to Grade 10</h3>
        <Shots list={YEAR_SHOTS}>
          <ol className="years">
            {YEARS.map((y) => (
              <li key={y.grade}>
                <Track kind="paw" />
                <p className="when"><b>{y.grade}</b>, {y.when}</p>
                <h4>{y.title}</h4>
                <p>{y.text}</p>
                {y.grade === "Grade 5" && <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/photos/ayaan-2022.webp" srcSet={srcSet("ayaan-2022", 1600)} sizes="(max-width: 48rem) 100vw, 43rem" width={1600} height={923} loading="lazy" alt="Ayaan as a boy, looking through a camera with a very long lens beside a forest pool" />
                  <figcaption>Ayaan in Ranthambore, May 2022</figcaption>
                </figure>}
                {y.grade === "Grade 7" && <>
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/photos/ayaan-at-work.webp" srcSet={srcSet("ayaan-at-work", 1351)} sizes="(max-width: 48rem) 100vw, 43rem" width={1351} height={900} loading="lazy" alt="Ayaan lying on the ground beside a jeep, steadying a camera with a long lens on a rock" />
                    <figcaption>Ayaan at work in Jawai, May 2024</figcaption>
                  </figure>
                  <figure>
                    <video src="/videos/ayaan-lion-walking.mp4" poster="/photos/ayaan-lion-walking-m.webp" data-small="/photos/ayaan-lion-walking-s.webp" width={1280} height={720} controls muted playsInline preload="none" aria-label="A male Asiatic lion walks towards the camera. No sound." />
                    <figcaption>A male lion walks towards the camera, Gir, May 2024. Six seconds, no sound. It needs a signal to play. Video: Ayaan Patel</figcaption>
                  </figure>
                </>}
                {y.files.length > 0 && <Rows list={y.files.map(shot)} />}
              </li>
            ))}
          </ol>
        </Shots>
        <h3>From a handwritten file to a map</h3>
        <p>Ayaan has compiled a file, by hand, on nearly 190 species of birds, reptiles, amphibians and spiders, with pencil sketches.</p>
        <p>Anyone planning a safari needs to know which month to go, which gate to use and which booking site is the real one. The answers are scattered over dozens of websites, and they often disagree. Putting them on one map was Ayaan&apos;s idea. He decided what it should show and which parks should come first.</p>
        <p>Some of its hardest problems belong to computer science and mathematics, the subjects he is drawn to. How do you show what is known about a park without hiding what is not? How does a small screen choose which of {n} names to print so that none overlap? How does a map keep working deep in a forest, where there is no signal?</p>
        <p>The code was written with Claude, an AI assistant, following his decisions.</p>
        <h3>Away from the forest</h3>
        <p>At tennis practice, Ayaan noticed how fast the drinking water warmed up. His answer was CoolNest, a reusable sleeve that keeps a bottle cool. His team of four built a working prototype and finished third of 13 teams in TiE Young Entrepreneurs, Product and Concept, in 2025–26.</p>
        <p>He has played tennis since he was six and has reached five semi-finals in Gujarat State Ranking tournaments. He also paints: about 50 of his abstract works are on display at Health1 hospital in Shilaj, Ahmedabad.</p>
        <h3>If you are in Grade 5 now</h3>
        <p>You do not need a long lens to begin. Choose a park near you, go in a good month, and write down everything you see, including the birds. <Link href="/checklist">Tick off your first animal</Link>, or <Link href="/journal">start a journal</Link>. It is free, and it works without signal.</p>
        <p><Link className="btn" href="/gallery">See his gallery of {shotCount} photos</Link></p>
        <p className="been"><b>Parks he has visited:</b> {VISITED.map((v, i) => <span key={v.slug}>{i ? ", " : ""}<Link href={`/parks/${v.slug}`} prefetch={false}>{v.name}</Link></span>)}</p>
      </section>
      <h2>What is covered</h2>
      <p>India has about 106 national parks and 574 wildlife sanctuaries. The {n} guides here stand for {covered("national_park")} of those parks and {covered("wildlife_sanctuary")} of those sanctuaries, because one guide often covers several that lie together. Some other good places for wildlife, such as conservation reserves and lakes, have guides too.</p>
      <p>The official count changes as new places are declared, and published lists disagree by one or two. A few places do not let visitors in, and for about {Math.round(allParks().filter((p) => p.access?.status === "unclear").length / 10) * 10} small sanctuaries and islands we could not confirm that they do. Their guides are short and say so.</p>
      <h2>Where the information comes from</h2>
      <p>Each park guide is put together from public web pages: forest department and tiger reserve sites, official booking portals, bird checklists and established travel references. The sources are listed at the foot of every guide, with the date the safari details were collected. Most details came from web searches and have not yet been checked against the official page; each guide says which.</p>
      <p>Wild India is an independent guide. It is not run by, or linked to, any government department, and it does not sell permits.</p>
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
      <p>Add the site to your phone&apos;s home screen and press <Link href="/#save">Save all guides</Link> below the list of parks while you still have a connection. The guides and the India map will then open inside the park, where there is usually no signal. Close-up gate maps are kept only for parks you have already looked at.</p>
      {canWrite && <>
      <h2 id="tell">Tell us what you think</h2>
      <p>Is a price wrong, is a park missing, or did something not work? Tell us. Every guide has a link for corrections, and we check each one before we change anything. If you are a child, ask a grown-up to write for you.</p>
      <p><a className="btn quiet" href={sayAnything}>Write to us</a></p>
      <p className="note">This opens your email app. You can also write to {EMAIL}.</p>
      </>}
      <h2>Your journal and your privacy</h2>
      <p>There are no accounts, no ads and no trackers. Your journal, your photos and your trip stay on your own phone. <Link href="/privacy" prefetch={false}>Read what stays private</Link>.</p>
      <h2>The map</h2>
      <p>The India map is drawn from Natural Earth outlines, using the version that follows the Indian view of the country’s borders. It is a picture for finding parks, not a legal boundary map. The close-up maps of park gates use data from OpenStreetMap contributors, served by OpenFreeMap. The park edges on them are drawn by those contributors, so treat them as a guide. We leave country and state borders off those maps.</p>
    </main>
  );
}
