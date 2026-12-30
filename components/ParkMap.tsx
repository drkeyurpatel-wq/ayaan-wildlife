"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { FLYWAYS } from "@/lib/flyways";

export interface Pin { slug: string; name: string; sub: string; lat: number; lng: number; status: "best" | "open" | "closed" | "any" }

const INDIA: [[number, number], [number, number]] = [[6.5, 68], [36.5, 97.5]];
const ASIA: [[number, number], [number, number]] = [[2, 58], [52, 122]];

export default function ParkMap({ pins, month, flyways, active, onPick }: {
  pins: Pin[]; month: number; flyways: boolean; active: string | null; onPick: (slug: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const pinLayer = useRef<Leaflet.LayerGroup | null>(null);
  const flyLayer = useRef<Leaflet.LayerGroup | null>(null);
  const markers = useRef<Record<string, Leaflet.Marker>>({});
  const ready = useRef<() => void>(() => {});

  const draw = () => {
    const lf = L.current, m = map.current;
    if (!lf || !m || !pinLayer.current || !flyLayer.current) return;
    pinLayer.current.clearLayers();
    markers.current = {};
    for (const p of pins) {
      const icon = lf.divIcon({ className: "", html: `<span class="pin pin-${p.status}"></span>`, iconSize: [22, 22], iconAnchor: [11, 11] });
      const mk = lf.marker([p.lat, p.lng], { icon, title: p.name, keyboard: true, zIndexOffset: p.status === "closed" ? 0 : 500 });
      mk.bindPopup(`<strong>${esc(p.name)}</strong><span>${esc(p.sub)}</span><a href="/parks/${p.slug}">Open park guide</a>`, { closeButton: false, offset: [0, -4] });
      mk.on("click", () => onPick(p.slug));
      mk.addTo(pinLayer.current);
      markers.current[p.slug] = mk;
    }
    flyLayer.current.clearLayers();
    if (flyways) {
      for (const f of FLYWAYS) {
        const on = month === 0 || f.months.includes(month);
        for (const line of f.lines) {
          lf.polyline(smooth(line), { color: f.colour, weight: on ? 4 : 2, opacity: on ? 0.85 : 0.25, dashArray: "2 9", lineCap: "round", className: on ? "fly fly-on" : "fly" })
            .bindTooltip(`${f.name}${on ? "" : " (not moving this month)"}`, { sticky: true })
            .addTo(flyLayer.current);
        }
      }
    }
  };
  ready.current = draw;

  useEffect(() => {
    let dead = false;
    import("leaflet").then((mod) => {
      if (dead || !el.current || map.current) return;
      const lf = (L.current = mod.default ?? mod);
      const m = (map.current = lf.map(el.current, { zoomControl: false, minZoom: 3, maxZoom: 14, worldCopyJump: true }).fitBounds(INDIA));
      lf.control.zoom({ position: "topright" }).addTo(m);
      lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19,
      }).addTo(m);
      flyLayer.current = lf.layerGroup().addTo(m);
      pinLayer.current = lf.layerGroup().addTo(m);
      ready.current();
    });
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(draw, [pins, month, flyways]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { map.current?.flyToBounds(flyways ? ASIA : INDIA, { duration: 0.6 }); }, [flyways]);
  useEffect(() => {
    const mk = active ? markers.current[active] : null;
    if (mk && map.current) { map.current.panTo(mk.getLatLng()); mk.openPopup(); }
  }, [active]);

  return <div ref={el} className="map" role="application" aria-label="Map of parks" />;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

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
