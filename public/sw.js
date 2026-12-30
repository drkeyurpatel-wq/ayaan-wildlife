// Keeps the guide usable without signal. Pages are fetched fresh when there is a
// connection and read from the device when there is not. "Save all" stores every park
// page together with the styles, scripts and photo it needs.
const V = "v2";
const PAGES = `wild-pages-${V}`, STATIC = `wild-static-${V}`, PHOTOS = `wild-photos-${V}`, TILES = `wild-tiles-${V}`;
const SHELL = ["/", "/animals", "/plan", "/about", "/offline"];
const EXTRAS = ["/map/india-1.json", "/species.json", "/manifest.webmanifest", "/icon.svg"];
const LIMIT = { [STATIC]: 300, [TILES]: 400 };

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    await Promise.all(SHELL.map((u) => savePage(u)));
    await Promise.all(EXTRAS.map((u) => saveFile(u, u.endsWith("species.json") ? PAGES : STATIC)));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  const mine = [PAGES, STATIC, PHOTOS, TILES];
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("wild-") && !mine.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => {
  const d = e.data || {};
  // Files the page loaded before this worker took over (the map code is one of them).
  if (d.type === "keep" && Array.isArray(d.urls)) e.waitUntil(Promise.all(d.urls.filter(isStatic).map((u) => saveFile(u, STATIC).catch(() => {}))));
  if (d.type === "save-all" && Array.isArray(d.urls)) {
    e.waitUntil((async () => {
      const todo = [...SHELL, ...d.urls], total = d.urls.length;
      let done = 0, failed = 0;
      const tell = (end) => e.source && e.source.postMessage({ type: "save-progress", done, failed, total, end });
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (todo.length) {
          const u = todo.shift(), park = !SHELL.includes(u);
          try { await savePage(u); if (park) done++; } catch { if (park) failed++; }
          if (park) tell(false);
        }
      }));
      tell(true);
    })());
  }
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "tile.openstreetmap.org") return e.respondWith(cacheFirst(req, TILES));
  if (url.origin !== location.origin) return;
  // In-page navigation data. Left alone: when it fails offline the app loads the saved page instead.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return;
  if (isStatic(req.url) || url.pathname.startsWith("/map/")) return e.respondWith(cacheFirst(req, STATIC));
  if (url.pathname.startsWith("/photos/")) return e.respondWith(cacheFirst(req, PHOTOS));
  e.respondWith(freshFirst(req, url));
});

const isStatic = (u) => { const x = new URL(u, location.origin); return x.origin === location.origin && x.pathname.startsWith("/_next/static/"); };

async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { await c.put(req, res.clone()).catch(() => {}); trim(name); }
  return res;
}

/** Fresh page if it answers; the saved one when offline, or after 5 seconds of weak signal. */
async function freshFirst(req, url) {
  const c = await caches.open(PAGES), key = url.pathname;
  const net = fetch(req).then((res) => { if (res.ok && !res.redirected) c.put(key, res.clone()).catch(() => {}); return res; });
  const saved = await c.match(key, { ignoreVary: true });
  try {
    if (!saved) return await net;
    net.catch(() => {});
    return await Promise.race([net, new Promise((r) => setTimeout(() => r(saved), 5000))]);
  } catch {
    if (saved) return saved;
    return (req.mode === "navigate" && (await c.match("/offline", { ignoreVary: true }))) || Response.error();
  }
}

async function saveFile(u, name) {
  const c = await caches.open(name);
  if (name !== PAGES && (await c.match(u, { ignoreVary: true }))) return;
  const res = await fetch(u);
  if (!res.ok) throw new Error(u);
  await c.put(u, res);
}

async function savePage(u) {
  const res = await fetch(u, { cache: "no-cache" });
  if (!res.ok) throw new Error(u);
  const html = await res.clone().text();
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || []);
  const photos = new Set(html.match(/\/photos\/[\w-]+\.webp/g) || []);
  await Promise.all([...files].map(async (f) => {
    await saveFile(f, STATIC);
    if (!f.includes(".css")) return;
    const css = await (await caches.open(STATIC)).match(f, { ignoreVary: true });
    const fonts = ((css && (await css.text())) || "").match(/\/_next\/static\/media\/[^"')\s]+/g) || [];
    await Promise.all(fonts.map((x) => saveFile(x, STATIC)));
  }));
  // A missing photo should not stop a guide being saved.
  if (u.startsWith("/parks/")) await Promise.all([...photos].map((f) => saveFile(f, PHOTOS).catch(() => {})));
  await (await caches.open(PAGES)).put(u, res);
}

async function trim(name) {
  const c = await caches.open(name), ks = await c.keys();
  if (ks.length > LIMIT[name]) await Promise.all(ks.slice(0, ks.length - LIMIT[name]).map((k) => c.delete(k)));
}
