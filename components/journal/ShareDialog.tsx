"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { dayOf, keyOf, lifeList, type Sighting, type Visit } from "@/lib/journal";
import { download, handOver } from "./backup";
import { Dialog, Face, Switch, many, span } from "./bits";
import { tabOf, trackOfEntry, trackOfGroup, type Kinds, type Place } from "./data";
import { HIGH, WIDE, drawPicture, type Picture, type Shape } from "./picture";

/** What the picture is of: one visit to a park, or everything seen so far. */
export type Trip = { place: Place; visit: Visit } | { all: Sighting[]; parks: Map<string, Place> };

export default function ShareDialog({ trip, kinds, onClose }: { trip: Trip; kinds: Kinds | null; onClose: () => void }) {
  const list = "visit" in trip ? trip.visit.list : trip.all;
  const photos = useMemo(() => list.filter((s) => s.photo), [list]), typed = useMemo(() => new Set(list.filter((s) => !s.kind).map(keyOf)).size, [list]);
  // A picture with today's date tells strangers where this family is right now. So the dates start switched off until two days later.
  const [recent] = useState(() => list.some((s) => s.date >= dayOf(new Date(Date.now() - 864e5))));
  const [shape, setShape] = useState<Shape>("post"), [pick, setPick] = useState<string | null>(null), [dates, setDates] = useState(!recent), [own, setOwn] = useState(false);
  const [file, setFile] = useState<File | null>(null), [say, setSay] = useState("Drawing your picture");
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useMemo(() => plan(trip, kinds, { dates, own, shot: photos.find((s) => s.id === pick) }), [trip, kinds, dates, own, pick, photos]);

  useEffect(() => {
    let here = true; setFile(null);
    // Draw out of sight first, so that a quick change of mind never shows two pictures mixed up.
    const c = document.createElement("canvas");
    drawPicture(c, picture, shape).then(() => new Promise<Blob | null>((r) => c.toBlob(r, "image/png"))).then((b) => {
      if (!here || !canvas.current || !b) return;
      canvas.current.width = c.width; canvas.current.height = c.height; canvas.current.getContext("2d")!.drawImage(c, 0, 0);
      setFile(new File([b], "wild-india.png", { type: "image/png" })); setSay("");
    }).catch(() => here && setSay("The picture could not be drawn. Close this and try again."));
    return () => { here = false; };
  }, [picture, shape]);

  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  return (
    <Dialog label="Share a picture" title={"visit" in trip ? `Share your trip to ${trip.place.short}` : "Share your life list"} className="share" onClose={onClose}>
      <canvas ref={canvas} width={WIDE} height={HIGH.post} role="img" aria-label={`${picture.title}. ${picture.under}`} data-ready={file ? "yes" : undefined} />
      <div className="share-side">
        <p>Only you can see this, until you share it.</p>
        <Switch label="Shape of the picture" value={shape} options={[{ key: "post", label: "For a chat", sub: "or a post" }, { key: "tall", label: "Tall", sub: "for a Status or Story" }]} onPick={setShape} />
        {photos.length > 0 && <fieldset><legend>Your photo</legend>
          <div className="pick-photo">
            <button type="button" aria-pressed={!pick} onClick={() => setPick(null)}>No photo</button>
            {photos.slice(0, 24).map((s) => <button key={s.id} type="button" aria-pressed={pick === s.id} aria-label={`Use your photo of ${s.name}`} onClick={() => setPick(s.id)}><Face thumb={s.thumb} track={trackOfGroup[s.group]} /></button>)}
          </div>
          {pick && <p className="check-photo">Check the photo first. Does it show a face, a house or a number plate?</p>}
        </fieldset>}
        <label className="toggle only"><input type="checkbox" checked={dates} onChange={(e) => setDates(e.target.checked)} />Show the dates</label>
        {recent && <p className="note">{"visit" in trip ? "You were here" : "Some of this was seen"} today or yesterday. To keep it private where you are now, leave the dates off until you are home.</p>}
        {typed > 0 && <label className="toggle only"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />Show {typed === 1 ? "the name" : `the ${typed} names`} you typed yourself</label>}
        <p className="note">Your notes are never in the picture, and neither is where in the park you were.</p>
        <p className="row">
          {canShare && <button type="button" className="btn" onClick={async () => { if ((await handOver(file, picture.title)) === "saved") setSay("Saved to your downloads."); }}>Share the picture</button>}
          <button type="button" className={canShare ? "btn quiet" : "btn"} disabled={!file} onClick={() => { download(file!); setSay("Saved to your downloads."); }}>Save the picture</button>
        </p>
        <p role="status">{say}</p>
      </div>
    </Dialog>
  );
}

/** Decides what goes in the picture. Only names of kinds, parks, dates and numbers, and nothing twice: one kind is named in the title
    alone, and one day stands on the stamp alone. */
function plan(trip: Trip, kinds: Kinds | null, o: { dates: boolean; own: boolean; shot?: Sighting }): Picture {
  const list = "visit" in trip ? trip.visit.list : trip.all, all = lifeList(list), seen = all.filter((k) => k.kind || o.own);
  // The animals people most hope to see come first on our list, so they come first here too.
  const rank = new Map(kinds?.kinds.map((k, i) => [k.id, i])), at = (id: string | null) => rank.get(id ?? "") ?? 1e6;
  const names = [...seen].sort((a, b) => at(a.kind) - at(b.kind)).map((k) => ({ name: k.name.replace(/\s*\([^)]*\)/g, ""), track: trackOfEntry(k, kinds) }));
  const single = "visit" in trip && names.length === 1 && all.length === 1, shared = { kinds: single ? [] : names, trail: names[0]?.track ?? "paw", photo: o.shot?.photo };
  if ("visit" in trip) {
    const { place, visit } = trip;
    return { ...shared, title: `${single ? names[0].name : many(all.length, "kind")} seen in ${place.short}`, under: o.dates && visit.from !== visit.to ? span(visit.from, visit.to) : place.state, stamps: [{ place, date: o.dates ? visit.from : null, kinds: all.length }] };
  }
  const first = new Map<string, string>(), per = new Map<string, Set<string>>();
  for (const s of list) if (s.park && trip.parks.has(s.park)) { if (!first.has(s.park) || s.date < first.get(s.park)!) first.set(s.park, s.date); per.set(s.park, (per.get(s.park) ?? new Set()).add(keyOf(s))); }
  // With a photo there is room for one stamp: the park where it was taken.
  const parks = [...first].filter(([slug]) => !o.shot || slug === o.shot.park).sort((a, b) => per.get(b[0])!.size - per.get(a[0])!.size), n = (t: string) => all.filter((k) => tabOf(k.group) === t).length;
  return {
    ...shared,
    title: `${many(all.length, "kind")} of wildlife seen${first.size ? ` in ${many(first.size, "park")}` : ""}`,
    under: [n("animals") && many(n("animals"), "animal"), n("birds") && many(n("birds"), "bird"), n("others") && many(n("others"), "other")].filter(Boolean).join(", "),
    stamps: parks.slice(0, 7).map(([slug, date]) => ({ place: trip.parks.get(slug)!, date: o.dates ? date : null, kinds: per.get(slug)!.size })),
  };
}
