// Clicks through the built site in a real browser.
// Run: npm run build && npm start   then, in another window:   npm test
const http = require("node:http");
const { chromium } = require("playwright");
const U = process.env.SITE || "http://localhost:3000";
const only = process.argv[2];
const results = [];
const test = (name, fn) => { if (!only || name.includes(only)) results.push({ name, fn }); };
const ok = (v, msg) => { if (!v) throw new Error(msg); };
const count = (p) => p.locator(".results li").count();
const ready = async (p) => { await p.waitForSelector(".mark", { state: "attached" }); await p.waitForFunction(() => document.querySelector(".months [aria-pressed=true]")); };

/** The same site through a middleman that can go silent ("hang") or answer with an error ("down"). */
async function middleman(fn) {
  const mode = { now: "ok", only: null }, up = new URL(U);
  const srv = http.createServer((q, s) => {
    const hit = !mode.only || q.url.startsWith(mode.only);
    if (hit && mode.now === "hang") return;
    if (hit && mode.now === "down") { s.writeHead(503); return s.end("Service down"); }
    const r = http.request({ host: up.hostname, port: up.port || 80, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } }, (a) => { s.writeHead(a.statusCode, a.headers); a.pipe(s); });
    r.on("error", () => s.destroy()); q.pipe(r);
  });
  await new Promise((r) => srv.listen(0, r));
  try { await fn(`http://localhost:${srv.address().port}`, mode); } finally { srv.closeAllConnections(); srv.close(); }
}
const kept = (p, path) => p.waitForFunction(async (x) => { for (const k of await caches.keys()) if (k.startsWith("wild-pages") && (await (await caches.open(k)).match(x))) return true; return false; }, path);
const worker = async (p) => { await p.waitForFunction(() => navigator.serviceWorker.controller); };
const pins = (p) => p.evaluate(() => { const b = document.querySelector(".map").getBoundingClientRect(); const all = [...document.querySelectorAll(".mark")].filter((m) => { const r = m.getBoundingClientRect(); return r.x > b.x + 20 && r.x < b.right - 20 && r.y > b.y + 20 && r.y < b.bottom - 20; }); return { all: all.length, named: all.filter((m) => /lab-/.test(m.className)).length, size: parseFloat(document.querySelector(".map").style.getPropertyValue("--pin")) }; });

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
test("save all: one page that never answers does not block the button", async (p) => middleman(async (S, mode) => {
  await p.goto(`${S}/`); await ready(p); await worker(p); await p.waitForTimeout(1500); mode.only = "/parks/gir"; mode.now = "hang";
  await p.click("text=Save all guides"); await p.waitForFunction(() => /did not download/.test(document.querySelector(".offline [role=status]").textContent), null, { timeout: 60000 });
  ok(/1 did not/.test(await p.locator(".offline [role=status]").textContent()), "wrong count"); ok(await p.locator(".offline .btn").isEnabled(), "button stuck");
}));
test("guides saved by an earlier version are carried over", async (p) => {
  await p.goto(`${U}/`); await ready(p); await worker(p); await p.waitForTimeout(4500);
  await p.evaluate(async () => { const c = await caches.open("wild-india-v1"); await c.put("/parks/kanha", new Response("<h1>old</h1>", { headers: { "content-type": "text/html" } })); });
  await p.reload(); await kept(p, "/parks/kanha"); await p.waitForFunction(async () => !(await caches.keys()).includes("wild-india-v1"));
});
test("map: zoom survives a resize, and names follow a drag", async (p) => {
  await p.goto(`${U}/`); await ready(p); for (let i = 0; i < 2; i++) { await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(400); }
  const a = await pins(p); await p.setViewportSize({ width: 1300, height: 800 }); await p.waitForTimeout(400); ok((await pins(p)).size === a.size, "zoom was lost");
  await p.mouse.move(700, 300); await p.mouse.down(); await p.mouse.move(380, 330, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(900);
  const b = await pins(p); ok(b.all > 5 && b.named / b.all > 0.6, `${b.named} of ${b.all} pins have names after a drag`);
});
test("map: tapping a name opens that park", async (p) => {
  await p.goto(`${U}/`); await ready(p); await p.waitForTimeout(400);
  const names = await p.evaluate(() => [...document.querySelectorAll(".mark.lab-r b, .mark.lab-l b")].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, r.x + r.width * 0.75, r.y + r.height / 2]; })); let bad = 0;
  for (const [n, x, y] of names) { await p.mouse.click(x, y); if ((await p.locator(".card h2").textContent({ timeout: 800 }).catch(() => "")) !== n) bad++; await p.keyboard.press("Escape"); await p.waitForTimeout(20); }
  ok(names.length > 20 && bad <= names.length * 0.1, `${bad} of ${names.length} names opened nothing or another park`);
});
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
test("bird routes: the list of routes never hides the parks, and can be closed", async (p) => {
  for (const [w, h] of [[360, 740], [768, 1024], [1024, 768], [1360, 860]]) {
    await p.setViewportSize({ width: w, height: h }); await p.goto(`${U}/?birds=1&month=12`); await ready(p); await p.waitForSelector(".flykey"); await p.waitForTimeout(300);
    const n = await p.evaluate(() => { const k = document.querySelector(".flykey").getBoundingClientRect(); return [...document.querySelectorAll(".mark")].filter((m) => { const r = m.getBoundingClientRect(); return r.x > k.x && r.x < k.right && r.y > k.y && r.y < k.bottom; }).length; });
    ok(n === 0, `${n} pins are under the list at ${w}px`);
  }
  await p.click(".flykey .close"); ok((await p.locator(".flykey").count()) === 0 && (await p.locator(".fly").count()) > 0, "closing the list should keep the routes");
});
test("what you choose before the page is ready is kept", async (p) => {
  await p.route(/_next\/static\/.*\.js/, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await p.goto(`${U}/`, { waitUntil: "commit" }); await p.waitForSelector("[name=q]"); await p.fill("[name=q]", "gir"); await p.selectOption("[name=animal]", "lion"); await ready(p); await p.waitForTimeout(300);
  ok((await p.inputValue("[name=q]")) === "gir" && (await p.inputValue("[name=animal]")) === "lion" && (await count(p)) === 1, "early choices were lost");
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
  t = await plan("kanha", 1); ok(/woollen/.test(t), "no warm clothes for Kanha"); t = await plan("pin-valley", 1); ok(/off season/.test(t) && !/is closed/.test(t), "Pin Valley is not officially closed");
  const names = (await p.locator("select >> nth=0").locator("option").allTextContents()).slice(1); ok(names.join() === [...names].sort((a, b) => a.localeCompare(b)).join(), "park menu is out of order");
});
test("animals: the best-known places come first", async (p) => {
  await p.goto(`${U}/animals`); const t = await p.locator("#crocodile > ul").textContent(); ok(/^Bhitarkanika/.test(t) && !/Rarely/.test(t), t.slice(0, 80));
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
  await p.goto(`${U}/?animal=lion`); await ready(p); ok((await count(p)) === 1, "lion should be one park");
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
test("every page fits a small phone, with large text too", async (p) => {
  const bad = [];
  for (const [w, zoom] of [[360, "100%"], [390, "150%"], [360, "175%"], [390, "200%"]]) {
    await p.setViewportSize({ width: w, height: 740 });
    for (const u of ["/", "/animals", "/plan?park=gir", "/plan?park=kaziranga", "/about", "/parks/silent-valley", "/parks/kaziranga", "/parks/corbett", "/parks/national-chambal"]) {
      await p.goto(U + u); await p.addStyleTag({ content: `html{font-size:${zoom}!important}` }); await p.waitForTimeout(150);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 1) bad.push(`${u} at ${w}px ${zoom}: ${o}px too wide`);
    }
  }
  ok(!bad.length, bad.join("; "));
});
test("buttons and links are big enough to tap", async (p) => {
  await p.setViewportSize({ width: 390, height: 844 }); const bad = [];
  for (const u of ["/", "/plan?park=gir", "/parks/gir"]) {
    await p.goto(U + u); await p.waitForTimeout(500);
    bad.push(...await p.evaluate((u) => [...document.querySelectorAll("button,select,input:not([type=checkbox]),.btn,nav a,.go,.stays a,summary,.results a,.crumbs a")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 43 && getComputedStyle(e).visibility !== "hidden"; }).map((e) => `${u} ${e.className || e.tagName} "${e.textContent.slice(0, 20)}" ${Math.round(e.getBoundingClientRect().height)}px`), u));
  }
  ok(!bad.length, [...new Set(bad)].slice(0, 8).join("; "));
});
test("offline: saved guides open styled, by tapping and by address", async (p, c) => {
  await p.goto(`${U}/`); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
  await p.click("text=Save all guides"); await p.waitForFunction(() => /are saved|did not/.test(document.querySelector(".offline [role=status]").textContent), null, { timeout: 60000 });
  ok(/^All/.test(await p.locator(".offline [role=status]").textContent()), await p.locator(".offline [role=status]").textContent());
  const cdp = await c.newCDPSession(p); await cdp.send("Network.clearBrowserCache"); await c.setOffline(true);
  await p.reload(); await ready(p);
  await p.locator(".results a").nth(30).click(); await p.waitForURL(/parks/, { timeout: 8000 }); await p.waitForSelector(".hero h1");
  ok((await p.evaluate(() => getComputedStyle(document.querySelector(".bar")).backgroundColor)) === "rgb(43, 29, 18)", "guide opened without its styles");
  await p.goto(`${U}/plan?park=gir`); await p.waitForSelector(".verdict");
  await p.goto(`${U}/parks/not-a-park`); ok(/not saved here/.test(await p.textContent("h1")), "no offline message for an unsaved page");
});
test("missing pages and bad addresses get a helpful page", async (p) => { const r = await p.goto(`${U}/parks/atlantis`); ok(r.status() === 404 && /No tracks/.test(await p.textContent("h1")), "default 404"); });

(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (results.length) {
      const { name, fn } = results.shift(); const c = await b.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: "reduce" }); const p = await c.newPage(); p.setDefaultTimeout(10000);
      const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 160)));
      try { await fn(p, c); if (errs.length) throw new Error(`page error: ${errs[0]}`); console.log("ok   ", name); } catch (e) { bad++; console.log("FAIL ", name, "-", e.message.split("\n")[0]); }
      await c.close();
    }
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
