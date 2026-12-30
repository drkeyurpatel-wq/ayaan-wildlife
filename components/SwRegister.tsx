"use client";
import { useEffect } from "react";

export default function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    // The first visit loads its page and files before the worker is in charge. Hand it the list so they are kept too.
    const keep = () => navigator.serviceWorker.controller?.postMessage({ type: "keep", page: window.location.pathname, urls: performance.getEntriesByType("resource").map((r) => r.name).filter((u) => u.includes("/_next/static/")) });
    const t = setTimeout(keep, 4000);
    navigator.serviceWorker.addEventListener("controllerchange", keep);
    return () => { clearTimeout(t); navigator.serviceWorker.removeEventListener("controllerchange", keep); };
  }, []);
  return null;
}
