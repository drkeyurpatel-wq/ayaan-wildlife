// Keeps the guide usable without signal. Pages are fetched fresh when there is a
// connection and read from the device when there is not. "Save all" stores every park
// page together with the styles, scripts and photo it needs.
// Raise V only when the way things are stored changes. Guides saved by an older version stay
// readable, and are fetched again before that version's store is deleted (see carryOver).
const V = "v2";
const PAGES = `wild-pages-${V}`, STATIC = `wild-static-${V}`, PHOTOS = `wild-photos-${V}`, TILES = `wild-tiles-${V}`;
const SHELL = ["/", "/animals", "/plan", "/trip", "/journal", "/checklist", "/gallery", "/about", "/privacy", "/offline"];
const EXTRAS = ["/map/india-1.json", "/species.json", "/spoken.json", "/checklist.json", "/manifest.webmanifest", "/icon.svg"];
const LISTS = ["/species.json", "/spoken.json", "/checklist.json"]; // these change with the guides, so they are kept like pages
const LIMIT = { [STATIC]: 300, [TILES]: 400 };
const MAPS = "tiles.openfreemap.org";
const DAY = 864e5, PATIENCE = 4000, STALL = 25000;
let weakUntil = 0; // set when the network has just failed to answer, so nobody waits twice

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    await Promise.all(SHELL.map((u) => savePage(u)));
    await Promise.all(EXTRAS.map((u) => saveFile(u, LISTS.includes(u) ? PAGES : STATIC)));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil(self.clients.claim());
  // Pictures from the map supplier used before 2027 are never asked for again.
  e.waitUntil(caches.open(TILES).then(async (c) => { for (const k of await c.keys()) if (k.url.startsWith("https://tile.openstreetmap.org/")) await c.delete(k); }));
});

self.addEventListener("message", (e) => {
  const d = e.data || {};
  // Files the page loaded before this worker took over (the map code is one of them).
  if (d.type === "keep" && Array.isArray(d.urls)) e.waitUntil((async () => {
    await Promise.all(d.urls.filter(isStatic).map((u) => saveFile(u, STATIC).catch(() => {})));
    await Promise.all(d.urls.filter((u) => new URL(u, location.origin).hostname === MAPS).map((u) => ground(new Request(u), new URL(u)).catch(() => {})));
    if (typeof d.page === "string") await keepPage(d.page);
    await carryOver();
  })());
  if (d.type === "save-all" && Array.isArray(d.urls)) {
    e.waitUntil((async () => {
      const todo = [...SHELL, ...d.urls], total = d.urls.length;
      let done = 0, failed = 0, full = false;
      // Tell every open page: the visitor may have moved on from the one that asked.
      const tell = async (end) => { for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "save-progress", done, failed, total, full, end }); };
      await four(todo, async (u) => {
        const park = !SHELL.includes(u);
        // Once the device is out of space, do not spend the visitor's data on the rest.
        try { if (full) throw new Error("full"); await savePage(u, true); if (park) done++; } catch (x) { if (x.name === "QuotaExceededError") full = true; if (park) failed++; }
        if (park) tell(false);
      });
      await tell(true);
    })());
  }
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === MAPS) return e.respondWith(ground(req, url));
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/videos/")) return; // Too big to keep on a phone; the still picture shows instead.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) {
    // Someone tapped a link. The app asks for the page's data, not the page, so keep the page too.
    if (req.headers.get("Next-Router-Prefetch") || !isPage(url.pathname)) return;
    return e.respondWith(tapped(e, url.pathname));
  }
  if (isStatic(req.url) || url.pathname.startsWith("/map/")) return e.respondWith(cacheFirst(req, STATIC));
  if (url.pathname.startsWith("/photos/")) return e.respondWith(photo(req, url));
  e.respondWith(freshFirst(e, url));
});

const isPage = (path) => SHELL.includes(path) || /^\/parks\/[\w-]+$/.test(path);
const isStatic = (u) => { const x = new URL(u, location.origin); return x.origin === location.origin && x.pathname.startsWith("/_next/static/"); };

/** The host adds "?dpl=…" to every file and changes it with each update. File names already change with their
    contents, so ignore the tag: after an update only the files that really changed are downloaded. */
const plain = (u) => (isStatic(u) ? new URL(u, location.origin).pathname : u);

async function cacheFirst(req, name) {
  const key = plain(req.url), c = await caches.open(name), hit = (await c.match(key, { ignoreVary: true })) || (await older(req));
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { await c.put(key, res.clone()).catch(() => {}); trim(name); }
  return res;
}

/** The close-up gate maps. The supplier's map has a new address every week, so tiles are kept under an address without the week:
    a park someone has looked at still has its map without signal, whichever week that was. */
async function ground(req, url) {
  const c = await caches.open(TILES);
  if (url.pathname === "/planet") {
    const had = await c.match(req.url);
    const net = fetch(req).then(async (r) => { if (r.ok) await c.put(req.url, r.clone()).catch(() => {}); return r; });
    // Not patient(): a slow map supplier says nothing about the visitor's own signal.
    return had ? Promise.race([net.then((r) => (r.ok ? r : had), () => had), new Promise((r) => setTimeout(r, PATIENCE, had))]) : net;
  }
  const key = url.origin + url.pathname.replace(/^\/planet\/[^/]+\//, "/planet/"), hit = await c.match(key, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { await c.put(key, res.clone()).catch(() => {}); trim(TILES); }
  return res;
}

/** Saving a guide keeps only the small photo, to spare the visitor's data. Without signal it stands in for the big one. */
async function photo(req, url) {
  // "?full" is the full-screen viewer asking. It shows the small photo while it waits, so it can wait for the big one.
  const c = await caches.open(PHOTOS), key = url.pathname, hit = (await c.match(key)) || (await older(key));
  if (hit) return hit;
  const small = await c.match(key.replace(/(-[sm])?\.webp$/, "-s.webp"));
  if (small && Date.now() < weakUntil) return small;
  const net = fetch(req).then(async (r) => { if (r.ok) await c.put(key, r.clone()).catch(() => {}); return r; });
  if (!small) return net;
  const safe = net.then((r) => (r.ok ? r : small), () => small);
  // Not patient(): a big photo is slow on a fair connection too, and must not mark the signal as weak.
  return url.searchParams.has("full") ? safe : Promise.race([safe, new Promise((r) => setTimeout(r, PATIENCE, small))]);
}

/** Fresh data if it answers. If this page is saved and nothing comes back, fail quickly: the app
    then loads the page by its address, and gets the saved copy at once. */
async function tapped(e, path) {
  const saved = await savedPage(path);
  const net = fetch(e.request).then((res) => { weakUntil = 0; return res; });
  e.waitUntil(net.then((res) => { if (res.ok) return keepPage(path); }).catch(() => {}));
  if (!saved) return net;
  if (Date.now() < weakUntil) { net.catch(() => {}); return Response.error(); }
  return patient(net, Response.error());
}

/** The answer, or the fallback if it takes too long. */
async function patient(net, fallback) {
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => { weakUntil = Date.now() + 30000; r(fallback); }, PATIENCE); });
  try { return await Promise.race([net, late]); } finally { clearTimeout(timer); }
}

/** Store a page someone has opened, unless today's copy is already here. */
async function keepPage(path) {
  if (!isPage(path)) return;
  const have = await (await caches.open(PAGES)).match(path, { ignoreVary: true });
  if (have && Date.now() - Date.parse(have.headers.get("date") || 0) < DAY) return;
  await savePage(path).catch(() => {});
}
const savedPage = async (path) => (await (await caches.open(PAGES)).match(path, { ignoreVary: true })) || older(path);

/** Look in stores left by an earlier version. */
const oldStores = async () => (await caches.keys()).filter((k) => k.startsWith("wild-") && ![PAGES, STATIC, PHOTOS, TILES].includes(k));
async function older(what) {
  for (const k of await oldStores()) { const hit = await (await caches.open(k)).match(what, { ignoreVary: true }); if (hit) return hit; }
}
/** Bring guides saved by an earlier version up to date, then delete the old store. */
let carrying = false;
async function carryOver() {
  if (carrying) return;
  carrying = true;
  try {
    for (const k of await oldStores()) {
      const old = await caches.open(k), now = await caches.open(PAGES);
      const todo = [...new Set((await old.keys()).map((r) => new URL(r.url).pathname).filter((x) => x.startsWith("/parks/") && isPage(x)))];
      let lost = 0;
      await four(todo, async (u) => { if (!(await now.match(u, { ignoreVary: true }))) await savePage(u).catch((x) => { if (x.message !== "404") lost++; }); });
      if (!lost) await caches.delete(k);
    }
  } finally { carrying = false; }
}
async function four(todo, work) { await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await work(todo.shift()); })); }

/** Fresh page if it answers; the saved one when offline, when the site is down, or after a few seconds of weak signal. */
async function freshFirst(e, url) {
  const req = e.request, c = await caches.open(PAGES), key = url.pathname;
  const net = fetch(req).then((res) => { weakUntil = 0; return res; });
  // Keep the new copy only once its styles and scripts are here too, so it never replaces a good one half-loaded.
  const stored = net.then((res) => (res.ok && !res.redirected ? storePage(key, res.clone()) : undefined));
  e.waitUntil(stored.catch(() => {}));
  const saved = await savedPage(key);
  try {
    if (!saved) return await net;
    // A page whose styles never arrive is a blank screen. Show the saved one unless the new one is complete.
    const whole = stored.then(() => net);
    whole.catch(() => {});
    if (Date.now() < weakUntil) return saved;
    const res = await patient(whole, saved);
    return res.status >= 500 ? saved : res;
  } catch {
    if (saved) return saved;
    return (req.mode === "navigate" && (await c.match("/offline", { ignoreVary: true }))) || Response.error();
  }
}

async function saveFile(u, name) {
  const c = await caches.open(name);
  if (name !== PAGES && (await c.match(plain(u), { ignoreVary: true }))) return;
  const res = await fetch(u, { signal: AbortSignal.timeout(STALL) });
  if (!res.ok) throw new Error(String(res.status));
  await c.put(plain(u), res);
}

async function savePage(u, all) {
  const res = await fetch(u, { cache: "no-cache", signal: AbortSignal.timeout(STALL) });
  if (!res.ok) throw new Error(String(res.status));
  await storePage(u, res, all);
}

/** Store a page with everything it needs. The page itself goes in last. Its photos are kept for a park guide and
    the few on the first screen; the gallery's only when the visitor asks to save everything (`all`). */
async function storePage(u, res, all) {
  const html = await res.clone().text();
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || []);
  const photos = new Set(html.match(/\/photos\/[\w-]+-s\.webp/g) || []);
  await Promise.all([...files].map(async (f) => {
    await saveFile(f, STATIC);
    if (!f.includes(".css")) return;
    const css = await (await caches.open(STATIC)).match(plain(f), { ignoreVary: true });
    const fonts = ((css && (await css.text())) || "").match(/\/_next\/static\/media\/[^"')\s]+/g) || [];
    await Promise.all(fonts.map((x) => saveFile(x, STATIC)));
  }));
  await (await caches.open(PAGES)).put(u, res);
  // A missing photo should not stop a guide being saved, or keep anyone waiting for it.
  if (all || u === "/" || u.startsWith("/parks/")) await Promise.all([...photos].map((f) => saveFile(f, PHOTOS).catch(() => {})));
}

let trimmed = false;
async function trim(name) {
  const c = await caches.open(name), ks = await c.keys();
  if (ks.length <= LIMIT[name] || (name === STATIC && trimmed)) return;
  const needed = new Set();
  if (name === STATIC) {
    // The oldest files are the ones every page shares, so keep whatever a saved page still asks for. Reading them all takes a while: once is enough.
    trimmed = true;
    const pages = await caches.open(PAGES);
    for (const k of await pages.keys()) for (const f of (await (await pages.match(k, { ignoreVary: true })).text()).match(/\/_next\/static\/[^"'\\\s<>)]+/g) || []) needed.add(plain(f));
  }
  const spare = ks.filter((k) => !needed.has(new URL(k.url).pathname) && !/\.(css|woff2)$/.test(new URL(k.url).pathname));
  await Promise.all(spare.slice(0, ks.length - LIMIT[name]).map((k) => c.delete(k)));
}
