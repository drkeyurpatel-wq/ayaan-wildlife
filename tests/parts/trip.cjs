// The trip across several parks: /trip.
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");

/** Loads a file from lib/ by turning its TypeScript into plain JavaScript first, so the sums can be tested without a page. */
const loaded = {};
function lib(name) {
  if (loaded[name]) return loaded[name];
  const ts = require("typescript"), code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../../lib", `${name}.ts`), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  loaded[name] = mod.exports;
  vm.runInThisContext(`(function(exports, require, module) {${code}\n})`)(mod.exports, (f) => lib(f.replace("./", "")), mod);
  return mod.exports;
}
/** Every order of a list. */
const orders = (l) => (l.length < 2 ? [l] : l.flatMap((x, i) => orders([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r])));

module.exports = ({ test, ok, until, worker, kept, U, RECORDS }) => {
  const GUJARAT = "/trip?from=ahmedabad&on=2027-02-06&stops=gir.2,velavadar.1";
  const open = async (p, link) => { await p.goto(U + link); await p.waitForSelector("[data-stop]"); };
  const order = (p) => p.locator("[data-stop]").evaluateAll((l) => l.map((x) => x.dataset.stop));
  const stop = (p, slug) => p.locator(`[data-stop="${slug}"]`);
  const text = async (p, css) => (await p.locator(css).textContent()).replace(/\s+/g, " ");
  const places = RECORDS.filter((r) => r.access?.status !== "no_visits").map((r) => ({ slug: r.slug, short: r.name, lat: r.center.lat, lng: r.center.lng, open_months: r.season.open_months ?? [], best_months: r.season.best_months ?? [], access: r.access?.status }));

  test("trip: the best order is never beaten by any other order", async () => {
    const T = lib("trip"); let seed = 7; const dice = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 40; round++) {
      const six = []; while (six.length < 6) { const p = places[dice(places.length)]; if (!six.includes(p)) six.push(p); }
      const start = round % 5 ? T.startOf(["delhi", "ahmedabad", "kochi", "guwahati"][round % 4]) : null, back = round % 2 === 0, at = (s) => six.find((p) => p.slug === s);
      const mine = T.sortStops(six.map((p) => ({ slug: p.slug, nights: 1 })), start, back, at).map((s) => at(s.slug));
      ok(new Set(mine).size === 6, "a stop was lost or doubled");
      const ours = T.totalCost(start, mine, back), least = Math.min(...orders(six).map((o) => T.totalCost(start, o, back)));
      ok(Math.abs(ours - least) < 1e-6, `${six.map((p) => p.slug)}: ${ours} hours, but ${least} is possible`);
    }
    const eight = places.slice(0, 8), from = Date.now(); T.sortStops(eight, T.startOf("delhi"), true, (s) => eight.find((p) => p.slug === s)); ok(Date.now() - from < 200, "8 stops took too long");
  });
  test("trip: weekly closing notes and booking notes are read with care", async () => {
    const T = lib("trip"), days = (s) => T.closedDays(s).join();
    for (const [note, want] of [["Wednesday afternoon in the core zones. Buffer zones stay open.", "3"], ["None. Open Monday to Sunday", ""], ["Official Nalabana boat runs Friday, Saturday and Sunday only", ""], ["The Gir Jungle Trail runs every day. Devalia Safari Park is closed every Wednesday.", "3"], ["Bansbari Range closed every Tuesday; Bhuyanpara Range reported closed every Thursday", "2,4"]]) ok(days(note) === want, `"${note}" gave days ${days(note)}`);
    for (const [note, want] of [["Dates open about 45 days ahead on the booking calendar", 45], ["Opens 120 days ahead at 11:00 and closes at 17:00 the day before.", 120], ["Opens three months ahead and closes two hours before the slot", 90], ["Apply at least one day before", null], ["Was up to 90 days ahead on the official website. It may now be one month", null], ["None needed. Just walk in.", null]]) ok(T.daysAhead(note) === want, `"${note}" gave ${T.daysAhead(note)}`);
    ok(T.addDays("2027-02-28", 1) === "2027-03-01" && T.addDays("2028-02-28", 1) === "2028-02-29" && T.nextSaturday("2027-01-02") === "2027-01-09", "dates are wrong");
  });
  test("trip: there are ready-made trips in every month, and none has a closed park", async () => {
    const T = lib("trip"), at = (s) => { const r = RECORDS.find((x) => x.slug === s); return r && { ...places.find((p) => p.slug === s), partly_open: r.season.partly_open, no_official_closure: r.season.no_official_closure }; };
    for (let m = 1; m <= 12; m++) {
      const all = T.readyTrips(`2027-${String(m).padStart(2, "0")}-05`, at); ok(all.length >= 2, `only ${all.length} in month ${m}`);
      for (const r of all) for (const s of T.timetable(r.trip, T.startOf(r.trip.from), at).stays) ok(T.openFor(s.place, s.arrive, s.nights), `${r.title}: ${s.place.slug} is closed`);
    }
  });
  test("trip: a first visit offers three ready-made trips, and one opens with a tap", async (p) => {
    await p.goto(`${U}/trip`); await p.waitForSelector(".ready li"); ok((await p.locator(".ready li").count()) === 3, "not three");
    await p.locator(".ready button").first().click(); await p.waitForSelector("[data-stop]"); ok((await order(p)).length >= 2 && /days/.test(await text(p, "#totals")), "the trip did not open");
    await until(p, () => document.querySelectorAll("#base-map path").length === 5 && document.querySelectorAll(".route-map .stop-pin").length >= 2);
  });
  test("trip: changing the nights moves the dates that follow", async (p) => {
    await open(p, GUJARAT); const second = (await order(p))[1], first = (await order(p))[0], when = () => stop(p, second).locator(".when").textContent(), before = await when(), end = await text(p, "#totals + p");
    await stop(p, first).getByRole("button", { name: /One more night/ }).click();
    await until(p, ([s, t]) => document.querySelector(`[data-stop="${s}"] .when`).textContent !== t, [second, before]); ok((await text(p, "#totals + p")) !== end, "the last day did not move");
    for (let i = 0; i < 9; i++) await stop(p, first).getByRole("button", { name: /One more night/ }).click({ force: true }); ok((await stop(p, first).locator("output").textContent()) === "7 nights", "more than 7 nights");
  });
  test("trip: a closed park warns, and can be swapped for one that is open", async (p) => {
    await open(p, "/trip?from=jaipur&on=2027-07-10&stops=ranthambore.2,hemis.2"); ok(/Closed in July/.test(await stop(p, "ranthambore").textContent()), "no warning"); ok(!/Closed in/.test(await stop(p, "hemis").textContent()), "warned about an open park");
    await p.getByRole("button", { name: /^Swap for/ }).first().click(); await until(p, () => !document.querySelector('[data-stop="ranthambore"]')); ok((await order(p)).length === 2 && !(await p.locator(".alert.shut").count()), "the swap is closed too");
    await p.getByRole("button", { name: "Swap it back" }).click(); await stop(p, "ranthambore").waitFor();
  });
  test("trip: the yearly closure is checked to the day, not only to the month", async (p) => {
    await open(p, "/trip?from=ahmedabad&on=2027-06-20&stops=gir.2"); ok(/Closed on/.test(await stop(p, "gir").textContent()), "20 June is inside Gir's closure, but there is no warning");
    await p.goto(`${U}/trip?from=ahmedabad&on=2027-06-05&stops=gir.2`); await p.getByRole("button", { name: "Open the shared trip" }).click(); await stop(p, "gir").waitFor(); await until(p, () => !/Closed on/.test(document.querySelector('[data-stop="gir"]').textContent));
  });
  test("trip: a shared link opens the same trip for a friend", async (p, c) => {
    await open(p, GUJARAT.replace("gir.2", "gir.3") + ",little-rann-of-kutch.2&back=0"); await p.evaluate(() => { Object.defineProperty(navigator, "share", { value: undefined }); Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.sent = t; } } }); });
    await p.getByRole("button", { name: "Share this trip" }).click(); await until(p, () => !!window.sent); const link = await p.evaluate(() => window.sent), mine = [await order(p), await text(p, ".route"), await text(p, "#totals + p")];
    const friend = await (await c.browser().newContext()).newPage(); await friend.goto(link); await friend.waitForSelector("[data-stop]");
    const theirs = [await order(friend), await text(friend, ".route"), await text(friend, "#totals + p")]; await friend.context().close(); ok(JSON.stringify(mine) === JSON.stringify(theirs), "the friend sees another trip");
  });
  test("trip: a shared link does not overwrite a trip of your own", async (p) => {
    await open(p, GUJARAT); await p.waitForURL(`${U}/trip`);
    await p.goto(`${U}/trip?from=nagpur&on=2027-03-06&stops=pench.2,kanha.2`); await p.waitForSelector(".guest"); const kept = () => p.evaluate(() => JSON.parse(localStorage.getItem("wild-india-trip")).trip.stops.map((s) => s.slug).sort().join());
    ok((await kept()) === "gir,velavadar", "overwritten before the answer"); await p.getByRole("button", { name: "Keep my trip" }).click(); await p.waitForSelector("[data-stop]"); ok((await order(p)).sort().join() === "gir,velavadar", "lost my trip");
    await p.goto(`${U}/trip?from=nagpur&on=2027-03-06&stops=pench.2,kanha.2`); await p.getByRole("button", { name: "Open the shared trip" }).click(); await stop(p, "kanha").waitFor(); ok((await kept()) === "kanha,pench", "the shared trip was not kept");
    await p.reload(); await p.getByRole("button", { name: "Bring it back" }).click(); await stop(p, "gir").waitFor(); ok((await kept()) === "gir,velavadar", "my trip did not come back");
  });
  test("trip: islands are reached by a flight, drawn as a dotted line", async (p) => {
    await open(p, "/trip?from=chennai&on=2027-02-06&stops=mahatma-gandhi-marine.3"); ok(/A flight/.test(await text(p, ".route")), "no flight"); await p.waitForSelector(".leg.flight", { state: "attached" });
    ok(!(await p.locator(".result a[href*='google.com/maps']").count()), "offers a road route to an island");
    await p.getByRole("button", { name: "Start again" }).click(); await p.waitForSelector(".ready"); await open(p, GUJARAT); ok(/waypoints=/.test(await p.locator(".result a[href*='google.com/maps']").getAttribute("href")), "no route in Google Maps");
  });
  test("trip: your own order stays until you ask for the best one", async (p) => {
    await open(p, "/trip?from=nagpur&on=2027-03-06&stops=pench.2,kanha.2,bandhavgarh.1,tadoba.2"); if (await p.getByRole("button", { name: "Best order" }).count()) await p.getByRole("button", { name: "Best order" }).click();
    const best = await order(p); await stop(p, best[3]).getByRole("button", { name: /earlier$/ }).click(); const mine = [best[0], best[1], best[3], best[2]].join(); ok((await order(p)).join() === mine, "did not move");
    await stop(p, best[0]).getByRole("button", { name: /One more night/ }).click(); await p.reload(); await p.waitForSelector("[data-stop]"); ok((await order(p)).join() === mine, "my order was lost");
    await p.getByRole("button", { name: "Best order" }).click(); ok((await order(p)).join() === best.join(), "did not go back to the best order");
  });
  test("trip: a stop can be dragged", async (p) => {
    await open(p, GUJARAT); const [a, b] = await order(p), grip = stop(p, a).locator(".grip"); await grip.scrollIntoViewIfNeeded(); const g = await grip.boundingBox(), to = await stop(p, b).boundingBox();
    await p.mouse.move(g.x + 20, g.y + 20); await p.mouse.down(); await p.mouse.move(g.x + 20, to.y + to.height / 2 + 30, { steps: 12 }); await p.mouse.up(); ok((await order(p)).join() === [b, a].join(), "it did not move");
  });
  test("trip: a one-park plan can be added to a trip", async (p) => {
    await p.goto(`${U}/plan?park=gir`); await p.waitForSelector(".verdict"); await p.getByLabel("Month").selectOption("3"); await p.getByRole("link", { name: "Add to a trip with other parks" }).click(); await stop(p, "gir").waitFor(); ok(/ Mar/.test(await stop(p, "gir").locator(".when").textContent()), "not in the chosen month");
    ok((await p.locator(".trip-switch [aria-current]").textContent()) === "Several parks", "the switch is wrong"); await p.getByRole("link", { name: "One park" }).click(); await p.waitForURL(/\/plan/);
  });
  test("trip: places with no visitors are not offered, and unclear ones are marked", async (p) => {
    const no = RECORDS.find((r) => r.access?.status === "no_visits"), ask = RECORDS.find((r) => r.access?.status === "unclear");
    await p.goto(`${U}/trip?stops=${no.slug}.2`); await p.waitForSelector(".ready"); ok(!(await p.locator("[data-stop]").count()) && /no parks we know/.test(await text(p, ".said")), "opened a place that lets nobody in");
    await open(p, `/trip?stops=${ask.slug}.2`); ok(/Visits not confirmed/.test(await stop(p, ask.slug).textContent()), "not marked");
  });
  test("trip: works with no signal after the first visit", async (p, c) => {
    await p.goto(`${U}/`); await worker(p); await kept(p, "/trip"); await c.setOffline(true);
    await open(p, GUJARAT); ok((await order(p)).length === 2, "no trip"); await until(p, () => document.querySelectorAll("#base-map path").length === 5); ok(await p.evaluate(() => getComputedStyle(document.querySelector(".knob")).position === "absolute"), "shown without its styles");
  });
  test("trip: fits a small phone, with large text too, and buttons are big enough", async (p) => {
    await p.goto(`${U}/trip`); const bad = [];
    for (const [w, zoom] of [[360, "100%"], [390, "150%"], [320, "200%"]]) for (const u of ["/trip", "/trip?from=delhi&on=2027-07-03&stops=ranthambore.2,pench-maharashtra.3,nicobar-sanctuaries.1,nagarjunsagar-srisailam.2"]) {
      await p.evaluate(() => localStorage.removeItem("wild-india-trip")); await p.setViewportSize({ width: w, height: 740 }); await p.goto("about:blank"); await p.goto(U + u); await p.waitForSelector(".basics"); await p.addStyleTag({ content: `html{font-size:${zoom}!important}` }); await p.waitForTimeout(250);
      const o = await p.evaluate(() => { const m = document.querySelector("main"); return m.scrollWidth - m.clientWidth; }); if (o > 1) bad.push(`${u} at ${w}px ${zoom}: ${o}px too wide`);
      if (zoom === "100%") bad.push(...await p.evaluate(() => [...document.querySelectorAll("main :is(button, select, input:not([type=checkbox]), .btn, .links a, .trip-switch a)")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43 || r.width < 28); }).map((e) => `small: ${e.textContent || e.tagName}`)));
    }
    ok(!bad.length, bad.slice(0, 5).join("; "));
  });
  test("trip: everything can be done with the keyboard alone", async (p) => {
    await p.goto(`${U}/trip`); await p.waitForSelector(".basics"); const on = () => p.evaluate(() => document.activeElement.getAttribute("aria-label") || document.activeElement.getAttribute("role") || document.activeElement.textContent);
    const tabTo = async (want) => { for (let i = 0; i < 90; i++) { await p.keyboard.press("Tab"); if (want.test(await on())) return; } throw new Error(`Tab never reached ${want}`); };
    await tabTo(/^Choose a city/); await p.keyboard.type("Nagp"); await tabTo(/^combobox$/);
    await p.keyboard.type("kanh"); await p.keyboard.press("Enter"); await stop(p, "kanha").waitFor(); await p.locator("[role=combobox]").focus();
    await p.keyboard.type("pench"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await until(p, () => document.querySelectorAll("[data-stop]").length === 2); ok((await order(p)).some((s) => s === "pench-maharashtra"), "the arrow keys did not choose the second park");
    await p.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); }); await tabTo(/^Move .* later$/); const before = await order(p); await p.keyboard.press("Enter"); await until(p, (b) => [...document.querySelectorAll("[data-stop]")].map((x) => x.dataset.stop).join() !== b, before.join()); ok(/^Move .* later$/.test(await on()), "the focus was lost");
    await tabTo(/^Remove/); await p.keyboard.press("Enter"); await until(p, () => document.querySelectorAll("[data-stop]").length === 1); ok(/park/.test(await on()), `the focus went to "${await on()}"`);
  });
};
