"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { gateStyle } from "@/lib/gateStyle";

const MAPS = "https://tiles.openfreemap.org/planet";
const CREDIT = '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Names come from researched data, so they go in as text and never as markup. */
const text = (s: string) => { const el = document.createElement("span"); el.textContent = s; return el; };

/** The ground under the pins. It is drawn here, on the visitor's device, so it follows the day or night look. */
async function drawGround(L: typeof import("leaflet"), map: import("leaflet").Map, park: string, gone: () => boolean) {
  (window as unknown as { L: unknown }).L = L; // The drawing library looks for Leaflet here.
  const [kit, about] = await Promise.all([import("protomaps-leaflet"), fetch(MAPS).then((r) => r.json() as Promise<{ tiles: string[] }>)]);
  if (gone()) return;
  const family = getComputedStyle(document.body).fontFamily;
  let layer: import("leaflet").Layer | undefined;
  // The dot marks the middle of the park. It would cover the park's name, so it goes while that name is in view.
  let named: import("leaflet").LatLng[] = [];
  const dot = () => map.getContainer().classList.toggle("named", named.some((n) => map.getBounds().pad(-0.06).contains(n)));
  const own = (at: { x: number; y: number }, zoom: number) => { named.push(map.unproject([at.x, at.y], zoom)); dot(); };
  map.on("zoomstart", () => { named = []; dot(); }).on("moveend", dot);
  const draw = () => {
    const next = kit.leafletLayer({ url: about.tiles[0], maxDataZoom: 14, attribution: CREDIT, ...gateStyle(kit, document.documentElement.dataset.theme === "night", family, park, own) }) as unknown as import("leaflet").Layer;
    layer?.remove(); layer = next.addTo(map);
  };
  draw();
  const eye = new MutationObserver(draw);
  eye.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return eye;
}

export default function GateMap({ park, center, gates }: { park: string; center: [number, number]; gates: { n: number; name: string; lat: number; lng: number }[] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined, dead = false, eye: MutationObserver | undefined;
    import("leaflet").then((mod) => {
      if (dead || !el.current) return;
      const L = mod.default ?? mod;
      map = L.map(el.current, { minZoom: 5, maxZoom: 13, scrollWheelZoom: false, dragging: !window.matchMedia("(pointer: coarse)").matches }).setView(center, 9);
      // One finger scrolls the page; two fingers or the buttons move the map.
      map.attributionControl.setPrefix(false);
      drawGround(L, map, park, () => dead).then((o) => { if (dead) o?.disconnect(); else eye = o; }, () => { /* No signal: the gates still show where they are from each other. */ });
      const pts: [number, number][] = [center];
      L.marker(center, { icon: L.divIcon({ className: "", html: '<span class="spot middle"></span>', iconSize: [16, 16] }), zIndexOffset: -1000, interactive: false, keyboard: false }).addTo(map);
      for (const g of gates) {
        pts.push([g.lat, g.lng]);
        const mk = L.marker([g.lat, g.lng], { icon: L.divIcon({ className: "", html: `<span class="spot gate" aria-hidden="true">${g.n}</span>`, iconSize: [28, 28] }), title: `Gate ${g.n}: ${g.name}`, alt: `Gate ${g.n}: ${g.name}`, riseOnHover: true })
          .bindTooltip(text(g.name), { direction: "top", offset: [0, -12], className: "gate-tip" })
          .on("click", () => document.getElementById(`gate-${g.n}`)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })).addTo(map);
        mk.getElement()?.setAttribute("aria-label", `Gate ${g.n}: ${g.name}`);
      }
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.1), { maxZoom: 11, paddingTopLeft: [70, 28], paddingBottomRight: [28, 40], animate: false });
    });
    return () => { dead = true; eye?.disconnect(); map?.stop().remove(); };
    // The lists come fresh on every render but never change for a park.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="gate-map" role="region" aria-label="Map of entry gates" />;
}
