import Link from "next/link";
import Shots, { Rows, ShotLink } from "@/components/Shots";
import { GALLERY, placeId, shot, shotCount } from "@/lib/gallery";

const TOP = "ayaan-leopards-rock";
const top = shot(TOP);
const description = `${shotCount} wildlife photographs by Ayaan Patel: the lions of Gir, the leopards of Jawai, and the tigers of Ranthambore, Pench and Tadoba.`;
export const metadata = {
  title: "Gallery: photographs by Ayaan Patel", description, alternates: { canonical: "/gallery" },
  openGraph: { type: "website", siteName: "Wild India", url: "/gallery", title: "Photographs by Ayaan Patel", description, images: [{ url: `/photos/${TOP}.webp`, width: top.width, height: top.height, alt: top.alt }] },
};

export default function Gallery() {
  return (
    <main className="gallery">
      <Shots list={GALLERY.flatMap((p) => p.photos)}>
        <div className="lead"><ShotLink x={top} eager /></div>
        <div className="page">
        <h1>Photographs by Ayaan Patel</h1>
        <p className="lede">{shotCount} photos from his trips, including the leopards of Jawai and the lions of Gir. Choose one to see it full screen.</p>
        <nav className="jumps" aria-label="Places">{GALLERY.map((p) => <a key={p.name} href={`#${placeId(p)}`}>{p.name}</a>)}</nav>
        {GALLERY.map((p) => (
          <section key={p.name} id={placeId(p)}>
            <h2>{p.name}</h2>
            <p>{p.text}{p.slug && <> <Link href={`/parks/${p.slug}`} prefetch={false}>Plan a visit to {p.name}</Link></>}</p>
            <Rows list={p.photos.filter((x) => x.file !== TOP)} />
          </section>
        ))}
        <p className="note">All photos © Ayaan Patel. <Link href="/about">About Ayaan and this guide</Link></p>
        </div>
      </Shots>
    </main>
  );
}
