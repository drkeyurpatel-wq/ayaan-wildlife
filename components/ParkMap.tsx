"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { FLYWAYS } from "@/lib/flyways";
import { STATUS_RANK, type Status } from "@/lib/season";
import { TRACK_SVG, type Track } from "@/lib/tracks";

export interface Pin { slug: string; name: string; short: string; lat: number; lng: number; status: Status; track: Track }
type Bounds = [[number, number], [number, number]];
type Layers = Record<"land" | "india" | "states" | "rivers" | "lakes", GeoJSON.GeometryCollection>;

/** Drawn by us from Natural Earth outlines (Indian view of the borders). See docs/decisions/0001. */
export const MAP_DATA = "/map/india-1.json";
const INDIA: Bounds = [[6.8, 68.2], [37, 97.3]];
const ASIA: Bounds = [[2, 58], [54, 124]];
/** Pins grow as you zoom in, so a phone can show the whole country without a pile-up. */
const pinSize = (zoom: number) => (zoom < 4.5 ? 18 : zoom < 5.6 ? 24 : 30);
const REACH = 24; // how close to a pin, in pixels, a tap has to land

export default function ParkMap({ pins, month, flyways, active, hover, focusKey, onPick, onHover }: {
  pins: Pin[]; month: number; flyways: boolean; active: string | null; hover: string | null;
  /** When this changes the map moves to fit the pins that are left. Empty means all of India. */
  focusKey: string; onPick: (slug: string | null) => void; onHover: (slug: string | null) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const pinLayer = useRef<Leaflet.LayerGroup | null>(null);
  const flyLayer = useRef<Leaflet.LayerGroup | null>(null);
  const markers = useRef<Record<string, Leaflet.Marker>>({});
  const moved = useRef(false);
  const pick = useRef(onPick);
  pick.current = onPick;
  const over = useRef(onHover);
  over.current = onHover;
  const latest = useRef(pins);
  latest.current = pins;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let dead = false;
    let watch: ResizeObserver | undefined;
    Promise.all([import("leaflet"), fetch(MAP_DATA).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Layers>; })])
      .then(([mod, geo]) => {
        if (dead || !el.current || map.current) return;
        const lf = (L.current = (mod as unknown as { default?: typeof Leaflet }).default ?? mod);
        const m = (map.current = lf.map(el.current, {
          zoomControl: false, minZoom: 2.5, maxZoom: 9, zoomSnap: 0.25, attributionControl: false,
          maxBounds: [[-32, 20], [74, 152]], maxBoundsViscosity: 0.7, renderer: lf.svg({ padding: 0.6 }),
        }));
        m.fitBounds(INDIA, { padding: [14, 14] });
        for (const k of ["land", "india", "states", "rivers", "lakes"] as const)
          lf.geoJSON(geo[k], { interactive: false, style: { className: `g-${k}` } }).addTo(m);
        lf.control.zoom({ position: "topright" }).addTo(m);
        flyLayer.current = lf.layerGroup().addTo(m);
        pinLayer.current = lf.layerGroup().addTo(m);
        // Pins overlap, so a tap goes to the nearest one, not to whichever was drawn last.
        const near = (at: Leaflet.Point) => {
          let best: string | null = null, far = REACH;
          for (const p of latest.current) { const d = at.distanceTo(m.latLngToContainerPoint([p.lat, p.lng])); if (d < far) { far = d; best = p.slug; } }
          return best;
        };
        let last: string | null = null;
        m.on("click", (e) => pick.current(near(e.containerPoint)));
        m.on("mousemove", (e) => { const n = near(e.containerPoint); if (n !== last) { last = n; over.current(n); m.getContainer().style.cursor = n ? "pointer" : ""; } });
        m.on("mouseout", () => { last = null; over.current(null); });
        m.on("dragstart", () => { moved.current = true; });
        m.on("zoomend resize", () => placeLabels(m, markers.current, latest.current));
        watch = new ResizeObserver(() => {
          m.invalidateSize({ pan: false });
          if (!moved.current) m.fitBounds(INDIA, { padding: [14, 14], animate: false });
        });
        watch.observe(el.current);
        setReady(true);
      })
      .catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; watch?.disconnect(); map.current?.remove(); map.current = null; };
  }, []);

  // Pins
  useEffect(() => {
    const lf = L.current, m = map.current;
    if (!ready || !lf || !m || !pinLayer.current) return;
    pinLayer.current.clearLayers();
    markers.current = {};
    for (const p of pins) {
      const mk = lf.marker([p.lat, p.lng], {
        icon: lf.divIcon({ className: "mark", html: `<span class="pin s-${p.status}"><svg viewBox="0 0 24 24">${TRACK_SVG[p.track]}</svg></span><b>${esc(p.short)}</b>`, iconSize: [0, 0] }),
        // The list beside the map offers the same parks to keyboard and screen-reader users.
        interactive: false, keyboard: false, zIndexOffset: STATUS_RANK[p.status] * 200,
      });
      mk.addTo(pinLayer.current);
      markers.current[p.slug] = mk;
    }
    placeLabels(m, markers.current, pins);
  }, [ready, pins]);

  // Highlight
  useEffect(() => {
    for (const [slug, mk] of Object.entries(markers.current)) {
      mk.getElement()?.classList.toggle("on", slug === active || slug === hover);
      mk.setZIndexOffset(slug === active || slug === hover ? 5000 : STATUS_RANK[latest.current.find((p) => p.slug === slug)?.status ?? "any"] * 200);
    }
  }, [ready, active, hover, pins]);

  // Flyways
  useEffect(() => {
    const lf = L.current;
    if (!ready || !lf || !flyLayer.current) return;
    flyLayer.current.clearLayers();
    if (!flyways) return;
    for (const f of FLYWAYS) {
      const on = month === 0 || f.months.includes(month);
      for (const l of f.lines) {
        const pts = smooth(l);
        if (on) lf.polyline(pts, { interactive: false, className: "fly-case" }).addTo(flyLayer.current);
        lf.polyline(pts, { color: f.colour, weight: on ? 4 : 2, opacity: on ? 1 : 0.35, dashArray: "2 9", lineCap: "round", className: on ? "fly fly-on" : "fly" })
          .bindTooltip(`${f.name}${on ? "" : " (not moving this month)"}`, { sticky: true }).addTo(flyLayer.current);
      }
    }
  }, [ready, flyways, month]);

  // Camera
  const first = useRef(true);
  useEffect(() => {
    const lf = L.current, m = map.current;
    if (!ready || !lf || !m) return;
    if (first.current && !flyways && !focusKey) { first.current = false; return; }
    first.current = false;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = flyways ? lf.latLngBounds(ASIA) : focusKey && latest.current.length ? lf.latLngBounds(latest.current.map((p) => [p.lat, p.lng] as [number, number])).pad(0.35) : lf.latLngBounds(INDIA);
    moved.current = flyways || !!focusKey;
    m.fitBounds(target, { paddingTopLeft: [flyways && m.getSize().x > 700 ? 350 : 14, 14], paddingBottomRight: [14, 14], maxZoom: 6.5, animate: !calm, duration: 0.6 });
  }, [ready, flyways, focusKey]);

  return (
    <>
      <div ref={el} className="map" role="region" aria-label="Map of parks. The list of parks has the same information." />
      {failed && <p className="map-fail">The map could not load. Check your connection and reload. The list of parks still works.</p>}
    </>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

/** Show a name beside a pin only where it does not cover another pin or name. */
function placeLabels(m: Leaflet.Map, marks: Record<string, Leaflet.Marker>, pins: Pin[]) {
  type Box = [number, number, number, number];
  const PIN = pinSize(m.getZoom()), size = m.getSize();
  m.getContainer().style.setProperty("--pin", `${PIN}px`);
  const hit = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const at = pins.map((p) => ({ p, c: m.latLngToContainerPoint([p.lat, p.lng]) }));
  const taken: { slug: string; box: Box }[] = at.map(({ p, c }) => ({ slug: p.slug, box: [c.x - PIN / 2, c.y - PIN / 2, c.x + PIN / 2, c.y + PIN / 2] }));
  for (const { p, c } of [...at].sort((a, b) => STATUS_RANK[b.p.status] - STATUS_RANK[a.p.status] || a.p.short.length - b.p.short.length)) {
    const w = p.short.length * 7 + 6, g = PIN / 2 + 3;
    const right: Box = [c.x + g, c.y - 9, c.x + g + w, c.y + 9], left: Box = [c.x - g - w, c.y - 9, c.x - g, c.y + 9];
    const free = (b: Box) => b[0] > 2 && b[2] < size.x - 2 && !taken.some((t) => t.slug !== p.slug && hit(b, t.box));
    const side = free(right) ? "r" : free(left) ? "l" : "";
    if (side) taken.push({ slug: p.slug + "#", box: side === "r" ? right : left });
    const node = marks[p.slug]?.getElement();
    if (node) { node.classList.toggle("lab-r", side === "r"); node.classList.toggle("lab-l", side === "l"); }
  }
}

/** Round the corners of a hand-drawn route (Chaikin's method, two passes). */
function smooth(pts: [number, number][]): [number, number][] {
  let out = pts;
  for (let k = 0; k < 2; k++) {
    const next: [number, number][] = [out[0]];
    for (let i = 0; i < out.length - 1; i++) {
      const [a, b] = [out[i], out[i + 1]];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out;
}
