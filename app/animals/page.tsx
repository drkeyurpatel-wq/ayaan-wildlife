import Link from "next/link";
import Track from "@/components/Track";
import { shot } from "@/lib/gallery";
import { knownRank } from "@/lib/known";
import { ANIMALS, CHANCE, CHANCE_RANK } from "@/lib/labels";
import { parkIndex, photoOf } from "@/lib/parks";
import { trackFor } from "@/lib/tracks";

export const metadata = { title: "Which animal do you want to see?", description: "Pick an animal and see which Indian parks give you the best chance of finding it.", alternates: { canonical: "/animals" } };
const FIRST = 5;
/** Places that may not let you in go to the end, however good the animals. */
const shut = (p: { access?: string }) => (p.access === "unclear" || p.access === "no_visits" ? 1 : 0);
const ENTRY: Record<string, string> = { unclear: ", visits not confirmed", no_visits: ", not open to visitors", permission: ", permit needed" };
/** The pictures at the top: Ayaan's where he has one, otherwise the credited photo from that park's guide. `at` keeps the animal in view. */
const FACES: { key: string; his?: string; park?: string; at?: string; zoom?: number }[] = [
  { key: "tiger", his: "tadoba" }, { key: "lion", his: "ayaan-lion-evening", at: "70% 50%" }, { key: "leopard", his: "ayaan-leopard-cave", at: "80% 50%" },
  { key: "elephant", park: "anamalai" }, { key: "rhino", park: "kaziranga", at: "2% 68%", zoom: 2.2 }, { key: "gaur", his: "ayaan-gaur", at: "75% 50%" }, { key: "sloth-bear", his: "ayaan-sloth-bear" },
  { key: "blackbuck", park: "velavadar" }, { key: "wild-ass", park: "little-rann-of-kutch" }, { key: "crocodile", his: "ayaan-crocodile-jawai", at: "60% 60%" },
];

export default function Animals() {
  const parks = parkIndex();
  const rows = ANIMALS.map((a) => ({
    ...a, track: trackFor([a.label]),
    parks: parks.filter((p) => p.animals[a.key]).sort((x, y) => shut(x) - shut(y) || CHANCE_RANK[y.animals[a.key]] - CHANCE_RANK[x.animals[a.key]] || knownRank(x.slug) - knownRank(y.slug) || x.short.localeCompare(y.short)),
  })).filter((a) => a.parks.length);
  const faces = FACES.flatMap(({ key, his, park, at, zoom }) => { const a = rows.find((r) => r.key === key), x = his ? shot(his) : photoOf(park!); return a && x ? [{ a, x, at, park, zoom }] : []; });
  const lent = faces.flatMap(({ a, park }) => { const x = park ? photoOf(park) : null; return x?.source ? [{ a, x }] : []; });
  const item = (key: string, p: (typeof parks)[number]) => (
    <li key={p.slug}><Link href={`/parks/${p.slug}`} prefetch={false}>{p.short}<small>{p.state}{p.access ? ENTRY[p.access] : ""}</small></Link><span className={`chance c-${p.animals[key]}`}>{CHANCE[p.animals[key]]}</span></li>
  );

  return (
    <main className="page">
      <h1>Which animal do you want to see?</h1>
      <p className="lede">Choose an animal to see the parks where it lives, best chances first. Places where we could not confirm that visitors are let in come last. “Lives here” means we found nothing on how often it is seen there.</p>
      <nav className="faces" aria-label="Animals with a photo">{faces.map(({ a, x, at, zoom }) => (
        <a key={a.key} href={`#${a.key}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span><img src={`/photos/${x.file}${zoom ? "" : "-s"}.webp`} width={480} height={320} style={zoom ? { transformOrigin: at, transform: `scale(${zoom})` } : { objectPosition: at }} alt="" /></span>
          {a.label.replace(/ \(.*/, "")}
        </a>
      ))}</nav>
      <p className="note">Photos: Ayaan Patel{lent.map(({ a, x }, i) => <span key={a.key}>{i ? ", " : "; "}{a.label.replace(/^(?!Asia)./, (c) => c.toLowerCase())} by <a href={x.source} rel="noopener" target="_blank">{x.credit}</a>{x.license && <> ({x.license_url ? <a href={x.license_url} rel="noopener license" target="_blank">{x.license}</a> : x.license})</>}</span>)}.</p>
      <nav className="prints" aria-label="More animals">{rows.filter((a) => !faces.some((f) => f.a === a)).map((a) => <a key={a.key} href={`#${a.key}`}><Track kind={a.track} />{a.label}</a>)}</nav>
      <div className="animal-list">
        {rows.map((a) => (
          <section key={a.key} id={a.key}>
            <h2><Track kind={a.track} />{a.label}</h2>
            <ul>{a.parks.slice(0, FIRST).map((p) => item(a.key, p))}</ul>
            {a.parks.length > FIRST && <details><summary>{a.parks.length - FIRST} more {a.parks.length - FIRST === 1 ? "park" : "parks"}<span className="sr"> for {a.label}</span></summary><ul>{a.parks.slice(FIRST).map((p) => item(a.key, p))}</ul></details>}
            <Link className="go" href={`/?animal=${a.key}`}>{a.parks.length === 1 ? "Show it on the map" : `Show all ${a.parks.length} on the map`}<span className="sr">: {a.label}</span></Link>
          </section>
        ))}
      </div>
    </main>
  );
}
