import Link from "next/link";
import { ANIMALS, CHANCE, CHANCE_RANK } from "@/lib/labels";
import { parkIndex } from "@/lib/parks";

export const metadata = { title: "Find an animal" };

export default function Animals() {
  const parks = parkIndex();
  const rows = ANIMALS.map((a) => ({
    ...a,
    parks: parks.filter((p) => p.animals[a.key]).sort((x, y) => CHANCE_RANK[y.animals[a.key]] - CHANCE_RANK[x.animals[a.key]] || x.name.localeCompare(y.name)),
  })).filter((a) => a.parks.length);

  return (
    <main className="page">
      <h1>Which animal do you want to see?</h1>
      <p className="lede">Each animal lists the parks where it lives, with the most reliable sightings first.</p>
      <div className="animal-list">
        {rows.map((a) => (
          <section key={a.key} id={a.key}>
            <h2>{a.label}</h2>
            <ul>
              {a.parks.map((p) => (
                <li key={p.slug}>
                  <Link href={`/parks/${p.slug}`}>{p.name}</Link>
                  <span className="where">{p.state}</span>
                  <span className={`chance c-${p.animals[a.key]}`}>{CHANCE[p.animals[a.key]]}</span>
                </li>
              ))}
            </ul>
            <Link className="on-map" href={`/?animal=${a.key}`}>Show these {a.parks.length} on the map</Link>
          </section>
        ))}
      </div>
    </main>
  );
}
