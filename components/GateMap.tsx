"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export default function GateMap({ center, gates }: { center: [number, number]; gates: { name: string; lat: number; lng: number }[] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined, dead = false;
    import("leaflet").then((mod) => {
      if (dead || !el.current) return;
      const L = mod.default ?? mod;
      map = L.map(el.current, { scrollWheelZoom: false }).setView(center, 9);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      const pts: [number, number][] = [center];
      L.marker(center, { icon: L.divIcon({ className: "", html: '<span class="pin pin-any"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }), title: "Park centre" }).addTo(map);
      for (const g of gates) {
        pts.push([g.lat, g.lng]);
        L.marker([g.lat, g.lng], { icon: L.divIcon({ className: "", html: '<span class="pin pin-gate"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }), title: g.name })
          .bindTooltip(g.name, { permanent: gates.length <= 6, direction: "top", offset: [0, -8], className: "gate-tip" }).addTo(map);
      }
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 11 });
    });
    return () => { dead = true; map?.remove(); };
  }, [center, gates]);
  return <div ref={el} className="map gate-map" role="application" aria-label="Map of entry gates" />;
}
