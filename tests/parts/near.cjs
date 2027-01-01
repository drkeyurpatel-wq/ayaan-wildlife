// Near me: the list and the map by distance, from the visitor or from a city they choose.
module.exports = ({ test, ok, ready, until, count, U, RECORDS, COUNT }) => {
  const HERE = { latitude: 23.0339, longitude: 72.5851 }; // the middle of Ahmedabad
  const allow = async (c, at = HERE) => { await c.grantPermissions(["geolocation"]); await c.setGeolocation(at); };
  const km = (t) => Number(t.replace(/[^\d]/g, ""));
  const order = (p) => p.locator(".results li").evaluateAll((l) => l.map((x) => x.dataset.slug));
  const rows = (p) => p.locator(".results li").evaluateAll((l) => l.map((x) => ({ slug: x.dataset.slug, far: x.querySelector(".r-far")?.textContent, tag: x.querySelector(".r-tag")?.textContent ?? "" })));
  const nearOn = (p) => p.waitForSelector(".near-btn[aria-pressed=true]");
  const state = (slug) => RECORDS.find((r) => r.slug === slug).state;
  const straight = (a, b) => { const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };

  test("near me: the site lets itself ask for a position", async (p) => {
    const r = await p.goto(`${U}/`); ok(!/geolocation=\(\)/.test(r.headers()["permissions-policy"] || ""), "next.config.mjs forbids geolocation, so Near me can never work: it must say geolocation=(self)");
  });
  test("near me: nothing is asked until the button is tapped", async (p, c) => {
    await allow(c); await p.addInitScript(() => { window.asked = 0; const g = navigator.geolocation, real = g.getCurrentPosition.bind(g); g.getCurrentPosition = (...a) => { window.asked++; real(...a); }; });
    await p.goto(`${U}/?from=me`); await ready(p); await p.waitForTimeout(500); ok((await p.evaluate(() => window.asked)) === 0, "asked without a tap"); ok(!(await p.locator(".r-far").count()), "distances without a position"); ok(!/from=/.test(p.url()), "the address still says from=me");
    await p.click(".near-btn"); await nearOn(p); ok((await p.evaluate(() => window.asked)) === 1, "did not ask once");
  });
  test("near me: the nearest parks come first, with the distance and the month on each row", async (p, c) => {
    await allow(c); await p.goto(`${U}/?month=1`); await ready(p); await p.click(".near-btn"); await nearOn(p);
    const list = await rows(p); ok(list.length === COUNT, "some places went missing");
    ok(list.slice(0, 5).every((x) => state(x.slug) === "Gujarat"), `first five: ${list.slice(0, 5).map((x) => x.slug)}`);
    ok(list.every((x) => /^About [\d,]+ km away$/.test(x.far) && x.tag), "a row has no distance or no status");
    const spot = { lat: 23.03, lng: 72.59 }, wrong = list.filter((x) => { const r = RECORDS.find((y) => y.slug === x.slug), d = straight(spot, r.center); return Math.abs(km(x.far) - d) > 7; }); ok(!wrong.length, `wrong distance: ${wrong.slice(0, 3).map((x) => x.slug + x.far)}`);
    ok(/^Parks near you, and how January looks$/.test(await p.textContent("h1")), await p.textContent("h1")); ok((await p.locator(".why:not(.save-first)").count()) === 1 && /straight lines/.test(await p.textContent(".why:not(.save-first)")), "does not say the distance is a straight line");
  });
  test("near me: in each group of distances, places you can go to are above places you cannot", async (p) => {
    await p.goto(`${U}/?month=7&from=ahmedabad`); await ready(p); await nearOn(p);
    const groups = await p.locator(".panel .results").evaluateAll((l) => l.map((u) => [...u.querySelectorAll("li")].map((x) => [/^(Best|Open|Partly|Permit)/.test(x.querySelector(".r-tag").textContent), x.querySelector(".r-far").textContent])));
    const names = await p.locator(".band").allTextContents(); ok(names[0] === "Within 100 km" && groups.length === names.length && groups.length > 4, `groups: ${names}`);
    for (const [i, g] of groups.entries()) { const open = g.map((x) => x[0]); ok(open.lastIndexOf(true) < (open.indexOf(false) === -1 ? 1e9 : open.indexOf(false)), `${names[i]}: closed above open`); for (const on of [true, false]) { const d = g.filter((x) => x[0] === on).map((x) => km(x[1])); ok(d.every((x, j) => !j || x >= d[j - 1]), `${names[i]}: not nearest first`); } }
  });
  test("near me: the map marks where you are and shows the nearest parks", async (p, c) => {
    await allow(c);
    for (const [w, h] of [[1360, 860], [390, 844], [844, 390]]) {
      await p.setViewportSize({ width: w, height: h }); await p.goto(`${U}/?month=1`); await ready(p); await p.click(".near-map"); await nearOn(p); await p.waitForSelector(".you", { state: "attached" }); await p.waitForTimeout(500);
      const o = await p.evaluate((slugs) => { const b = document.querySelector(".map").getBoundingClientRect(), inside = (e) => { const r = e.getBoundingClientRect(); return r.x > b.x && r.x < b.right && r.y > b.y && r.y < b.bottom; }; return { you: inside(document.querySelector(".you")), n: [...document.querySelectorAll(".mark")].filter(inside).length }; });
      ok(o.you, `${w}px: you are off the map`); ok(o.n >= 12 && o.n < 60, `${w}px: ${o.n} parks on the map`);
      const at = await p.evaluate(() => { const m = [...document.querySelectorAll(".mark")].find((e) => e.querySelector("b").textContent === "Thol Lake").getBoundingClientRect(); return [m.x - 4, m.y - 4]; });
      await p.mouse.click(...at); ok(/^About 20 km from you$/.test(await p.locator(".card .far").textContent()), "the card does not say how far");
    }
  });
  test("near me: your position is never in the address, in history or in lasting storage", async (p, c) => {
    await allow(c); await p.addInitScript(() => { for (const k of ["pushState", "replaceState"]) { const real = history[k].bind(history); history[k] = (...a) => { (window.seen ??= []).push(JSON.stringify(a)); real(...a); }; } });
    await p.goto(`${U}/`); await ready(p); await p.click(".near-btn"); await nearOn(p); await p.selectOption("[name=animal]", "lion"); await p.waitForTimeout(300);
    const leak = await p.evaluate(() => [location.href, JSON.stringify(history.state), JSON.stringify({ ...localStorage }), document.cookie, ...(window.seen || [])].filter((x) => /23\.0|72\.5/.test(x ?? ""))); ok(!leak.length, `found in: ${leak}`); ok(/from=me/.test(p.url()), p.url());
    await p.click(".near-row .btn"); ok(!(await p.evaluate(() => JSON.stringify({ ...sessionStorage }))).includes("23.0"), "kept after Stop");
  });
  test("near me: Back returns to the same list, and a new visit to the map starts afresh", async (p, c) => {
    await allow(c); await p.goto(`${U}/`); await ready(p); await p.click(".near-btn"); await nearOn(p); const was = await order(p);
    await p.locator(".panel").evaluate((e) => { e.scrollTop = 1500; }); await p.locator(".results a").nth(12).click(); await p.waitForURL(/parks/); await p.goBack(); await ready(p); await nearOn(p);
    ok((await order(p)).join() === was.join(), "another order after Back"); await p.waitForTimeout(300); ok((await p.locator(".panel").evaluate((e) => e.scrollTop)) > 900, "the list jumped to the top");
    await p.click("nav.top a:has-text('Map')"); await p.waitForSelector(".near-btn[aria-pressed=false]"); ok(!(await p.locator(".you").count()), "the mark stayed on the map");
  });
  test("near me: when the phone refuses, a city does the same job", async (p, c) => {
    await c.clearPermissions(); await p.goto(`${U}/`); await ready(p); await p.click(".near-btn"); await p.waitForFunction(() => /did not share/.test(document.querySelector(".near-say").textContent));
    ok(await p.locator(".near-btn[aria-pressed=false]").count(), "shown as on"); const pick = p.getByLabel("Measure from"); ok((await pick.locator("option").count()) > 70, "no list of cities");
    await pick.selectOption("kochi"); await nearOn(p); ok(/from=kochi/.test(p.url()), p.url()); ok(/^Parks near Kochi/.test(await p.textContent("h1")), await p.textContent("h1")); ok((await rows(p)).slice(0, 4).every((x) => ["Kerala", "Tamil Nadu"].includes(state(x.slug))), "not near Kochi"); ok(!(await p.textContent(".near-say")), "the message stayed");
  });
  test("near me: a phone that cannot tell, or is far from India, is offered the cities too", async (p, c) => {
    await p.addInitScript(() => { navigator.geolocation.getCurrentPosition = (yes, no) => setTimeout(() => no({ code: 2 }), 50); }); await p.goto(`${U}/`); await ready(p); await p.click(".near-btn"); await p.waitForFunction(() => /could not work out/.test(document.querySelector(".near-say").textContent)); await p.getByRole("button", { name: "Not now" }).click(); ok(!(await p.textContent(".near")), "Not now did nothing");
    const q = await c.newPage(); await q.addInitScript(() => { navigator.geolocation.getCurrentPosition = (yes) => setTimeout(() => yes({ coords: { latitude: 51.5, longitude: -0.1 } }), 50); }); await q.goto(`${U}/`); await ready(q); await q.click(".near-btn"); await q.waitForFunction(() => /long way/.test(document.querySelector(".near-say").textContent)); ok(!(await q.locator(".r-far").count()), "sorted by distance from London");
  });
  test("near me: on a phone, the reason is brought into view after a tap on the map button", async (p) => {
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${U}/`); await ready(p); await p.click(".near-map"); await p.waitForFunction(() => /did not share/.test(document.querySelector(".near-say").textContent)); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const r = document.querySelector(".near").getBoundingClientRect(); return r.top > 50 && r.bottom < document.querySelector("nav.tabs").getBoundingClientRect().top; }), "the message is out of sight");
  });
  test("near me: a chosen city survives a reload and Back, and a made-up one is ignored", async (p) => {
    await p.goto(`${U}/?from=ahmedabad`); await ready(p); await nearOn(p); const was = await order(p); await p.reload(); await ready(p); await nearOn(p); ok((await order(p)).join() === was.join(), "lost after a reload");
    await p.locator(".results a").first().click(); await p.waitForURL(/parks/); await p.goBack(); await ready(p); await nearOn(p); ok((await p.getByLabel("Measure from").inputValue()) === "ahmedabad" && (await order(p)).join() === was.join(), "lost after Back");
    await p.goto(`${U}/?from=narnia`); await ready(p); ok(await p.locator(".near-btn[aria-pressed=false]").count(), "a made-up city was accepted");
    await p.click(".near-btn"); await p.waitForSelector(".near select"); const keys = await p.locator(".near select option").evaluateAll((l) => l.map((o) => o.value).filter((v) => v && v !== "me")); ok(new Set(keys).size === keys.length && keys.every((k) => /^[a-z-]+[a-z]$/.test(k)), "two cities share an address");
  });
  test("near me: filters, search, month and visitors all still work with it", async (p) => {
    await p.goto(`${U}/?from=delhi`); await ready(p); await nearOn(p); await p.selectOption("[name=animal]", "tiger"); await p.click(".months button:has-text('Apr')"); await p.getByLabel("Only places that let visitors in").check();
    await until(p, () => /animal=tiger/.test(location.search) && /month=4/.test(location.search) && /visit=1/.test(location.search) && /from=delhi/.test(location.search));
    const list = await rows(p); ok(list.length > 5 && list.length < COUNT / 2, `${list.length} places`); ok(list.every((x) => !/not confirmed|Not open/i.test(x.tag) || !/Visits/.test(x.tag)), "shows places that take no visitors"); ok(/^Where to see tiger near Delhi, and how April looks$/.test(await p.textContent("h1")), await p.textContent("h1"));
    await p.getByText("Clear filters").click(); ok((await count(p)) === COUNT && (await p.locator(".near-btn[aria-pressed=true]").count()), "clearing filters turned Near me off");
    await p.fill("[name=q]", "zzzz"); await p.waitForSelector(".empty"); ok(!(await p.locator(".band").count()), "a heading over nothing");
  });
  test("near me: turning it off brings back the old order and the old view", async (p, c) => {
    await allow(c); await p.goto(`${U}/?month=12`); await ready(p); for (let i = 0; i < 2; i++) { await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(300); }
    const spot = () => p.evaluate(() => { const r = [...document.querySelectorAll(".mark")].find((e) => e.querySelector("b").textContent === "Kanha").getBoundingClientRect(); return [r.x, r.y]; }); const [was, at, title] = [await order(p), await spot(), await p.textContent("h1")];
    for (const off of [".near-btn", ".near-map", ".near-row .btn"]) { await p.click(".near-btn"); await nearOn(p); await p.waitForTimeout(200); ok(Math.abs((await spot())[0] - at[0]) > 20, "the map did not move"); await p.click(off); await p.waitForSelector(".near-btn[aria-pressed=false]"); await p.waitForTimeout(200); const now = await spot(); ok((await order(p)).join() === was.join() && (await p.textContent("h1")) === title && p.url().endsWith("/?month=12"), `${off}: not the old list`); ok(Math.hypot(now[0] - at[0], now[1] - at[1]) < 3, `${off}: not the old view`); }
  });
  test("phone: the filter menus fold behind one button that says how many are set", async (p) => {
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${U}/?animal=lion&state=Gujarat`); await ready(p); const fold = p.locator(".fold"); ok((await fold.textContent()) === "Filters, 2 set", await fold.textContent()); ok(!(await p.locator("[name=animal]").isVisible()), "the menus are open");
    await fold.click(); ok(await p.locator("[name=animal]").isVisible(), "the menus did not open"); await p.selectOption("[name=state]", ""); ok((await fold.textContent()) === "Filters, 1 set", "wrong number");
    await p.setViewportSize({ width: 1360, height: 860 }); await p.goto(`${U}/`); await ready(p); ok((await p.locator("[name=animal]").isVisible()) && !(await fold.isVisible()), "on a computer the menus should be open");
  });
  test("near me: nothing runs off a small screen, with large text too", async (p) => {
    for (const [w, zoom] of [[360, "100%"], [320, "200%"], [360, "200%"], [390, "150%"]]) for (const u of ["/?from=thiruvananthapuram&month=9&animal=lion", "/?from=sri-vijaya-puram-port-blair"]) {
      await p.setViewportSize({ width: w, height: 740 }); await p.goto(U + u); await ready(p); await nearOn(p); await p.addStyleTag({ content: `html{font-size:${zoom}!important}` }); await p.click(".fold"); await p.waitForTimeout(200);
      const o = await p.evaluate((all) => ({ wide: (all ? document.documentElement : document.querySelector("main")).scrollWidth - innerWidth, cut: [...document.querySelectorAll(".find *, .near *:not(option), .r-far, .band, .panel h1, .intro *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth - 2 || (e.matches("button") && e.scrollWidth > e.clientWidth + 1)); }).map((e) => e.className || e.tagName), small: [...document.querySelectorAll(".find button, .near :is(button, select), .near-map")].filter((e) => e.getBoundingClientRect().height < 43).length }), zoom === "100%"); ok(o.wide <= 1 && !o.cut.length && !o.small, `${u} at ${w}px ${zoom}: ${JSON.stringify(o)}`);
    }
  });
};
