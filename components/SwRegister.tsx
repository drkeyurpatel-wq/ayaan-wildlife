"use client";
import { useEffect } from "react";
import "@/lib/install";

export default function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // A worker left by "npm start" on the same address would keep serving old code while you edit. Remove it.
      navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister())).catch(() => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    // The first visit loads its page and files before the worker is in charge. Hand it the list so they are kept too.
    // The map code is fetched only by pages with a map. Fetch it here too, so the map opens offline after any first visit.
    const keep = async () => {
      if (!navigator.serviceWorker.controller) return;
      await import("leaflet").catch(() => {});
      navigator.serviceWorker.controller?.postMessage({ type: "keep", page: window.location.pathname, urls: performance.getEntriesByType("resource").map((r) => r.name).filter((u) => u.includes("/_next/static/") || u.startsWith("https://tiles.openfreemap.org/")) });
    };
    const t = setTimeout(keep, 4000);
    navigator.serviceWorker.addEventListener("controllerchange", keep);
    return () => { clearTimeout(t); navigator.serviceWorker.removeEventListener("controllerchange", keep); };
  }, []);
  return null;
}
