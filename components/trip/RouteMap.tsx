"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CITIES, type Spot } from "@/lib/geo";
import type { Leg } from "@/lib/trip";

/** The same file as the home map (components/ParkMap.tsx). Not imported from there, which would bring all of its code along. */
const MAP_DATA = "/map/india-1.json";
type Layer = "land" | "india" | "states" | "rivers" | "lakes";
const LAYERS: Layer[] = ["land", "india", "states", "rivers", "lakes"];
type XY = [number, number];

// The same projection as the home map (Mercator): east is right, and the scale grows a little towards the north.
// Ten units are one degree of longitude.
const px = (lng: number) => lng * 10;
const py = (lat: number) => -Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (1800 / Math.PI);

/** Turns the outlines in the map file into SVG paths. */
function toPath(g: GeoJSON.GeometryCollection): string {
  let out = "";
  const line = (pts: GeoJSON.Position[], end = "") => { out += pts.map(([lng, lat], i) => `${i ? "L" : "M"}${px(lng).toFixed(2)} ${py(lat).toFixed(2)}`).join("") + end; };
  for (const x of g.geometries) {
    if (x.type === "LineString") line(x.coordinates);
    if (x.type === "MultiLineString") x.coordinates.forEach((l) => line(l));
    if (x.type === "Polygon") x.coordinates.forEach((r) => line(r, "Z"));
    if (x.type === "MultiPolygon") x.coordinates.forEach((p) => p.forEach((r) => line(r, "Z")));
  }
  return out;
}

/** The land, once per page. Every route map on the page points at this drawing. */
export function BaseMap() {
  const [paths, setPaths] = useState<Record<Layer, string> | null>(null);
  useEffect(() => {
    let gone = false;
    fetch(MAP_DATA).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((geo) => { if (!gone) setPaths(Object.fromEntries(LAYERS.map((k) => [k, toPath(geo[k])])) as Record<Layer, string>); })
      .catch(() => {}); // without the land the route, the numbers and the names are still drawn
    return () => { gone = true; };
  }, []);
  return (
    <svg className="base-map" aria-hidden="true" width="0" height="0">
      <defs><g id="base-map">{paths && LAYERS.map((k) => <path key={k} className={`g-${k}`} d={paths[k]} />)}</g></defs>
    </svg>
  );
}

export interface MapStop extends Spot { slug: string; name: string }
type Box = [number, number, number, number];
const hit = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const PIN = 30;

/** The route on the map. `small` is the picture beside a ready-made trip: no names, no numbers. */
export default function RouteMap({ start, stops, legs, back, label, small = false, active }: {
  start: (Spot & { name: string }) | null; stops: MapStop[]; legs: (Leg | null)[]; back: boolean; label: string; small?: boolean; active?: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<XY | null>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const view = useMemo(() => (size && size[0] > 40 ? draw(size, start, stops, legs, back, small) : null), [size, start, stops, legs, back, small]);
  return (
    <div className={`route-map${small ? " small" : ""}`} ref={box}>
      {view && size && (
        <svg viewBox={`0 0 ${size[0]} ${size[1]}`} width={size[0]} height={size[1]} role={small ? undefined : "img"} aria-hidden={small || undefined} aria-label={small ? undefined : label}>
          <g className="ground" transform={`translate(${view.dx} ${view.dy}) scale(${view.scale})`}><use href="#base-map" /></g>
          {view.towns.map((t) => <g key={t.name} className="town"><circle cx={t.at[0]} cy={t.at[1]} r="2.5" /><text x={t.text[0]} y={t.text[1]} textAnchor={t.anchor}>{t.name}</text></g>)}
          {view.lines.map((l, i) => <path key={i} className="leg-case" d={l.d} />)}
          {view.lines.map((l, i) => <path key={i} className={`leg${l.flight ? " flight" : ""}`} d={l.d} />)}
          {view.home && <g className="home-pin" transform={`translate(${view.home})`}><circle r={small ? 4.5 : 8} />{!small && <circle className="eye" r="3" />}</g>}
          {view.pins.map((at, i) => (
            <g key={stops[i].slug} className={`stop-pin${active === stops[i].slug ? " on" : ""}`} transform={`translate(${at})`}>
              <circle r={small ? 6 : PIN / 2} />{!small && <text dy=".35em" textAnchor="middle">{i + 1}</text>}
            </g>
          ))}
          {view.names.map((n) => <text key={n.name} className={`name${n.home ? " home" : ""}`} x={n.text[0]} y={n.text[1]} textAnchor={n.anchor}>{n.name}</text>)}
        </svg>
      )}
    </div>
  );
}

/** Works out where everything goes, in pixels. */
function draw([w, h]: XY, start: (Spot & { name: string }) | null, stops: MapStop[], legs: (Leg | null)[], back: boolean, small: boolean) {
  const spots = [...(start ? [start] : []), ...stops], world = spots.map((s): XY => [px(s.lng), py(s.lat)]);
  const xs = world.map((p) => p[0]), ys = world.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Zoom so the whole route fits with room for names, but never so close that the coast looks like a saw.
  const side = small ? 16 : Math.min(90, w * 0.17), top = small ? 16 : 56;
  const scale = Math.min((w - side * 2) / Math.max(x1 - x0, 0.1), (h - top * 2) / Math.max(y1 - y0, 0.1), small ? 9 : 26);
  const dx = w / 2 - ((x0 + x1) / 2) * scale, dy = h / 2 - ((y0 + y1) / 2) * scale;
  const at = world.map(([x, y]): XY => [x * scale + dx, y * scale + dy]);
  spread(at, small ? 13 : PIN + 2);
  const home = start ? at[0] : null, pins = start ? at.slice(1) : at;

  // Legs bow outwards a little, so the way there and the way back never lie on top of each other.
  const turn = Math.sign(at.reduce((n, a, i) => { const b = at[(i + 1) % at.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)) || 1;
  const path = [...at, ...(start && back ? [at[0]] : [])], first = start ? 0 : 1;
  const ways = path.slice(1).map((b, i) => {
    const a = path[i], far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, flight = ["fly", "boat"].includes(legs[i + first]?.how ?? ""), bow = Math.min(far * (flight ? 0.24 : 0.14), flight ? 90 : 46) * turn;
    const mid: XY = [(a[0] + b[0]) / 2 + ((b[1] - a[1]) / far) * bow * 2, (a[1] + b[1]) / 2 - ((b[0] - a[0]) / far) * bow * 2];
    return { a, mid, b, flight };
  });
  const lines = ways.map(({ a, mid, b, flight }) => ({ d: `M${a}Q${mid} ${b}`, flight }));
  // Points along every leg, so names can keep off the line.
  const dots = ways.flatMap(({ a, mid, b }) => Array.from({ length: 24 }, (_, k) => { const t = k / 23, u = 1 - t; return [u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0], u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1]] as XY; }));

  // Names: beside the pin where that is free, else above or below.
  const taken: Box[] = at.map(([x, y]) => [x - PIN / 2, y - PIN / 2, x + PIN / 2, y + PIN / 2]);
  type Name = { name: string; text: XY; anchor: "start" | "end" | "middle"; home?: boolean };
  const place = (name: string, [x, y]: XY, gap: number, each: number, must: boolean): Name | null => {
    const wide = name.length * each, tall = 18;
    const spotsFor: [Name["anchor"], XY, Box][] = [
      ["start", [x + gap, y + 5], [x + gap, y - tall / 2, x + gap + wide, y + tall / 2]], ["end", [x - gap, y + 5], [x - gap - wide, y - tall / 2, x - gap, y + tall / 2]],
      ["middle", [x, y + gap + 13], [x - wide / 2, y + gap, x + wide / 2, y + gap + tall]], ["middle", [x, y - gap - 3], [x - wide / 2, y - gap - tall, x + wide / 2, y - gap]],
    ];
    const cost = ([, , b]: (typeof spotsFor)[number], i: number) => i * 0.5 + taken.filter((t) => hit(b, t)).length * 100 + (b[0] < 4 || b[2] > w - 4 || b[1] < 4 || b[3] > h - 4 ? 300 : 0) + dots.filter((d) => hit([d[0] - 3, d[1] - 3, d[0] + 3, d[1] + 3], b)).length * 4;
    const best = spotsFor.map((s, i) => ({ s, n: cost(s, i) })).sort((a, b) => a.n - b.n)[0];
    if (!must && best.n > 3) return null;
    taken.push(best.s[2]);
    return { name, anchor: best.s[0], text: best.s[1] };
  };
  const names: Name[] = [], towns: (Name & { at: XY })[] = [];
  if (!small) {
    stops.forEach((s, i) => names.push(place(s.name, pins[i], PIN / 2 + 5, 7.4, true)!));
    if (start && home) names.push({ ...place(start.name.charAt(0).toUpperCase() + start.name.slice(1), home, 13, 7.4, true)!, home: true });
    // A few towns for bearings, only where there is plenty of room.
    for (const c of CITIES) {
      const p: XY = [px(c.lng) * scale + dx, py(c.lat) * scale + dy];
      if (towns.length > 7 || c.name === start?.name || p[0] < 10 || p[0] > w - 10 || p[1] < 10 || p[1] > h - 10 || taken.some((t) => hit([p[0] - 14, p[1] - 12, p[0] + 14, p[1] + 12], t))) continue;
      const t = place(c.name.replace(/ \(.*/, ""), p, 7, 6.6, false);
      if (t) towns.push({ ...t, at: p });
    }
  }
  return { scale, dx, dy, home, pins, lines, names, towns };
}

/** Parks can lie very close together. Nudge their pins apart until none covers another. */
function spread(at: XY[], gap: number) {
  for (let round = 0; round < 12; round++) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    const x = at[j][0] - at[i][0], y = at[j][1] - at[i][1], d = Math.hypot(x, y) || 0.01, push = (gap - d) / 2;
    if (push <= 0) continue;
    const ux = d < 0.1 ? 1 : x / d, uy = d < 0.1 ? 0 : y / d;
    at[i] = [at[i][0] - ux * push, at[i][1] - uy * push]; at[j] = [at[j][0] + ux * push, at[j][1] + uy * push];
  }
}
