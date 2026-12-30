// Clicks through the built site in a real browser.
// Run: npm run build && npm start   then, in another window:   npm test
const { chromium } = require("playwright");
const U = process.env.SITE || "http://localhost:3000";
const only = process.argv[2];
const results = [];
const test = (name, fn) => { if (!only || name.includes(only)) results.push({ name, fn }); };
const ok = (v, msg) => { if (!v) throw new Error(msg); };
const count = (p) => p.locator(".results li").count();
const ready = async (p) => { await p.waitForSelector(".mark", { state: "attached" }); await p.waitForFunction(() => document.querySelector(".months [aria-pressed=true]")); };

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
  for (const [w, zoom] of [[360, "100%"], [390, "150%"]]) {
    await p.setViewportSize({ width: w, height: 740 });
    for (const u of ["/", "/animals", "/plan?park=gir", "/about", "/parks/kaziranga", "/parks/corbett", "/parks/national-chambal"]) {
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
