"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { FLYWAYS } from "@/lib/flyways";
import { distanceKm, type Spot } from "@/lib/geo";
import { isKnown, knownRank } from "@/lib/known";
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
/** With many pins in view, the lesser-known parks shrink to dots until you zoom in or filter. */
const DOT = 8;
const crowded = (zoom: number, pins: number) => zoom < 6 && pins > 60;
/** Later pins cover earlier ones: known parks over dots, then open over closed. */
const depth = (p?: Pin) => (p ? STATUS_RANK[p.status] * 200 + (isKnown(p.slug) ? 2000 : 0) : 0);
const WORLD: Bounds = [[-32, 20], [74, 152]]; // how far the map can be dragged
const REACH = 24; // how close to a pin, in pixels, a tap has to land
const DOZEN = 12; // how many of the nearest parks "Near me" brings into view

export default function ParkMap({ pins, month, flyways, active, hover, focusKey, from, onPick, onHover }: {
  pins: Pin[]; month: number; flyways: boolean; active: string | null; hover: string | null;
  /** When this changes the map moves to fit the pins that are left. Empty means all of India. */
  focusKey: string;
  /** Where distances are measured from: the visitor (no city) or a city. Null when Near me is off. */
  from: { spot: Spot; city: string | null } | null;
  onPick: (slug: string | null) => void; onHover: (slug: string | null) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const pinLayer = useRef<Leaflet.LayerGroup | null>(null);
  const flyLayer = useRef<Leaflet.LayerGroup | null>(null);
  const markers = useRef<Record<string, Leaflet.Marker>>({});
  const moved = useRef(false); // the visitor has dragged or zoomed, so leave the view alone
  const labels = useRef<Label[]>([]);
  const home = useRef<Leaflet.LatLng | null>(null); // where the map was before it slid to keep a pin clear of its card
  const shownCard = useRef(active);
  shownCard.current = active;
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
          maxBounds: WORLD, maxBoundsViscosity: 0.7, renderer: lf.svg({ padding: 0.6 }),
        }));
        m.fitBounds(INDIA, { padding: [14, 14] });
        for (const k of ["land", "india", "states", "rivers", "lakes"] as const)
          lf.geoJSON(geo[k], { interactive: false, style: { className: `g-${k}` } }).addTo(m);
        lf.control.zoom({ position: "topright" }).addTo(m);
        flyLayer.current = lf.layerGroup().addTo(m);
        pinLayer.current = lf.layerGroup().addTo(m);
        // Pins overlap, so a tap goes to the nearest one, not to whichever was drawn last.
        const near = (at: Leaflet.Point) => {
          // Names are drawn beside the pins and look like links. On a name, that name wins, unless the tap is on a pin itself.
          const crowd = crowded(m.getZoom(), latest.current.length), label = labels.current.find(({ box }) => at.x >= box[0] && at.x <= box[2] && at.y >= box[1] - 4 && at.y <= box[3] + 4), named = label?.slug;
          // A well-known park is drawn over the dots around it, so a tap on its symbol means that park.
          const on = crowd ? latest.current.filter((p) => isKnown(p.slug)).map((p) => ({ p, d: at.distanceTo(m.latLngToContainerPoint([p.lat, p.lng])) })).filter((x) => x.d <= pinSize(m.getZoom()) / 2).sort((a, b) => a.d - b.d)[0] : undefined;
          if (on) return on.p.slug;
          let best: string | null = null, far = named ? (crowd ? DOT / 2 + 2 : pinSize(m.getZoom()) / 2 + 1) : REACH;
          for (const p of latest.current) {
            const c = m.latLngToContainerPoint([p.lat, p.lng]), d = at.distanceTo(c);
            // A dot under the name is part of the name. A dot in plain view beside it is not.
            if (crowd && label && c.x >= label.box[0] && c.x <= label.box[2] && c.y >= label.box[1] && c.y <= label.box[3]) continue;
            if (d < far) { far = d; best = p.slug; }
          }
          return best ?? named ?? null;
        };
        let last: string | null = null;
        m.on("click", (e) => pick.current(near(e.containerPoint)));
        m.on("mousemove", (e) => { const n = near(e.containerPoint); if (n !== last) { last = n; over.current(n); m.getContainer().style.cursor = n ? "pointer" : ""; } });
        m.on("mouseout", () => { last = null; over.current(null); });
        const mine = () => { moved.current = true; home.current = null; };
        m.on("dragstart", mine);
        const box = m.getContainer();
        // Leaflet focuses the map on every tap. Show the ring only to someone who came by keyboard.
        box.addEventListener("keyup", (e) => { if (e.key === "Tab") box.classList.toggle("by-key", document.activeElement === box); });
        for (const k of ["blur", "pointerdown"]) box.addEventListener(k, () => box.classList.remove("by-key"));
        box.addEventListener("wheel", mine, { capture: true, passive: true });
        box.addEventListener("dblclick", mine, true);
        box.addEventListener("touchstart", (e) => { if (e.touches.length > 1) mine(); }, { capture: true, passive: true });
        box.addEventListener("click", (e) => { if ((e.target as Element).closest?.(".leaflet-control-zoom")) mine(); }, true);
        box.addEventListener("keydown", (e) => { if (/^(Arrow|[+=_-]$)/.test(e.key)) mine(); }, true);
        const name = () => { named = Date.now(); labels.current = placeLabels(m, markers.current, latest.current); };
        let named = 0;
        m.on("moveend resize", name);
        // Names keep up while the map is being dragged or is gliding to a stop.
        m.on("move", () => { if (Date.now() - named > 150) name(); });
        watch = new ResizeObserver(() => {
          m.invalidateSize({ pan: false });
          if (!moved.current) { home.current = null; m.fitBounds(INDIA, { padding: [14, 14], animate: false }); }
          clearCard(m, latest.current.find((x) => x.slug === shownCard.current), home, false);
        });
        watch.observe(el.current);
        setReady(true);
      })
      .catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; watch?.disconnect(); quit(map.current); map.current = null; };
  }, []);

  // Where you are, or the city you chose. Before the pins, so that names keep clear of it.
  useEffect(() => {
    const lf = L.current, m = map.current;
    if (!ready || !lf || !m || !from) return;
    const mk = lf.marker([from.spot.lat, from.spot.lng], {
      icon: lf.divIcon({ className: "you", html: `<i aria-hidden="true"></i><b aria-hidden="true">${esc(from.city ?? "You are here")}</b>`, iconSize: [0, 0] }),
      interactive: false, keyboard: false, zIndexOffset: 4000,
    }).addTo(m);
    return () => { mk.remove(); };
  }, [ready, from]);

  // Pins
  useEffect(() => {
    const lf = L.current, m = map.current;
    if (!ready || !lf || !m || !pinLayer.current) return;
    pinLayer.current.clearLayers();
    markers.current = {};
    for (const p of pins) {
      const mk = lf.marker([p.lat, p.lng], {
        icon: lf.divIcon({ className: isKnown(p.slug) ? "mark" : "mark minor", html: `<span class="pin s-${p.status}" aria-hidden="true"><svg viewBox="0 0 24 24">${TRACK_SVG[p.track]}</svg></span><b aria-hidden="true">${esc(p.short)}</b>`, iconSize: [0, 0] }),
        // The list beside the map offers the same parks to keyboard and screen-reader users.
        interactive: false, keyboard: false, zIndexOffset: depth(p),
      });
      mk.addTo(pinLayer.current);
      markers.current[p.slug] = mk;
    }
    labels.current = placeLabels(m, markers.current, pins);
  }, [ready, pins]);

  // Slide the map if the card that has just opened covers its own pin, and back when it closes.
  useEffect(() => {
    const m = map.current, p = active ? latest.current.find((x) => x.slug === active) : null;
    if (!ready || !m) return;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (p) { clearCard(m, p, home, animate); return; }
    const back = home.current;
    home.current = null;
    if (!back) { if (!m.options.maxBounds) m.setMaxBounds(WORLD); return; }
    m.once("moveend", () => m.setMaxBounds(WORLD));
    m.panTo(back, { animate });
  }, [ready, active]);

  // Highlight
  useEffect(() => {
    for (const [slug, mk] of Object.entries(markers.current)) {
      mk.getElement()?.classList.toggle("on", slug === active || slug === hover);
      mk.setZIndexOffset(slug === active || slug === hover ? 5000 : depth(latest.current.find((p) => p.slug === slug)));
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
          .bindTooltip(`${f.name}${on ? "" : " (not moving this month)"}`, { sticky: true }).addTo(flyLayer.current)
          // Browsers put these lines in the Tab order. The list of routes says the same, so take them out.
          .getElement()?.setAttribute("tabindex", "-1");
      }
    }
  }, [ready, flyways, month]);

  // Camera
  const first = useRef(true);
  const flew = useRef(false);
  const before = useRef<{ key: string; moved: boolean; at: Leaflet.LatLng; zoom: number } | null>(null); // the view to go back to when Near me stops
  useEffect(() => {
    const lf = L.current, m = map.current;
    if (!ready || !lf || !m) return;
    if (first.current && !flyways && !focusKey && !from) { first.current = false; return; }
    first.current = false;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const key = `${focusKey} ${flyways}`, old = before.current;
    if (from) before.current ??= { key, moved: moved.current, at: m.getCenter(), zoom: m.getZoom() };
    else before.current = null;
    // Routes cross all of Asia. With Near me on as well, whichever was turned on last decides the view.
    const routes = flyways && (!from || !flew.current);
    flew.current = flyways;
    home.current = null;
    if (!from && old?.moved && old.key === key) { moved.current = true; m.setView(old.at, old.zoom, { animate }); return; }
    const close = from && !routes ? [...latest.current].sort((a, b) => distanceKm(from.spot, a) - distanceKm(from.spot, b)).slice(0, DOZEN) : [];
    const box = (list: Spot[], pad: number) => lf.latLngBounds(list.map((p) => [p.lat, p.lng] as [number, number])).pad(pad);
    const target = routes ? lf.latLngBounds(ASIA) : from && close.length ? box([from.spot, ...close], 0.12) : focusKey && latest.current.length ? box(latest.current, 0.35) : lf.latLngBounds(INDIA);
    moved.current = flyways || !!focusKey || !!from;
    m.fitBounds(target, { paddingTopLeft: [routes && window.matchMedia("(min-width: 1321px) and (min-height: 501px)").matches ? 350 : 14, 14], paddingBottomRight: [14, 14], maxZoom: close.length ? 8 : 6.5, animate, duration: 0.6 });
  }, [ready, flyways, focusKey, from]);

  return (
    <>
      <div ref={el} className="map" role="region" aria-label="Map of parks. The list of parks has the same information." />
      {failed && <p className="map-fail">The map could not load. Check your connection and reload. The list of parks still works.</p>}
    </>
  );
}

/** Slide the map if the open card covers its own pin: up if there is room above the card, else to its right. */
function clearCard(m: Leaflet.Map, p: Pin | undefined, home: { current: Leaflet.LatLng | null }, animate: boolean) {
  const card = m.getContainer().parentElement?.querySelector<HTMLElement>(".card");
  if (!p || !card) return;
  const at = m.latLngToContainerPoint([p.lat, p.lng]), gap = 26, right = card.offsetLeft + card.offsetWidth, room = m.getSize().x - right;
  if (at.y < card.offsetTop - gap || at.x < card.offsetLeft - gap || at.x > right + gap) return;
  const by: [number, number] | null = card.offsetTop >= 90 ? [0, Math.round(at.y - card.offsetTop * 0.6)] : room >= 90 ? [Math.round(at.x - right - room / 2), 0] : null;
  if (!by) return;
  home.current ??= m.getCenter();
  // The limit on dragging would pull the pin back under the card. It returns when the card closes.
  m.setMaxBounds(undefined as unknown as Leaflet.LatLngBounds);
  m.panBy(by, { animate });
}

/** Leaflet finishes a running zoom after the map has gone, and throws. Stop it first. */
function quit(m: Leaflet.Map | null) {
  if (!m) return;
  m.stop();
  (m as unknown as { _animatingZoom: boolean })._animatingZoom = false;
  m.remove();
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

type Box = [number, number, number, number];
interface Label { slug: string; box: Box }

/** Show a name beside a pin only where it does not cover another pin or name. Returns the names shown.
    When the map is crowded only the well-known parks are named, and a name may lie over a few dots. */
function placeLabels(m: Leaflet.Map, marks: Record<string, Leaflet.Marker>, pins: Pin[]): Label[] {
  const shown: Label[] = [], sides: Record<string, string> = {};
  const PIN = pinSize(m.getZoom()), size = m.getSize();
  const crowd = crowded(m.getZoom(), pins.length), across = (p: Pin) => (crowd && !isKnown(p.slug) ? DOT : PIN);
  m.getContainer().style.setProperty("--pin", `${PIN}px`);
  m.getContainer().classList.toggle("crowd", crowd);
  const hit = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const at = pins.map((p) => ({ p, c: m.latLngToContainerPoint([p.lat, p.lng]) }));
  const boxes: { slug: string; dot: boolean; box: Box }[] = at.map(({ p, c }) => ({ slug: p.slug, dot: crowd && !isKnown(p.slug), box: [c.x - across(p) / 2, c.y - across(p) / 2, c.x + across(p) / 2, c.y + across(p) / 2] }));
  const taken: { slug: string; box: Box }[] = boxes.filter((b) => !b.dot), dots = boxes.filter((b) => b.dot).map((b) => b.box);
  // Some things lie over the map: the buttons, the mark for where you are and, on wide screens, the list of bird routes. Keep names out from under them.
  const me = m.getContainer().getBoundingClientRect();
  m.getContainer().closest(".stage")?.querySelectorAll(".flykey, .near-map, .leaflet-control-zoom, .you > *").forEach((e) => {
    const r = e.getBoundingClientRect();
    taken.push({ slug: "", box: [r.left - me.left, r.top - me.top, r.right - me.left, r.bottom - me.top] });
  });
  for (const { p, c } of [...at].sort((a, b) => knownRank(a.p.slug) - knownRank(b.p.slug) || STATUS_RANK[b.p.status] - STATUS_RANK[a.p.status] || a.p.short.length - b.p.short.length)) {
    const w = p.short.length * 7 + 6, g = across(p) / 2 + 3;
    const right: Box = [c.x + g, c.y - 9, c.x + g + w, c.y + 9], left: Box = [c.x - g - w, c.y - 9, c.x - g, c.y + 9];
    const lift = (b: Box, by: number): Box => [b[0], b[1] + by, b[2], b[3] + by];
    const below: Box = [c.x - w / 2, c.y + g - 2, c.x + w / 2, c.y + g + 16], above: Box = [c.x - w / 2, c.y - g - 16, c.x + w / 2, c.y - g + 2];
    const free = (b: Box) => b[0] > 2 && b[2] < size.x - 2 && b[1] > 2 && b[3] < size.y - 2 && !taken.some((t) => t.slug !== p.slug && hit(b, t.box));
    // Beside the pin reads best. Above or below is for well-known parks with neighbours on both sides.
    const spots: [string, Box][] = [["r", right], ["l", left], ...(isKnown(p.slug) ? [["b", below], ["t", above], ["lu", lift(left, -9)], ["ld", lift(left, 9)], ["ru", lift(right, -9)], ["rd", lift(right, 9)]] as [string, Box][] : [])];
    const over = (b: Box) => dots.reduce((n, d) => n + (hit(b, d) ? 1 : 0), 0);
    const [side, box] = (crowd && !isKnown(p.slug) ? [] : spots.filter(([, b]) => free(b)).map((s) => ({ s, n: over(s[1]) })).sort((x, y) => x.n - y.n)).map((x) => x.s)[0] ?? ["", right];
    if (side) { taken.push({ slug: p.slug + "#", box }); shown.push({ slug: p.slug, box }); sides[p.slug] = side[0]; }
    const node = marks[p.slug]?.getElement();
    if (!node) continue;
    for (const s of ["r", "l", "b", "t"]) node.classList.toggle(`lab-${s}`, side[0] === s);
    node.classList.toggle("up", side[1] === "u");
    node.classList.toggle("down", side[1] === "d");
    node.classList.toggle("over", !!side && over(box) > 0);
  }
  // The widths above are estimates. Taps go by the name as drawn.
  for (const l of shown) {
    const w = marks[l.slug]?.getElement()?.querySelector<HTMLElement>("b")?.offsetWidth, s = sides[l.slug], [x0, y0, x1, y1] = l.box;
    if (w) l.box = s === "l" ? [x1 - w, y0, x1, y1] : s === "r" ? [x0, y0, x0 + w, y1] : [(x0 + x1 - w) / 2, y0, (x0 + x1 + w) / 2, y1];
  }
  return shown;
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
