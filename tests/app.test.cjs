// Clicks through the built site in a real browser.
// Run: npm run build && npm start   then, in another window:   npm test
const http = require("node:http");
const { chromium } = require("playwright");
const U = process.env.SITE || "http://localhost:3000";
const only = process.argv[2];
const COUNT = require("node:fs").readdirSync(require("node:path").join(__dirname, "../data/parks")).length;
const LIONS = require("node:fs").readdirSync(require("node:path").join(__dirname, "../data/parks")).filter((f) => /"name": "Asiatic Lion"/.test(require("node:fs").readFileSync(require("node:path").join(__dirname, "../data/parks", f), "utf8"))).length;
const hasPhotos = require("node:fs").existsSync(require("node:path").join(__dirname, "../data/photos.json"));
const results = [];
const test = (name, fn) => { if (!only || name.includes(only)) results.push({ name, fn }); };
const ok = (v, msg) => { if (!v) throw new Error(msg); };
const count = (p) => p.locator(".results li").count();
const ready = async (p) => { await p.waitForSelector(".mark", { state: "attached" }); await p.waitForFunction(() => document.querySelector(".months [aria-pressed=true]")); };

/** The same site through a middleman that can go silent ("hang") or answer with an error ("down"). */
async function middleman(fn) {
  const mode = { now: "ok", only: null, swap: null }, up = new URL(U);
  const srv = http.createServer((q, s) => {
    const hit = !mode.only || q.url.startsWith(mode.only);
    if (hit && mode.now === "hang") return;
    if (hit && mode.now === "down") { s.writeHead(503); return s.end("Service down"); }
    const r = http.request({ host: up.hostname, port: up.port || 80, path: q.url, method: q.method, headers: { ...q.headers, host: up.host, ...(mode.swap && { "accept-encoding": "identity", "if-none-match": "" }) } }, (a) => {
      if (!mode.swap || !/html/.test(a.headers["content-type"] || "")) { s.writeHead(a.statusCode, a.headers); return a.pipe(s); }
      const parts = []; a.on("data", (d) => parts.push(d)); a.on("end", () => { const h = { ...a.headers }; delete h["content-length"]; s.writeHead(a.statusCode, h); s.end(mode.swap(Buffer.concat(parts).toString())); });
    });
    r.on("error", () => s.destroy()); q.pipe(r);
  });
  await new Promise((r) => srv.listen(0, r));
  try { await fn(`http://localhost:${srv.address().port}`, mode); } finally { srv.closeAllConnections(); srv.close(); }
}
/** Ask again and again until the page says yes. (Playwright's waitForFunction takes an unfinished promise for a yes.) */
async function until(p, fn, arg, ms = 10000) { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await p.evaluate(fn, arg)) return; throw new Error(`waited ${ms / 1000}s in vain: ${String(fn).slice(0, 80)}`); }
const kept = (p, path) => until(p, async (x) => { for (const k of await caches.keys()) if (k.startsWith("wild-pages") && (await (await caches.open(k)).match(x))) return true; return false; }, path);
const worker = async (p) => { await p.waitForFunction(() => navigator.serviceWorker.controller); };
const pins = (p) => p.evaluate(() => { const b = document.querySelector(".map").getBoundingClientRect(); const all = [...document.querySelectorAll(".mark")].filter((m) => { const r = m.getBoundingClientRect(); return r.x > b.x + 20 && r.x < b.right - 20 && r.y > b.y + 20 && r.y < b.bottom - 20; }); return { all: all.length, named: all.filter((m) => /lab-/.test(m.className)).length, list: all.map((m) => ({ n: m.querySelector("b").textContent, named: /lab-/.test(m.className) })), size: parseFloat(document.querySelector(".map").style.getPropertyValue("--pin")) }; });

test("guides you have opened stay readable offline", async (p, c) => {
  await p.goto(`${U}/parks/gir`); await worker(p); await kept(p, "/parks/gir");
  await p.goto(`${U}/`); await ready(p); await p.locator(".results a[href='/parks/bhadra']").click(); await p.waitForURL(/bhadra/); await kept(p, "/parks/bhadra");
  await c.setOffline(true);
  for (const [s, n] of [["gir", "Gir"], ["bhadra", "Bhadra"]]) { await p.goto(`${U}/parks/${s}`); ok((await p.textContent("h1")) === n, `${s} was not kept`); }
});
test("weak signal: tapping a saved guide opens it, and an outage shows the saved copy", async (p) => middleman(async (S, mode) => {
  await p.goto(`${S}/parks/gir`); await worker(p); await kept(p, "/parks/gir"); await p.goto(`${S}/`); await ready(p);
  mode.now = "hang"; const from = Date.now();
  await p.locator(".results a[href='/parks/gir']").click(); await p.waitForSelector(".opening"); await p.waitForURL(/gir/, { timeout: 9000 }); await p.waitForSelector(".hero h1");
  ok(Date.now() - from < 9000, "took too long");
  mode.now = "down"; await p.waitForTimeout(100); await p.goto(`${S}/parks/gir`); ok((await p.textContent("h1")) === "Gir", "showed the error page");
}));
test("good signal: a saved guide opens fresh, without reloading, however long you wait", async (p) => {
  await p.goto(`${U}/parks/gir`); await worker(p); await kept(p, "/parks/gir"); await p.goto(`${U}/`); await ready(p);
  await p.evaluate(() => { window.same = true; }); await p.waitForTimeout(5000);
  await p.locator(".results a[href='/parks/gir']").click(); await p.waitForURL(/gir/); await p.waitForSelector(".hero h1"); ok(await p.evaluate(() => window.same), "the whole page was reloaded");
});
test("after a site update, a half-loaded guide does not replace the saved one", async (p, c) => middleman(async (S, mode) => {
  await p.goto(`${S}/parks/gir`); await worker(p); await kept(p, "/parks/gir");
  let swapped = false; mode.swap = (h) => { swapped = true; return h.replace(/\/_next\/static\/css\/[\w-]+\.css/g, "/_next/static/css/new.css"); }; mode.only = "/_next/static/css/new.css"; mode.now = "hang";
  const styled = () => p.evaluate(() => getComputedStyle(document.querySelector(".bar")).backgroundColor === "rgb(43, 29, 18)");
  await p.goto(`${S}/parks/gir`, { timeout: 9000, waitUntil: "commit" }); await p.waitForTimeout(6000);
  ok(swapped, "the update was never fetched"); ok(await styled(), "shown without its styles");
  await c.setOffline(true); await p.goto(`${S}/parks/gir`); ok(await styled(), "the saved copy lost its styles");
}));
test("after a site update, files that did not change are not downloaded again", async (p) => middleman(async (S, mode) => {
  await p.goto(`${S}/parks/gir`); await worker(p); await kept(p, "/parks/gir");
  let swapped = false; mode.swap = (h) => { swapped = true; return h.replace(/(\/_next\/static\/[^"'\\\s<>)?]+\.(?:js|css))/g, "$1?dpl=next"); }; mode.only = "/_next/static/"; mode.now = "hang"; const from = Date.now();
  await p.goto(`${S}/parks/gir`, { timeout: 9000 }); ok(swapped && /dpl=next/.test(await p.content()), "the update was not shown"); ok(Date.now() - from < 3500, "waited for files that were already here");
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".bar")).backgroundColor === "rgb(43, 29, 18)"), "shown without its styles");
}));
test("photos: saving a guide keeps the small one, which stands in for the big one offline", async (p, c) => {
  await p.goto(`${U}/about`); const parks = await p.locator(".credits li > a:first-child").evaluateAll((l) => l.map((a) => a.getAttribute("href"))); if (!hasPhotos) return ok(!parks.length, "credits without photos"); ok(parks.length, "no photos on the site"); await worker(p);
  await p.evaluate((u) => navigator.serviceWorker.controller.postMessage({ type: "save-all", urls: [u] }), parks[0]); await kept(p, parks[0]);
  const names = () => p.evaluate(async () => (await (await caches.open("wild-photos-v2")).keys()).map((r) => new URL(r.url).pathname));
  await until(p, async () => (await (await caches.open("wild-photos-v2")).keys()).length > 0);
  ok((await names()).every((n) => n.endsWith("-s.webp")), `saved the big photo too: ${await names()}`);
  await c.setOffline(true); await p.setViewportSize({ width: 1400, height: 900 }); await p.goto(`${U}${parks[0]}`);
  await p.waitForFunction(() => document.querySelector(".hero img")?.complete); ok(await p.evaluate(() => document.querySelector(".hero img").naturalWidth > 0), "the photo is broken offline");
});
test("photos: each has a credit, and all are listed on the About page", async (p) => {
  await p.goto(`${U}/about`); const list = await p.locator(".credits li").evaluateAll((l) => l.map((x) => ({ href: x.querySelector("a").getAttribute("href"), text: x.textContent, links: x.querySelectorAll("a").length })));
  if (!hasPhotos) return ok(!list.length, "credits without photos");
  ok(list.length, "no photos on the site"); ok(list.every((x) => / by .+/.test(x.text) && (x.links >= 2 || / by Ayaan Patel$/.test(x.text))), "a credit is incomplete");
  ok(await p.locator(".maker img").evaluateAll(async (l) => { for (const i of l) { i.loading = "eager"; await i.decode(); } return l.length > 1 && l.every((i) => i.naturalWidth > 0 && i.alt); }), "a photo in Ayaan's profile is broken");
  ok(await p.locator(".maker video").evaluate((v) => new Promise((r) => { v.onloadeddata = () => r(v.videoWidth > 0 && v.muted); v.onerror = () => r(v.error.code === 4 && !v.canPlayType('video/mp4; codecs="avc1.42E01E"')); v.load(); v.play().catch(() => {}); })), "the lion video does not play");
  for (const x of list.slice(0, 6)) { await p.goto(`${U}${x.href}`); ok(/^Photo: .+/.test(await p.textContent(".hero figcaption")), `${x.href} has no credit`); }
});
test("the map opens offline after a first visit to a page without one", async (p, c) => {
  await p.goto(`${U}/parks/ranthambore`); await worker(p); await p.waitForTimeout(6000); await c.setOffline(true); await p.goto(`${U}/`); await ready(p);
});
test("saving goes on when you leave the page, and says so when you return", async (p) => {
  await p.goto(`${U}/`); await ready(p); await worker(p); await p.click(".offline button:has-text(\"Save all guides\")"); await p.waitForFunction(() => /Saving/.test(document.querySelector(".offline [role=status]").textContent));
  await p.goto(`${U}/parks/gir`); await until(p, async (total) => { let n = 0; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.includes("/parks/")) n++; return n >= total; }, COUNT, 40000);
  await p.goto(`${U}/`); await ready(p); await p.waitForFunction((n) => new RegExp(`All ${n} are saved`).test(document.querySelector(".offline").textContent), COUNT);
});
test("a full phone is told to free space, not to find better signal", async (p, c) => {
  await p.goto(`${U}/`); await ready(p); await worker(p); await p.waitForTimeout(5500);
  const used = await p.evaluate(async () => (await navigator.storage.estimate()).usage), cdp = await c.newCDPSession(p);
  await cdp.send("Storage.overrideQuotaForOrigin", { origin: new URL(U).origin, quotaSize: used + 1.5e6 });
  await p.click(".offline button:has-text(\"Save all guides\")"); await p.waitForFunction(() => /out of space/.test(document.querySelector(".offline [role=status]").textContent), null, { timeout: 40000 });
  await cdp.send("Storage.overrideQuotaForOrigin", { origin: new URL(U).origin });
});
test("save all: one page that never answers does not block the button", async (p) => middleman(async (S, mode) => {
  await p.goto(`${S}/`); await ready(p); await worker(p); await p.waitForTimeout(1500); mode.only = "/parks/keoladeo"; mode.now = "hang";
  await p.click(".offline button:has-text(\"Save all guides\")"); await p.waitForFunction(() => /did not download/.test(document.querySelector(".offline [role=status]").textContent), null, { timeout: 60000 });
  ok(/1 did not/.test(await p.locator(".offline [role=status]").textContent()), "wrong count"); ok(await p.locator(".offline .btn").isEnabled(), "button stuck");
}));
test("guides saved by an earlier version are carried over", async (p) => {
  await p.goto(`${U}/`); await ready(p); await worker(p); await p.waitForTimeout(4500);
  await p.evaluate(async () => { const c = await caches.open("wild-india-v1"); await c.put("/parks/kanha", new Response("<h1>old</h1>", { headers: { "content-type": "text/html" } })); });
  await p.reload(); await kept(p, "/parks/kanha"); await until(p, async () => !(await caches.keys()).includes("wild-india-v1"));
});
test("map: lesser-known parks are dots until you filter, and known parks are named first", async (p) => {
  await p.setViewportSize({ width: 1360, height: 860 }); await p.goto(`${U}/?month=12`); await ready(p);
  const wide = () => p.evaluate(() => [...document.querySelectorAll(".mark.minor .pin")].map((e) => e.offsetWidth)), names = await p.locator(".mark:is(.lab-r, .lab-l, .lab-b, .lab-t) b").allTextContents();
  ok((await wide()).length > 60 && (await wide()).every((w) => w === 8), "lesser-known parks should be dots"); ok(["Gir", "Sundarbans", "Ranthambore", "Kanha", "Kaziranga", "Corbett"].every((n) => names.includes(n)), `named: ${names}`);
  await p.selectOption("[name=animal]", "lion"); await p.waitForTimeout(300); ok((await wide()).length && (await wide()).every((w) => w >= 18), "dots should grow once few parks are left");
});
test("map: zoom survives a resize, and names follow a drag", async (p) => {
  await p.goto(`${U}/`); await ready(p); for (let i = 0; i < 2; i++) { await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(400); }
  const a = await pins(p); await p.setViewportSize({ width: 1300, height: 800 }); await p.waitForTimeout(400); ok((await pins(p)).size === a.size, "zoom was lost");
  await p.mouse.move(700, 300); await p.mouse.down(); await p.mouse.move(380, 330, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(900);
  const b = await pins(p), fresh = b.list.filter((x) => !a.list.some((y) => y.n === x.n)), named = fresh.filter((x) => x.named).length;
  ok(fresh.length > 3 && named / fresh.length > 0.25, `${named} of the ${fresh.length} pins a drag brought into view have names`);
});
test("map: tapping a name opens that park", async (p) => { for (const [w, h] of [[1360, 860], [768, 1024], [390, 844]]) {
  await p.setViewportSize({ width: w, height: h }); await p.goto(`${U}/`); await ready(p); await p.waitForTimeout(400);
  const names = await p.evaluate(() => [...document.querySelectorAll(".mark:is(.lab-r, .lab-l, .lab-b, .lab-t) b")].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, r.x + r.width / 2, r.y + r.height / 2]; })); let bad = 0;
  for (const [n, x, y] of names) { await p.mouse.click(x, y); if ((await p.locator(".card h2").textContent({ timeout: 800 }).catch(() => "")) !== n) bad++; await p.keyboard.press("Escape"); await p.waitForTimeout(20); }
  ok(names.length > 8 && !bad, `at ${w}px ${bad} of ${names.length} names opened nothing or another park`);
} });
test("phone: the card does not cover its own pin, also with large text", async (p) => {
  const bad = [];
  for (const [zoom, h] of [["100%", 700], ["200%", 844]]) {
    await p.setViewportSize({ width: 390, height: h }); await p.goto(`${U}/?month=12`); await ready(p); await p.addStyleTag({ content: `html{font-size:${zoom}!important}` }); await p.waitForTimeout(400);
    for (const n of ["Srisailam", "Periyar", "Hemis", "Desert National Park", "Sundarbans"]) {
      const at = await p.evaluate((n) => { const m = [...document.querySelectorAll(".mark")].find((e) => e.querySelector("b").textContent === n).getBoundingClientRect(); return [m.x, m.y]; }, n);
      await p.mouse.click(...at); await p.waitForSelector(".card"); await p.waitForTimeout(80);
      const o = await p.evaluate(() => { const c = document.querySelector(".card").getBoundingClientRect(), m = document.querySelector(".mark.on").getBoundingClientRect(), b = document.querySelector(".canvas").getBoundingClientRect(); return { top: c.top - b.top, hid: m.x > c.x && m.x < c.right && m.y > c.y, x: document.querySelector(".card .close").getBoundingClientRect().top - b.top }; });
      if (o.top < 0 || o.x < 0) bad.push(`${n} ${zoom}: card runs off the top`); if (zoom === "100%" && o.hid) bad.push(`${n}: pin is under the card`);
      await p.keyboard.press("Escape"); await p.waitForTimeout(80);
    }
  }
  ok(!bad.length, bad.join("; "));
});
const spot = (p, n) => p.evaluate((n) => { const m = [...document.querySelectorAll(".mark")].find((e) => e.querySelector("b").textContent === n).getBoundingClientRect(), c = document.querySelector(".card")?.getBoundingClientRect(), b = document.querySelector(".canvas").getBoundingClientRect(); return { x: m.x, y: m.y, hid: !!c && m.x > c.x && m.x < c.right && m.y > c.y && m.y < c.bottom, off: m.x < b.x || m.x > b.right || m.y < b.y || m.y > b.bottom }; }, n);
test("phone: closing a card puts the map back, also after turning the phone and with bird routes", async (p) => {
  for (const birds of ["", "&birds=1"]) {
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${U}/?month=12${birds}`); await ready(p); await p.waitForTimeout(400);
    for (const n of ["Periyar", "Bhadra", "Tadoba"]) {
      const a = await spot(p, n); await p.mouse.click(a.x, a.y); await p.waitForSelector(".card"); await p.waitForTimeout(100); const o = await p.locator(".card h2").textContent();
      ok(!(await spot(p, o)).hid, `${o}${birds}: pin is under the card`); await p.click(".card .close"); await p.waitForTimeout(100);
      const z = await spot(p, n); ok(Math.abs(z.y - a.y) < 3 && Math.abs(z.x - a.x) < 3, `${n}${birds}: the map ended ${Math.round(z.y - a.y)}px away`);
    }
  }
  await p.goto(`${U}/?month=12`); await ready(p); await p.waitForTimeout(400); const a = await spot(p, "Periyar"); await p.mouse.click(a.x, a.y); await p.waitForSelector(".card"); const o = await p.locator(".card h2").textContent();
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(400); ok(!(await spot(p, o)).hid, "turned: pin is under the card");
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400); ok(!(await spot(p, o)).hid, "turned back: pin is under the card");
  await p.click(".card .close"); await p.waitForTimeout(100); ok(Math.abs((await spot(p, "Periyar")).y - a.y) < 3, "turned back: the map is not where it was");
});
test("phone held sideways: the map stays usable", async (p) => {
  for (const [w, h] of [[873, 393], [932, 430]]) for (const birds of ["", "&birds=1"]) {
    await p.setViewportSize({ width: w, height: h }); await p.goto(`${U}/?month=12${birds}`); await ready(p); await p.waitForTimeout(400); ok((await p.locator(".map").boundingBox()).height > 180, `map is a sliver at ${w}px ${birds}`);
    const a = await spot(p, "Hemis"); ok(!a.off, "pins are off the map"); await p.mouse.click(a.x, a.y); await p.waitForSelector(".card"); await p.waitForTimeout(100);
    const [c, k] = [await p.locator(".card").boundingBox(), await p.locator(".card .btn").boundingBox()]; ok(k.y + k.height <= c.y + c.height + 1, "the button is out of sight");
  }
});
test("large text: the card button, months, prices and names can all be seen", async (p) => {
  const big = () => p.addStyleTag({ content: "html{font-size:200%!important}" });
  for (const w of [320, 360, 390]) {
    await p.setViewportSize({ width: w, height: 740 }); await p.goto(`${U}/?month=12`); await ready(p); await big(); await p.waitForTimeout(400);
    const a = await spot(p, "Hemis"); await p.mouse.click(a.x, a.y); await p.waitForSelector(".card"); await p.waitForTimeout(100);
    const [c, k] = [await p.locator(".card").boundingBox(), await p.locator(".card .btn").boundingBox()]; ok(k.y + k.height <= c.y + c.height + 1, `${w}px: the card button is cut off`);
    const cut = await p.evaluate(() => [...document.querySelectorAll(".r-name,.results .strip")].filter((e) => e.getBoundingClientRect().right > innerWidth || e.scrollWidth > e.clientWidth + 1).length); ok(!cut, `${w}px: ${cut} names or year bars are cut off`);
    await p.goto(`${U}/parks/ranthambore`); await big(); await p.waitForTimeout(200);
    const o = await p.evaluate(() => [[...document.querySelectorAll(".year li")].filter((e) => e.scrollWidth > e.clientWidth + 1).length, [...document.querySelectorAll(".prices td")].filter((e) => e.getBoundingClientRect().right > innerWidth).length]); ok(!o[0] && !o[1], `${w}px: ${o[0]} months and ${o[1]} prices are cut off`);
  }
});
test("bird routes: the list of routes never hides the parks, and can be closed", async (p) => {
  for (const [w, h] of [[360, 740], [768, 1024], [1024, 768], [1121, 800], [1180, 820], [1280, 720], [1321, 800], [1360, 860]]) {
    await p.setViewportSize({ width: w, height: h }); await p.goto(`${U}/?birds=1&month=12`); await ready(p); await p.waitForSelector(".flykey"); await p.waitForTimeout(300);
    const n = await p.evaluate(() => { const k = document.querySelector(".flykey").getBoundingClientRect(); return [...document.querySelectorAll(".mark")].filter((m) => { const r = m.getBoundingClientRect(); return r.x > k.x && r.x < k.right && r.y > k.y && r.y < k.bottom; }).length; });
    ok(n === 0, `${n} pins are under the list at ${w}px`);
  }
  await p.click(".flykey .close"); ok((await p.locator(".flykey").count()) === 0 && (await p.locator(".fly").count()) > 0, "closing the list should keep the routes");
});
test("what you choose before the page is ready is kept", async (p) => {
  await p.route(/_next\/static\/.*\.js/, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await p.goto(`${U}/`, { waitUntil: "commit" }); await p.waitForSelector("[name=q]"); await p.fill("[name=q]", "gir"); await p.selectOption("[name=animal]", "lion"); await ready(p); await p.waitForTimeout(300);
  ok((await p.inputValue("[name=q]")) === "gir" && (await p.inputValue("[name=animal]")) === "lion" && (await count(p)) < 5, "early choices were lost");
});
test("moving map: opening a park straight after a filter causes no error", async (p) => {
  await p.emulateMedia({ reducedMotion: "no-preference" }); await p.goto(`${U}/`); await ready(p); await p.selectOption("[name=animal]", "lion"); await p.locator(".results a").first().click(); await p.waitForURL(/gir/); await p.waitForTimeout(800);
});
test("keyboard: focus is always visible", async (p) => {
  await p.setViewportSize({ width: 640, height: 512 });
  for (const u of ["/plan?park=gir", "/animals", "/parks/kaziranga"]) {
    await p.goto(U + u); await p.waitForTimeout(400); let hid = 0;
    for (let i = 0; i < 60; i++) { await p.keyboard.press("Tab"); hid += await p.evaluate(() => { const e = document.activeElement, t = document.querySelector("nav.tabs"); if (!e || t.contains(e)) return 0; const r = e.getBoundingClientRect(); return r.height && r.top >= t.getBoundingClientRect().top - 2 ? 1 : 0; }); }
    ok(!hid, `${hid} controls on ${u} were behind the bottom bar`);
  }
});
test("keyboard: the map shows a ring when reached with Tab, not when tapped", async (p) => {
  await p.goto(`${U}/`); await ready(p); await p.mouse.click(500, 700); ok(!(await p.locator(".map.by-key").count()), "ring after a tap");
  await p.locator(".look").focus(); await p.keyboard.press("Tab"); ok((await p.locator(".map.by-key").count()) === 1, "no ring after Tab");
});
test("gate map numbers match the gate headings", async (p) => {
  await p.goto(`${U}/parks/kaziranga`); await p.waitForSelector(".gate-map .spot.gate", { state: "attached" });
  const [m, h] = await p.evaluate(() => [[...document.querySelectorAll(".gate-map .leaflet-marker-icon[title]")].map((e) => e.title), [...document.querySelectorAll(".gates h3")].filter((x) => x.querySelector(".spot")).map((x) => `Gate ${x.querySelector(".spot").textContent}: ${x.lastChild.textContent}`)]);
  ok(m.length > 2 && m.sort().join() === h.sort().join(), `${m} / ${h}`);
});
test("planner: right hours for the month, right first step, right clothes", async (p) => {
  const plan = async (park, m) => { await p.goto(`${U}/plan?park=${park}`); await p.waitForSelector(".verdict"); await p.selectOption("select >> nth=1", String(m)); return p.locator(".plan").textContent(); };
  let t = await plan("ranthambore", 12); ok(/07:00–10:30/.test(t) && !/06:30–10:00|06:00–09:30/.test(t), "Ranthambore shows hours for other months");
  t = await plan("sultanpur", 1); ok(/Arrange entry first/.test(t) && !/sell out/.test(t), "Sultanpur is not a safari");
  t = await plan("sanjay-gandhi", 1); ok(!/woollen/.test(t), "woollen cap in Mumbai"); t = await plan("eravikulam", 1); ok(!/altitude/.test(t), "altitude tablets in Kerala");
  t = await plan("kanha", 1); ok(/woollen/.test(t), "no warm clothes for Kanha"); t = await plan("khangchendzonga", 1); ok(/off season/.test(t) && !/is closed/.test(t), "Khangchendzonga is not officially closed");
  const names = (await p.locator("select >> nth=0").locator("option").allTextContents()).slice(1); const place = (n) => n.slice(0, n.lastIndexOf(",")); ok(names.map(place).join() === names.map(place).sort((a, b) => a.localeCompare(b)).join(), "park menu is out of order");
});
test("planner: what is partly open, what to do first, what to wear, and warnings", async (p) => {
  const plan = async (park, m) => { await p.goto(`${U}/plan?park=${park}`); await p.waitForSelector(".verdict"); await p.selectOption("select >> nth=1", String(m)); return p.locator(".plan").textContent(); };
  let t = await plan("tadoba", 8); ok(/only the buffer gates/.test(t) && /Morning \(buffer only\)/.test(t) && !/is closed in/.test(t) && !/core and buffer/.test(t), "Tadoba in August should offer the buffer gates only");
  t = await plan("buxa", 12); ok(/stopped after a tigress/.test(t), "no warning for Buxa"); await p.goto(`${U}/parks/buxa`); ok(/stopped after a tigress/.test(await p.locator(".alert").textContent()), "no warning on the Buxa guide");
  for (const s of ["bhitarkanika", "sundarbans", "chilika"]) ok(!/[Ss]wim/.test(await (await plan(s, 12), p.locator(".pack").textContent())), `swimwear for ${s}`);
  t = await plan("gulf-of-kutch-marine", 1); ok(/closed shoes/.test(t) && !/Sandals/.test(t), "sandals on the reef"); t = await plan("parambikulam", 1); ok(!/Book the safari first/.test(t), "Parambikulam safaris cannot be booked");
  t = await plan("achanakmar", 1); ok(/Bilaspur/.test(t), "Achanakmar has a station");
});
test("guides: say how far each one was checked", async (p) => {
  for (const [park, words] of [["kanha", /^Checked against the official page/], ["keoladeo", /^Partly checked against official pages/], ["orchha", /^Collected from web searches/]]) { await p.goto(`${U}/parks/${park}`); ok(words.test(await p.locator(".check").textContent()), `wrong note on ${park}`); }
});
test("guides: plain words, and advice that can be followed", async (p) => {
  await p.goto(`${U}/parks/keoladeo`); ok(!/_/.test(await p.locator("#safari").textContent()), "computer codes on Keoladeo");
  await p.goto(`${U}/parks/hemis`); ok(!/call the park office/.test(await p.locator("#safari").textContent()), "no number to call"); await p.goto(`${U}/parks/desert-national-park`); ok(!/through the link/.test(await p.locator("main").textContent()), "there is no link");
  await p.goto(`${U}/parks/kaziranga`); await p.waitForSelector(".gate-map .spot.gate", { state: "attached" }); ok(await p.getByRole("button", { name: /^Gate 1: / }).count(), "gate pins have no name");
  await p.goto(`${U}/?month=7`); await ready(p); const look = (s) => p.evaluate((s) => { const c = getComputedStyle(document.querySelector(`.mark .pin.s-${s}`)); return c.backgroundImage + c.outlineStyle; }, s); ok((await look("off")) !== (await look("unknown")), "off season looks like not confirmed");
  await p.goto(`${U}/?birds=1`); await ready(p); await p.waitForSelector(".fly", { state: "attached" }); await p.locator(".look").focus(); for (let i = 0; i < 4; i++) { await p.keyboard.press("Tab"); ok(!(await p.evaluate(() => document.activeElement instanceof SVGElement)), "Tab stops on a route line"); }
});
test("animals: the best-known places come first", async (p) => {
  await p.goto(`${U}/animals`); const t = await p.locator("#crocodile > ul").textContent(); ok(/^(Sundarbans|Bhitarkanika)/.test(t) && !/Rarely/.test(t), t.slice(0, 80));
});
test("booking buttons only promise what the site does", async (p) => {
  for (const [s, re] of [["khangchendzonga", /arrange entry/], ["bandipur", /See how to book/], ["tadoba", /government site/]]) { await p.goto(`${U}/parks/${s}`); ok(re.test(await p.locator(".actions .btn").first().textContent()), `${s}: ${await p.locator(".actions .btn").first().textContent()}`); }
  await p.goto(`${U}/parks/bandipur`); ok(!/run by/.test(await p.locator("#safari").textContent()), "says who runs a site we could not confirm");
});
test("back button keeps filters, month and list position", async (p) => {
  await p.goto(`${U}/`); await ready(p);
  await p.selectOption("select >> nth=0", "tiger"); await p.click(".months button:has-text('Apr')");
  const n = await count(p); ok(/animal=tiger/.test(p.url()) && /month=4/.test(p.url()), `address is ${p.url()}`);
  await p.locator(".panel").evaluate((e) => { e.scrollTop = 1500; });
  await p.locator(".results a").nth(12).click(); await p.waitForURL(/parks/); await p.goBack(); await ready(p);
  ok((await count(p)) === n, "list changed after going back");
  await p.waitForTimeout(300); ok((await p.locator(".panel").evaluate((e) => e.scrollTop)) > 900, "list jumped to the top");
});
test("tapping Map again clears filters; unknown filters are ignored", async (p) => {
  await p.goto(`${U}/?animal=lion`); await ready(p); ok((await count(p)) === LIONS, `lion should be ${LIONS} parks`);
  await p.click("nav.top a:has-text('Map')"); await p.waitForFunction(() => document.querySelectorAll(".results li").length > 50);
  await p.goto(`${U}/?animal=panda&state=Narnia&month=99`); await ready(p); ok((await count(p)) > 50, "unknown filter hid everything");
});
test("closed parks say so and come last when an animal is chosen", async (p) => {
  await p.goto(`${U}/?animal=tiger&month=7`); await ready(p);
  const t = await p.locator(".results .r-tag").allTextContents();
  ok(t.some((x) => /Closed/.test(x)), "no park says Closed"); ok(t.findIndex((x) => /Closed/.test(x)) > t.findLastIndex((x) => /Open|Best/.test(x)), "a closed park is above an open one");
});
test("season not known is not called open", async (p) => {
  await p.goto(`${U}/?q=silent+valley&month=7`); await ready(p);
  ok(/not confirmed/.test(await p.locator(".results").textContent()), "Silent Valley in July should say the dates are not confirmed");
});
test("search finds words in any order and in any field", async (p) => {
  await p.goto(`${U}/`); await ready(p);
  for (const q of ["tiger rajasthan", "neelakurinji", "jammu & kashmir", "andaman and nicobar", "Bar headed goose", "gir"]) {
    await p.fill("input[type=search]", q); await p.waitForTimeout(350); ok((await count(p)) > 0, `nothing found for "${q}"`);
  }
  await p.fill("input[type=search]", "zzzz"); await p.waitForTimeout(200); ok(await p.locator(".empty").isVisible(), "no empty message");
});
test("clicking the map opens the nearest park, Escape closes it", async (p) => {
  await p.goto(`${U}/`); await ready(p); await p.waitForTimeout(400);
  const at = await p.evaluate(() => { const m = [...document.querySelectorAll(".mark")].find((e) => e.textContent.trim() === "Coringa").getBoundingClientRect(); return [m.x + 6, m.y + 4]; });
  await p.mouse.click(...at); await p.waitForSelector(".card"); ok(/Coringa/.test(await p.locator(".card h2").textContent()), "wrong park opened");
  const row = await p.locator(".results li.on").boundingBox(); ok(row && row.y > 0 && row.y < 860, "row not brought into view");
  await p.keyboard.press("Escape"); ok(!(await p.locator(".card").count()), "card still open");
});
test("filters move the map to the parks that are left", async (p) => {
  await p.goto(`${U}/`); await ready(p); await p.selectOption("select >> nth=1", "Assam"); await p.waitForTimeout(900);
  const out = await p.evaluate(() => { const b = document.querySelector(".map").getBoundingClientRect(); return [...document.querySelectorAll(".mark")].filter((m) => { const r = m.getBoundingClientRect(); return r.x < b.x || r.x > b.right || r.y < b.y || r.y > b.bottom; }).length; });
  ok(out === 0, `${out} pins are off the map`);
});
test("night colours are remembered", async (p) => {
  await p.goto(`${U}/about`); await p.click(".look"); await p.goto(`${U}/plan`);
  ok((await p.evaluate(() => document.documentElement.dataset.theme)) === "night", "night look was forgotten");
});
test("planner works when storage is blocked", async (p) => {
  await p.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new Error("denied"); } }));
  await p.goto(`${U}/plan?park=gir`); await p.waitForSelector(".verdict"); await p.goto(`${U}/`); await ready(p);
});
test("planner advice fits the park, and it remembers the last choice", async (p) => {
  await p.goto(`${U}/plan?park=mahatma-gandhi-marine`); await p.waitForSelector(".verdict"); await p.selectOption("select >> nth=1", "12");
  ok(!/gloves/.test(await p.locator(".pack").textContent()), "woollen gloves for the Andamans"); ok(!/\.\./.test(await p.locator("main").textContent()), "double full stop");
  await p.selectOption("select >> nth=0", "desert-national-park"); await p.selectOption("select >> nth=1", "7"); ok(!/Leech/.test(await p.locator(".pack").textContent()), "leech socks in the desert");
  await p.reload(); await p.waitForSelector(".verdict"); ok(/Desert/.test(await p.locator(".verdict").textContent()), "forgot the chosen park");
});
test("gallery: every photo loads, opens large, and gives the keyboard back", async (p) => {
  await p.goto(`${U}/gallery`); const list = require("../data/gallery.json").flatMap((g) => g.photos);
  ok(await p.locator("a[data-shot]").count() === list.length, "a photo is missing or shown twice");
  const broken = await p.locator("a[data-shot] img").evaluateAll(async (l) => { const bad = []; for (const i of l) { i.loading = "eager"; await i.decode().catch(() => {}); if (!i.naturalWidth || !i.alt) bad.push(i.src); } return bad; }); ok(!broken.length, `broken: ${broken}`);
  const first = p.locator("#gir a[data-shot]").first(); await first.focus(); await p.keyboard.press("Enter");
  const text = () => p.locator(".viewer p").textContent(); ok((await text()).startsWith("A drink at the waterhole"), await text());
  await p.keyboard.press("ArrowRight"); ok((await text()).startsWith("Young male"), "the arrow key did nothing"); await p.click("[aria-label='Previous photo']"); ok((await text()).startsWith("A drink"), "Previous did nothing");
  const r = await p.evaluate(() => { const i = document.querySelector(".viewer img").getBoundingClientRect(); return i.top >= 0 && i.bottom <= innerHeight && i.right <= innerWidth && Math.abs(i.width / i.height - 1600 / 1067) < .02; }); ok(r, "the big photo is cut off or stretched");
  await p.keyboard.press("Escape"); ok(!(await p.locator(".viewer[open]").count()), "Escape did not close it"); ok(await first.evaluate((e) => e === document.activeElement), "lost the place on the page");
});
test("gallery: Back closes the photo, and you return to the one you were looking at", async (p) => {
  await p.goto(`${U}/`); await ready(p); await p.goto(`${U}/gallery`);
  const start = p.locator("#gir a[data-shot]").first(); await start.click(); const y = await p.evaluate(() => scrollY);
  await p.mouse.move(400, 300); await p.mouse.wheel(0, 900); await p.waitForTimeout(250); ok(Math.abs(await p.evaluate(() => scrollY) - y) < 2, "the page moved behind the photo");
  for (let i = 0; i < 12; i++) await p.keyboard.press("ArrowRight");
  const name = (await p.locator(".viewer p").evaluate((e) => e.firstChild.textContent)); await p.goBack(); await p.waitForTimeout(300);
  ok(new URL(p.url()).pathname === "/gallery" && !(await p.locator(".viewer[open]").count()), "Back left the gallery");
  const now = () => p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(); return { text: a.closest("figure")?.textContent, seen: r.bottom > 0 && r.top < innerHeight }; });
  let n = await now(); ok(n.text === name && n.seen, `returned to ${JSON.stringify(n)}, not ${name}`);
  await p.keyboard.press("Enter"); await p.click(".keys button:text('Close')"); await p.waitForTimeout(300); n = await now(); ok(n.text === name && n.seen, "Close lost the place");
  await p.goBack(); await p.waitForTimeout(300); ok(new URL(p.url()).pathname === "/", "closing left an extra step behind for Back");
});
test("planner shows only the timings for the chosen month", async (p) => {
  await p.goto(`${U}/plan?park=gir`); await p.waitForSelector(".verdict"); const text = () => p.locator(".plan .lines").textContent();
  await p.selectOption("select >> nth=1", "12"); ok(/winter/.test(await text()) && !/summer/.test(await text()), "summer timings in December");
  await p.selectOption("select >> nth=1", "4"); ok(/summer/.test(await text()) && !/winter/.test(await text()), "winter timings in April");
});
test("gallery: photos open on a park page and on the About page too", async (p) => {
  await p.setViewportSize({ width: 390, height: 844 });
  for (const u of ["/parks/jawai", "/about"]) { await p.goto(U + u); await p.locator("a[data-shot]").first().click(); ok(await p.locator(".viewer img").isVisible(), `${u} did not open it`); ok(await p.evaluate(() => document.querySelector(".keys").getBoundingClientRect().bottom <= innerHeight), "the buttons are off the screen"); await p.click(".keys button:text('Close')"); ok(!(await p.locator(".viewer[open]").count()), "Close did nothing"); }
});
test("every page fits a small phone, with large text too", async (p) => {
  const bad = [];
  for (const [w, zoom] of [[360, "100%"], [390, "150%"], [320, "200%"], [360, "200%"], [390, "200%"]]) {
    await p.setViewportSize({ width: w, height: 740 });
    for (const u of ["/", "/animals", "/plan?park=gir", "/plan?park=kaziranga", "/about", "/gallery", "/parks/gir", "/parks/silent-valley", "/parks/kaziranga", "/parks/corbett", "/parks/keoladeo", "/parks/nameri", "/parks/parambikulam", "/parks/national-chambal", "/trip", "/journal", "/checklist", "/checklist?park=gir", "/privacy"]) {
      await p.goto(U + u); await p.addStyleTag({ content: `html{font-size:${zoom}!important}` }); await p.waitForTimeout(150);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 1) bad.push(`${u} at ${w}px ${zoom}: ${o}px too wide`);
    }
  }
  ok(!bad.length, bad.join("; "));
});
test("buttons and links are big enough to tap", async (p) => {
  await p.setViewportSize({ width: 390, height: 844 }); const bad = [];
  for (const u of ["/", "/plan?park=gir", "/parks/gir", "/gallery", "/trip", "/journal", "/checklist?park=gir"]) {
    await p.goto(U + u); await p.waitForTimeout(500);
    bad.push(...await p.evaluate((u) => [...document.querySelectorAll("button,select,input:not([type=checkbox]):not(.sr),.btn,nav a,.go,.stays a,summary,.results a,.crumbs a")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 43 && getComputedStyle(e).visibility !== "hidden"; }).map((e) => `${u} ${e.className || e.tagName} "${e.textContent.slice(0, 20)}" ${Math.round(e.getBoundingClientRect().height)}px`), u));
  }
  ok(!bad.length, [...new Set(bad)].slice(0, 8).join("; "));
});
test("offline: saved guides open styled, by tapping and by address", async (p, c) => {
  await p.goto(`${U}/`); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
  await p.click(".offline button:has-text(\"Save all guides\")"); await p.waitForFunction(() => /are saved|did not/.test(document.querySelector(".offline [role=status]").textContent), null, { timeout: 60000 });
  ok(/^All/.test(await p.locator(".offline [role=status]").textContent()), await p.locator(".offline [role=status]").textContent());
  const cdp = await c.newCDPSession(p); await cdp.send("Network.clearBrowserCache"); await c.setOffline(true);
  await p.reload(); await ready(p);
  await p.locator(".results a").nth(30).click(); await p.waitForURL(/parks/, { timeout: 8000 }); await p.waitForSelector(".hero h1");
  ok((await p.evaluate(() => getComputedStyle(document.querySelector(".bar")).backgroundColor)) === "rgb(43, 29, 18)", "guide opened without its styles");
  for (const u of ["/", "/gallery", "/animals"]) {
    await p.goto(U + u); await p.waitForSelector("main img"); const lost = await p.locator("main img").evaluateAll(async (l) => { const bad = []; for (const i of l) { i.loading = "eager"; await i.decode().catch(() => {}); if (!i.naturalWidth) bad.push(i.currentSrc); } return bad; }); ok(!lost.length, `${u} offline, broken: ${lost}`);
  }
  await p.goto(`${U}/plan?park=gir`); await p.waitForSelector(".verdict");
  await p.goto(`${U}/parks/not-a-park`); ok(/not saved here/.test(await p.textContent("h1")), "no offline message for an unsaved page");
});
const RECORDS = require("node:fs").readdirSync(require("node:path").join(__dirname, "../data/parks")).map((f) => JSON.parse(require("node:fs").readFileSync(require("node:path").join(__dirname, "../data/parks", f), "utf8")));
const way = (s) => RECORDS.filter((r) => r.access?.status === s);
test("places that do not let visitors in say so, and are not offered as a trip", async (p) => {
  const no = way("no_visits")[0], ask = way("unclear")[0], permit = way("permission")[0];
  for (const [r, words] of [[no, "Not open to visitors"], [ask, "could not confirm"], [permit, "need a permit"]]) {
    await p.goto(`${U}/parks/${r.slug}`); ok((await p.locator(".alert").first().textContent()).includes(words), `${r.slug} does not say "${words}"`);
    ok(!/Not recorded|Not found|not known yet/.test(await p.textContent("main")), `${r.slug} shows an empty label`);
  }
  await p.goto(`${U}/parks/${no.slug}`); ok(!(await p.locator(".actions").count()), "a closed place offers a trip");
  await p.goto(`${U}/plan`); const list = await p.locator("select").first().locator("option").evaluateAll((l) => l.map((o) => o.value)); ok(list.includes(ask.slug) && !list.includes(no.slug), "the planner offers a closed place");
});
test("the list can leave out places that do not let visitors in", async (p) => {
  await p.goto(`${U}/`); await ready(p); ok((await count(p)) === COUNT, "not every place is listed");
  await p.getByLabel("Only places that let visitors in").check(); const left = COUNT - way("no_visits").length - way("unclear").length; await until(p, (n) => document.querySelectorAll(".results li").length === n, left);
  await p.reload(); await ready(p); await until(p, (n) => document.querySelectorAll(".results li").length === n, left); ok(await p.getByLabel("Only places that let visitors in").isChecked(), "the choice was lost");
});
test("a place we could not confirm is never sold as a good time to go", async (p) => {
  const good = RECORDS.find((r) => r.access?.status === "unclear" && r.season.best_months.length), m = good.season.best_months[0], name = good.name.split(" ")[0];
  await p.goto(`${U}/?month=${m}&q=${encodeURIComponent(good.name)}`); await ready(p); const row = p.locator(`.results a[href='/parks/${good.slug}']`); ok(/Visits not confirmed/.test(await row.textContent()) && !/Best time/.test(await row.textContent()), `${name}: list says it is a good time`);
  await p.goto(`${U}/plan?park=${good.slug}`); await p.waitForSelector(".verdict"); await p.getByLabel("Month").selectOption(String(m)); ok(!/best months for/.test(await p.textContent(".verdict h2")), `${name}: planner says it is a good time`);
  await p.goto(`${U}/animals`); const tags = await p.evaluate(() => [...document.querySelectorAll(".animal-list section")].map((s) => [...s.querySelectorAll("li small")].map((x) => (/not confirmed|not open/.test(x.textContent) ? 1 : 0)).join(""))); ok(tags.some((x) => x.includes("1")) && tags.every((x) => !/10/.test(x)), "the animal finder puts an unconfirmed place first");
});
test("the planner does not point at parts of a guide that are not there", async (p) => {
  const bare = RECORDS.find((r) => r.access?.status === "unclear" && !r.stays.premium.length && !r.stays.budget.length && !r.stays.homestay_or_government.length && !r.gates.length);
  await p.goto(`${U}/plan?park=${bare.slug}`); await p.waitForSelector(".steps"); ok(await p.locator(".steps a[href$='#stay']").count() === 0 && !/See the park guide/.test(await p.textContent(".steps")), "a link goes nowhere");
});
test("a dot in plain view opens its own place", async (p) => {
  await p.goto(`${U}/`); await ready(p); await p.waitForTimeout(600);
  const clear = await p.evaluate(() => {
    const map = document.querySelector(".map").getBoundingClientRect(), mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
    const names = [...document.querySelectorAll(".mark b")].map((b) => b.getBoundingClientRect()).filter((r) => r.width), big = [...document.querySelectorAll(".mark:not(.minor) .pin")].map((x) => x.getBoundingClientRect()), dots = [...document.querySelectorAll(".mark.minor .pin")].map((x) => x.getBoundingClientRect());
    const apart = (c, r, by) => c[0] < r.left - by || c[0] > r.right + by || c[1] < r.top - by || c[1] > r.bottom + by;
    return dots.map((d) => mid(d)).filter((c, i) => c[0] > map.left + 20 && c[0] < map.right - 80 && c[1] > map.top + 20 && c[1] < map.bottom - 20 && names.every((r) => apart(c, r, 4)) && big.every((r) => apart(c, r, 4)) && dots.every((d, j) => i === j || Math.hypot(mid(d)[0] - c[0], mid(d)[1] - c[1]) > 8)).filter((c) => names.some((r) => !apart(c, r, 14)));
  });
  ok(clear.length > 3, `only ${clear.length} dots to try`);
  for (const [x, y] of clear) {
    await p.mouse.move(x, y);
    await until(p, ([x, y]) => { const e = document.querySelector(".mark.on .pin")?.getBoundingClientRect(); return !!e && Math.hypot(e.x + e.width / 2 - x, e.y + e.height / 2 - y) < 4; }, [x, y], 3000).catch(() => { throw new Error(`the dot at ${Math.round(x)},${Math.round(y)} picks another place`); });
  }
});
test("search finds a guide by any official place it covers", async (p) => {
  const both = RECORDS.find((r) => r.slug === "satpura"), name = both.covers.find((c) => /Bori/.test(c.name)).name;
  await p.goto(`${U}/`); await ready(p); await p.fill("[name=q]", name); await p.waitForSelector(".results a[href='/parks/satpura']"); await until(p, () => document.querySelectorAll(".results li").length < 4);
});
test("no place has a cut-off name", async (p) => {
  await p.goto(`${U}/`); await ready(p); const names = await p.locator(".r-name").allTextContents(), all = RECORDS.map((r) => r.name).join(" ").toLowerCase().split(/[^a-z']+/);
  const bad = names.filter((n) => !/ islets$|\)$/.test(n)).filter((n) => { const last = n.toLowerCase().split(/[^a-z']+/).filter(Boolean).pop(); return last && !all.includes(last); }); ok(bad.length <= 4, `cut off: ${bad}`);
});
test("pages may not send anything to another site, and nothing they need is blocked", async (p) => {
  const blocked = []; p.on("console", (m) => { if (/Content Security Policy/.test(m.text())) blocked.push(m.text().slice(0, 160)); });
  const r = await p.goto(`${U}/parks/gir`); ok(/connect-src 'self' https:\/\/tile/.test(r.headers()["content-security-policy"] || ""), "no policy is sent");
  for (const u of ["/", "/about", "/gallery", "/journal", "/checklist?park=gir", "/trip", "/plan?park=gir"]) { await p.goto(U + u); await p.waitForTimeout(700); }
  ok(!blocked.length, blocked[0]);
  ok(await p.evaluate(() => fetch("https://example.com/").then(() => false, () => true)), "a page could send things out");
});
test("offline: the store of files never drops one that a saved page needs", async (p) => {
  await p.goto(`${U}/`); await worker(p); await p.goto(`${U}/journal`); await p.waitForTimeout(1500);
  const lost = await p.evaluate(async () => {
    const c = await caches.open("wild-static-v2"), pages = await caches.open("wild-pages-v2");
    for (let i = 0; i < 320; i++) await c.put(`/_next/static/old/${i}.js`, new Response("old"));
    await fetch("/_next/static/new.js").catch(() => {}); // a miss, so nothing is trimmed yet
    const real = [...(await (await pages.match("/journal", { ignoreVary: true })).text()).matchAll(/\/_next\/static\/[^"'\\\s<>)]+\.js/g)].map((m) => m[0]);
    await c.delete(real[0]); await fetch(real[0]); await new Promise((r) => setTimeout(r, 1500));
    const kept = (await c.keys()).map((k) => new URL(k.url).pathname);
    return { size: kept.length, lost: real.filter((f) => !kept.includes(f)) };
  });
  ok(!lost.lost.length, `dropped ${lost.lost[0]}`); ok(lost.size <= 340, `nothing was trimmed: ${lost.size}`);
});
test("park guide: thin air, the last stretch and the tick list are easy to find", async (p) => {
  await p.goto(`${U}/parks/gir`); ok(await p.locator(".actions a[href='/checklist?park=gir']").count(), "no tick list button");
  const high = RECORDS.find((r) => r.high_m), walk = RECORDS.find((r) => r.last_part);
  if (high) { await p.goto(`${U}/parks/${high.slug}`); ok(/air is thin/.test(await p.textContent("main")), `${high.slug} says nothing about thin air`); }
  if (walk) { await p.goto(`${U}/parks/${walk.slug}`); ok((await p.textContent("#reach")).includes(walk.last_part), `${walk.slug} does not say how to go the last part`); }
});
// Newer parts of the app keep their tests in tests/parts, one file each.
for (const f of require("node:fs").readdirSync(require("node:path").join(__dirname, "parts")).filter((x) => x.endsWith(".cjs"))) require(`./parts/${f}`)({ test, ok, ready, until, count, worker, kept, middleman, U, RECORDS, COUNT });
test("missing pages and bad addresses get a helpful page", async (p) => { const r = await p.goto(`${U}/parks/atlantis`); ok(r.status() === 404 && /No tracks/.test(await p.textContent("h1")), "default 404"); });

(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all([0, 1, 2, 3, 4, 5].map(async () => {
    while (results.length) {
      const { name, fn } = results.shift(); const c = await b.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: "reduce" }); const p = await c.newPage(); p.setDefaultTimeout(10000);
      const errs = [], t0 = Date.now(); p.on("pageerror", (e) => errs.push(`on ${p.url().replace(U, "")}: ${e.message.slice(0, 160)}`));
      try { await fn(p, c); if (errs.length) throw new Error(`page error: ${errs[0]}`); console.log("ok   ", name, `${((Date.now() - t0) / 1000).toFixed(1)}s`); } catch (e) { bad++; console.log("FAIL ", name, "-", e.message.split("\n")[0]); }
      await c.close();
    }
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
