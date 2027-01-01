"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

/** Names come from researched data, so they go in as text and never as markup. */
const text = (s: string) => { const el = document.createElement("span"); el.textContent = s; return el; };

export default function GateMap({ center, gates }: { center: [number, number]; gates: { n: number; name: string; lat: number; lng: number }[] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined, dead = false;
    import("leaflet").then((mod) => {
      if (dead || !el.current) return;
      const L = mod.default ?? mod;
      map = L.map(el.current, { scrollWheelZoom: false, dragging: !window.matchMedia("(pointer: coarse)").matches }).setView(center, 9);
      // One finger scrolls the page; two fingers or the buttons move the map.
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', crossOrigin: true, maxZoom: 18 }).addTo(map);
      const pts: [number, number][] = [center];
      L.marker(center, { icon: L.divIcon({ className: "", html: '<span class="spot"></span>', iconSize: [16, 16] }), interactive: false, keyboard: false }).addTo(map);
      for (const g of gates) {
        pts.push([g.lat, g.lng]);
        const mk = L.marker([g.lat, g.lng], { icon: L.divIcon({ className: "", html: `<span class="spot gate" aria-hidden="true">${g.n}</span>`, iconSize: [28, 28] }), title: `Gate ${g.n}: ${g.name}`, alt: `Gate ${g.n}: ${g.name}`, riseOnHover: true })
          .bindTooltip(text(g.name), { direction: "top", offset: [0, -12], className: "gate-tip" })
          .on("click", () => document.getElementById(`gate-${g.n}`)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })).addTo(map);
        mk.getElement()?.setAttribute("aria-label", `Gate ${g.n}: ${g.name}`);
      }
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.1), { maxZoom: 11, padding: [28, 28], animate: false });
    });
    return () => { dead = true; map?.stop().remove(); };
    // The lists come fresh on every render but never change for a park.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="gate-map" role="region" aria-label="Map of entry gates" />;
}
