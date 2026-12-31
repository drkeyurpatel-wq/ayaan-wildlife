import Link from "next/link";
import Track from "@/components/Track";
import { knownRank } from "@/lib/known";
import { ANIMALS, CHANCE, CHANCE_RANK } from "@/lib/labels";
import { parkIndex } from "@/lib/parks";
import { trackFor } from "@/lib/tracks";

export const metadata = { title: "Which animal do you want to see?", description: "Pick an animal and see which Indian parks give you the best chance of finding it.", alternates: { canonical: "/animals" } };
const FIRST = 5;

export default function Animals() {
  const parks = parkIndex();
  const rows = ANIMALS.map((a) => ({
    ...a, track: trackFor([a.label]),
    parks: parks.filter((p) => p.animals[a.key]).sort((x, y) => CHANCE_RANK[y.animals[a.key]] - CHANCE_RANK[x.animals[a.key]] || knownRank(x.slug) - knownRank(y.slug) || x.short.localeCompare(y.short)),
  })).filter((a) => a.parks.length);
  const item = (key: string, p: (typeof parks)[number]) => (
    <li key={p.slug}><Link href={`/parks/${p.slug}`} prefetch={false}>{p.short}<small>{p.state}</small></Link><span className={`chance c-${p.animals[key]}`}>{CHANCE[p.animals[key]]}</span></li>
  );

  return (
    <main className="page">
      <h1>Which animal do you want to see?</h1>
      <p className="lede">Each one lists the parks where it lives, best chances first. “Lives here” means we found nothing on how often it is seen.</p>
      <nav className="prints" aria-label="Animals">{rows.map((a) => <a key={a.key} href={`#${a.key}`}><Track kind={a.track} />{a.label}</a>)}</nav>
      <div className="animal-list">
        {rows.map((a) => (
          <section key={a.key} id={a.key}>
            <h2><Track kind={a.track} />{a.label}</h2>
            <ul>{a.parks.slice(0, FIRST).map((p) => item(a.key, p))}</ul>
            {a.parks.length > FIRST && <details><summary>{a.parks.length - FIRST} more {a.parks.length - FIRST === 1 ? "park" : "parks"}</summary><ul>{a.parks.slice(FIRST).map((p) => item(a.key, p))}</ul></details>}
            <Link className="go" href={`/?animal=${a.key}`}>{a.parks.length === 1 ? "Show it on the map" : `Show all ${a.parks.length} on the map`}</Link>
          </section>
        ))}
      </div>
    </main>
  );
}
