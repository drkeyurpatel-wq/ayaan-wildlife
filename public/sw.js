// Keeps the guide usable without signal: pages and park data you have opened
// are saved on the device; map tiles are saved as you view them.
const CACHE = "wild-india-v1";
const SHELL = ["/", "/animals", "/plan", "/about", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("message", (e) => {
  // The app sends the list of park pages so they can all be saved for offline use.
  if (e.data && e.data.type === "save-all" && Array.isArray(e.data.urls)) {
    e.waitUntil(
      caches.open(CACHE).then(async (c) => {
        let done = 0;
        for (const u of e.data.urls) { try { await c.add(u); done++; } catch (_) {} }
        const clients = await self.clients.matchAll();
        clients.forEach((cl) => cl.postMessage({ type: "saved-all", done, total: e.data.urls.length }));
      })
    );
  }
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isTile = url.hostname.endsWith("tile.openstreetmap.org");
  if (url.origin !== location.origin && !isTile) return;
  const isAsset = isTile || url.pathname.startsWith("/_next/static/");
  if (isAsset) {
    // Never changes once published: use the saved copy first.
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { put(req, res.clone()); return res; })));
  } else {
    // Pages and data: fresh when online, saved copy when not.
    e.respondWith(
      fetch(req).then((res) => { if (res.ok) put(req, res.clone()); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("/")))
    );
  }
});
function put(req, res) { caches.open(CACHE).then((c) => c.put(req, res)).catch(() => {}); }
