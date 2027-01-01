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
    const T = lib("trip"), at = (s) => { const r = RECORDS.find((x) => x.slug === s); return r ? { ...places.find((p) => p.slug === s), warn: r.alert, partly_open: r.season.partly_open, no_official_closure: r.season.no_official_closure, closed_dates: r.season.closed_dates ?? T.closureDates(r.season.closed_period) } : T.TOWNS.find((x) => x.slug === s); };
    for (let m = 1; m <= 12; m++) {
      const all = T.readyTrips(`2027-${String(m).padStart(2, "0")}-05`, at); ok(all.length >= 2, `only ${all.length} in month ${m}`);
      for (const r of all) {
        const { stays, legs } = T.timetable(r.trip, T.startOf(r.trip.from), at);
        for (const s of stays) ok(T.openFor(s.place, s.arrive, s.nights) && !s.place.warn, `${r.title}: ${s.place.slug} is closed or has an alert`);
        for (const l of legs) ok(!l.total && !l.snow && (l.how === "road" || l.hills), `${r.title}: a day with too much driving`);
        // Nobody goes up to sleep above 4,000 m without two nights high up first.
        for (const [i, s] of stays.entries()) if (/^(changthang|kibber)$/.test(s.place.slug)) ok(stays.slice(0, i).filter((x) => x.place.town).reduce((n, x) => n + x.nights, 0) >= 2, `${r.title}: no rest before ${s.place.slug}`);
      }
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
    await open(p, "/trip?from=jaipur&on=2027-07-10&stops=ranthambore.2,hemis.2"); ok(/Closed from 1 July to 30 September/.test(await stop(p, "ranthambore").textContent()), "no warning"); ok(!/Closed (in|from)/.test(await stop(p, "hemis").textContent()), "warned about an open park");
    await p.getByRole("button", { name: /^Swap for/ }).first().click(); await until(p, () => !document.querySelector('[data-stop="ranthambore"]')); ok((await order(p)).length === 2 && !(await p.locator(".alert.shut").count()), "the swap is closed too");
    await p.getByRole("button", { name: "Swap it back" }).click(); await stop(p, "ranthambore").waitFor();
  });
  test("trip: the yearly closure is checked to the day, not only to the month", async (p) => {
    await open(p, "/trip?from=ahmedabad&on=2027-06-20&stops=gir.2"); ok(/Closed from 16 June to 15 October/.test(await stop(p, "gir").textContent()), "20 June is inside Gir's closure, but there is no warning");
    await p.goto(`${U}/trip?from=ahmedabad&on=2027-06-05&stops=gir.2`); await p.getByRole("button", { name: "Open the shared trip" }).click(); await stop(p, "gir").waitFor(); await until(p, () => !/Closed from/.test(document.querySelector('[data-stop="gir"]').textContent));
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

  /** A made-up park, for the rules that depend on what a record says. */
  const park = (more) => ({ slug: "a", name: "A", short: "A", state: "Gujarat", lat: 22, lng: 72, open_months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], best_months: [], ...more });
  const words = (p, arrive, nights = 1, now = "2027-01-01", first) => lib("trip").warningsFor({ place: p, arrive, leave: arrive, nights }, now, first).map((w) => `${w.lead} ${w.text}`).join(" ");
  test("trip: closed dates count to the day, also over New Year, and a day visit counts as a day", async () => {
    const T = lib("trip"), june = park({ closed_dates: [["06-16", "10-15"]] }), xmas = park({ closed_dates: [["12-25", "01-05"]] });
    for (const [p, day, nights, shut] of [[june, "2027-06-15", 1, false], [june, "2027-06-15", 2, true], [june, "2027-06-16", 0, true], [june, "2027-10-15", 0, true], [june, "2027-10-16", 2, false], [xmas, "2027-12-24", 1, false], [xmas, "2027-12-31", 0, true], [xmas, "2028-01-05", 0, true], [xmas, "2028-01-06", 2, false]])
      ok(T.openFor(p, day, nights) === !shut && /Closed from/.test(words(p, day, nights)) === shut, `${day}, ${nights} nights: should be ${shut ? "closed" : "open"}`);
    const vague = park({ open_months: [10, 11, 12, 1, 2, 3, 4, 5, 6], closing: "Shut in the monsoon, from mid-June" });
    ok(/Check the exact closing dates.*mid-June/.test(words(vague, "2027-06-03")) && !T.openFor(vague, "2027-06-03", 1) && !T.openFor(vague, "2027-10-20", 1) && T.openFor(vague, "2027-01-10", 2), "the first and last open month are not treated with care");
  });
  test("trip: a stop alert comes first and whole, and such a park is never suggested", async () => {
    const T = lib("trip"), long = `${"People have been hurt here. ".repeat(12)}Do not go without asking the police.`, bad = park({ slug: "bad", alert_stop: true, alert: true, warn: long, best_months: [1] }), closed = park({ slug: "c", lat: 22.1, closed_dates: [["01-01", "01-31"]] });
    const all = T.warningsFor({ place: bad, arrive: "2027-01-10", leave: "2027-01-12", nights: 2 }, "2027-01-01"); ok(all[0].kind === "stop" && all[0].text === long, "the alert is not first, or not whole");
    const trip = { from: "ahmedabad", on: "2027-01-10", back: true, stops: [], own: false }, at = () => closed;
    ok(!T.suggestions(trip, T.startOf("ahmedabad"), [bad], at).length && !T.suggestions({ ...trip, stops: [{ slug: "c", nights: 1 }] }, T.startOf("ahmedabad"), [bad], at).length && !T.swapsFor({ place: closed, arrive: "2027-01-10", leave: "2027-01-11", nights: 1 }, [bad], ["c"]).length, "it was suggested");
  });
  test("trip: permits, thin air and the last part are told, each in full only once", async () => {
    for (const state of ["Arunachal Pradesh", "Nagaland", "Mizoram", "Manipur", "Lakshadweep", "Sikkim", "Ladakh"]) ok(/permit/i.test(words(park({ state }), "2027-02-01")) && /other countries/.test(words(park({ state }), "2027-02-01")), `no permit word for ${state}`);
    ok(!/permit/i.test(words(park({ state: "Nagaland" }), "2027-02-01", 1, "2027-01-01", { state: false, high: false })), "the state's rule is said twice");
    const high = park({ high_m: 4522, last_part: "The road ends at Pulna" }); ok(/about 4,500 m.*Ask a doctor/.test(words(high, "2027-07-01")) && /The last part: The road ends at Pulna\./.test(words(high, "2027-07-01")) && !/doctor/.test(words(high, "2027-07-01", 1, "2027-01-01", { state: false, high: false })), "high places are not explained");
  });
  test("trip: the booking line fits how soon the trip is", async () => {
    const p = park({ book: "Opens 90 days ahead" }), at = (day) => words(p, day, 1, "2027-01-10");
    ok(/phone first/.test(at("2027-01-12")) && /full by now/.test(at("2027-01-20")) && /already open/.test(at("2027-02-20")) && /booking opens about 1 Mar/.test(at("2027-05-30")) && !/Booking/.test(at("2027-01-05")), "the wrong words");
  });
  test("trip: a far drive takes the days it needs, and no far station is named", async () => {
    const T = lib("trip"), at = (s) => ({ kibber: park({ slug: "kibber", short: "Kibber", lat: 32.33, lng: 78.01, high_m: 4270 }), gir: park({ slug: "gir", short: "Gir", lat: 21.17, lng: 70.6, rail: ["Sasan Gir", 1] }), lake: park({ slug: "lake", short: "Lake", lat: 23.13, lng: 72.4 }), ross: park({ slug: "ross", short: "Ross", lat: 13.3, lng: 93.07 }) })[s];
    const table = (from, stops) => T.timetable({ from, on: "2027-06-01", back: true, stops: stops.map(([slug, nights]) => ({ slug, nights })), own: true }, T.startOf(from), at);
    const spiti = table("shimla", [["kibber", 1]]), home = spiti.legs[1]; ok(home.nights === 2 && !/train|flight/.test(T.rideAdvice(home, at("kibber"), null)) && /2 nights on the way/.test(T.rideAdvice(home, at("kibber"), null)), "Kibber to Shimla is not split");
    const rail = table("delhi", [["gir", 1]]); ok(/Take a train, .*Sasan Gir, about 1 km/.test(T.rideAdvice(rail.legs[0], null, at("gir"))) && rail.stays[0].arrive === "2027-06-02", "Delhi to Gir");
    ok(table("kolkata", [["ross", 1]]).stays[0].arrive === "2027-06-03", "an island far from the airport needs two days");
    const day = table("ahmedabad", [["lake", 0], ["gir", 1]]); ok(day.stays[0].arrive === day.stays[1].arrive && day.days === 2 && T.dayByDay(day, T.startOf("ahmedabad")).some((d) => /Day visit/.test(d.text)), "a day visit takes a night");
  });
  test("trip: a very long way is by air, or the train takes more nights", async () => {
    const T = lib("trip"), kochi = { lat: 9.93, lng: 76.27 }, both = park({ lat: 26.58, lng: 93.17, rail: ["Jakhalabandha", 40], air: ["Jorhat", 105] }), rail = park({ ...both, air: undefined }), leg = (a, b) => ({ ...T.legBetween(a, b), on: "2027-02-06" });
    const air = leg(kochi, both), slow = leg(kochi, rail), near = leg({ lat: 28.61, lng: 77.21 }, both);
    ok(air.nights === 1 && /Take a flight,/.test(T.rideAdvice(air, null, both)) && !/train|station/.test(T.rideAdvice(air, null, both)), T.rideAdvice(air, null, both));
    ok(slow.nights >= 2 && T.rideAdvice(slow, null, rail).includes(`Take a train, and plan ${slow.nights} nights on it.`), T.rideAdvice(slow, null, rail));
    const day = leg({ lat: 22.57, lng: 88.36 }, both); ok(near.km > 1500 && day.km < 1500 && day.nights === 1 && /Take a train or a flight/.test(T.rideAdvice(day, null, both)), "Kolkata to Assam is one night by train");
  });
  /** Parks and towns in the high mountains. */
  const HIGH = { hemis: park({ slug: "hemis", short: "Hemis", state: "Ladakh", lat: 34.07, lng: 77.44, high_m: 3700, air: ["Leh airport"] }), changthang: park({ slug: "changthang", short: "Changthang", state: "Ladakh", lat: 32.97, lng: 78.26, high_m: 4500, air: ["Leh airport", 220] }), kibber: park({ slug: "kibber", short: "Kibber", lat: 32.33, lng: 78.01, high_m: 4270 }), manali: park({ slug: "manali", short: "Manali", lat: 32.24, lng: 77.19 }), chail: park({ slug: "chail", short: "Chail", lat: 30.97, lng: 77.2 }) }, up = (s) => HIGH[s];
  const mountains = (from, on, stops) => lib("trip").timetable({ from, on, back: true, stops: stops.map((slug) => ({ slug, nights: 2 })), own: true }, lib("trip").startOf(from), up);
  test("trip: Ladakh is reached by air, with a day more for the drive to Changthang", async () => {
    const T = lib("trip");
    for (const on of ["2027-01-16", "2027-07-16"]) {
      const t = mountains("delhi", on, ["hemis", "changthang"]), home = T.rideAdvice(t.legs[2], HIGH.changthang, null);
      ok(t.legs[2].nights === 2 && /about 220 km from Leh airport\. Keep an extra day for that drive/.test(home) && !/nights on the way|Take a train/.test(home), `${on}: ${home}`);
      ok(t.legs[1].nights === 1 && !/flight|Fly/.test(T.rideAdvice(t.legs[1], HIGH.hemis, HIGH.changthang)), "nobody flies from Hemis to Changthang");
      ok(/Snow shuts the road from Manali to Leh all winter/.test(home) === (on < "2027-05") && !/Snow can close/.test(home), `${on}: ${home}`);
    }
  });
  test("trip: in winter the way into Spiti is by Shimla, and no park across the pass is offered", async () => {
    const T = lib("trip"), stay = (slug, arrive) => ({ place: HIGH[slug], nights: 1, arrive, leave: T.addDays(arrive, 1) }), offered = (slug, on) => T.swapsFor(stay(slug, on), Object.values(HIGH), [slug]).map((x) => x.place.slug).join();
    const [june, jan] = ["2027-06-10", "2027-01-10"].map((on) => mountains("shimla", on, ["manali", "kibber"]).legs[1]);
    ok(june.km < 300 && !june.snow && jan.km > 600 && /Kunzum pass from Manali to Spiti is shut in winter/.test(T.rideAdvice(jan, HIGH.manali, HIGH.kibber)), `${june.km} km in June, ${jan.km} km in January`);
    ok(mountains("shimla", "2027-01-10", ["kibber"]).legs[0].km < 480, "from Shimla the way is the same all year");
    ok(/manali/.test(offered("kibber", "2027-06-10")) && !/manali/.test(offered("kibber", "2027-01-04")) && !/kibber/.test(offered("manali", "2027-01-04")), `offers ${offered("kibber", "2027-01-04")} for Kibber in January`);
  });
  test("trip: a stay at Holi or Diwali is marked where the park says it closes", async () => {
    const T = lib("trip"), note = (slug) => { const s = RECORDS.find((r) => r.slug === slug).season; return T.festivalsIn(`${s.weekly_closure ?? ""}. ${s.closed_period ?? ""}`); };
    ok(RECORDS.filter((r) => note(r.slug).length).map((r) => r.slug).sort().join() === "bandhavgarh,kanha,kuno,panna,pench,satpura,van-vihar", "other parks than the ones whose notes name both days");
    const kanha = park({ festivals: note("kanha") }); ok(/You are here at Holi, 22 to 23 March 2027\./.test(words(kanha, "2027-03-20", 3)), words(kanha, "2027-03-20", 3)); ok(/You are here at Diwali, 29 October 2027\./.test(words(kanha, "2027-10-28", 2)), words(kanha, "2027-10-28", 2));
    ok(!/Holi|Diwali/.test(words(kanha, "2027-03-24", 3)) && !/Holi/.test(words(park({}), "2027-03-20", 3)), "said for the wrong days or the wrong park");
  });
  test("trip: the page tells about Leh airport, a flight and Holi", async (p) => {
    await open(p, "/trip#from=delhi&on=2027-01-16&stops=hemis.3,changthang.2&back=1"); const way = await text(p, ".route"); ok(/about 220 km from Kushok Bakula Rimpochee Airport, Leh\. Keep an extra day/.test(way) && !/33 hours/.test(way), way);
    await p.goto("about:blank"); await p.goto(`${U}/trip#from=jabalpur&on=2027-03-20&stops=kanha.3,bandhavgarh.1&back=1`); await p.getByRole("button", { name: "Open the shared trip" }).click(); await stop(p, "kanha").waitFor(); ok(/You are here at Holi, 22 to 23 March 2027/.test(await stop(p, "kanha").textContent()) && /Closed for Holi/.test(await text(p, ".days")), "Holi is not marked");
    await p.goto("about:blank"); await p.goto(`${U}/trip#from=thiruvananthapuram&on=2027-02-06&stops=kaziranga.3,manas.2&back=1`); await p.getByRole("button", { name: "Open the shared trip" }).click(); await stop(p, "kaziranga").waitFor(); ok(/Take a flight/.test(await text(p, ".route")) && !/a train/.test(await text(p, ".route")), "offers a train for 3,700 km");
  });
  test("trip: a link keeps the place of the visitor to itself", async () => {
    const T = lib("trip"), at = (s) => places.find((p) => p.slug === s), trip = { from: "23.05,72.43", on: "2027-02-06", back: true, stops: [{ slug: "gir", nights: 0 }], own: false }, link = T.toLink(trip);
    ok(link === "/trip#from=ahmedabad&on=2027-02-06&stops=gir.0", link); ok(T.fromLink(link.slice(5), at, "2027-01-01").trip.stops[0].nights === 0 && T.fromLink("?from=23.05,72.43&stops=gir.2", at, "2027-01-01").trip.from === "ahmedabad", "the link is read wrongly");
    ok(T.fromLink("#on=2099-12-31&stops=gir.2", at, "2027-01-01").trip.on === T.firstDay("2027-01-01"), "a date far ahead is taken");
    const ten = places.slice(0, 10).map((p) => `${p.slug}.1`).join(); ok(/10 stops.*last 2 were left out/.test(T.fromLink(`#stops=${ten}`, at, "2027-01-01").lost) && /not in our list/.test(T.fromLink("#stops=gir.1,nowhere.1", at, "2027-01-01").lost), "parks vanish without a word");
    ok(T.dateText("2028-02-05", false, "2027-01-01") === "Sat 5 Feb 2028" && T.dateText("2027-02-06", false, "2027-01-01") === "Sat 6 Feb" && T.spanText("2027-01-11", "2027-01-21") === "11 to 21 January 2027" && T.spanText("2027-12-30", "2028-01-02") === "30 December 2027 to 2 January 2028", "the year is missing");
    for (let d = 1; d <= 7; d++) ok(T.daysBetween(`2027-01-0${d}`, T.firstDay(`2027-01-0${d}`)) >= 7, "less than a week to book");
  });
  test("trip: after a shared link, Guide and then Back show the trip at the same spot", async (p) => {
    const asked = []; p.on("request", (r) => asked.push(r.url())); await open(p, "/trip#from=ahmedabad&on=2027-02-06&stops=gir.2,velavadar.1,little-rann-of-kutch.2"); await p.waitForURL(`${U}/trip`); ok(!asked.some((u) => /from=|stops=/.test(u)), "the trip was sent to the server");
    const guide = p.locator("[data-stop]").last().getByRole("link", { name: /Guide/ }); await guide.scrollIntoViewIfNeeded(); const y = await p.evaluate(() => scrollY); ok(y > 100, "nothing to scroll");
    await guide.click(); await p.waitForURL(/\/parks\//); await p.goBack(); await p.waitForSelector("[data-stop]"); ok((await order(p)).length === 3, "no trip after Back"); await until(p, (was) => Math.abs(scrollY - was) < 60, y);
    await p.goto(U + GUJARAT); await p.waitForSelector(".guest"); ok(!(await p.evaluate(() => location.search)), "the address of an old link was not replaced"); await p.goto("about:blank"); await p.goto(`${U}/trip#on=2027-02-06&stops=kanha.2,nowhere.2`); await p.waitForSelector(".guest"); ok(/not in our list/.test(await text(p, ".aside")), "nothing says that a place was left out");
  });
  test("trip: Start again forgets where you were", async (p, c) => {
    await c.grantPermissions(["geolocation"]); await c.setGeolocation({ latitude: 23.05312, longitude: 72.43217 }); await p.goto(`${U}/trip`); await p.getByRole("button", { name: "Use my location" }).click(); await until(p, () => /23\.05/.test(localStorage.getItem("wild-india-trip")));
    await p.locator(".tips button").first().click(); await p.waitForSelector("[data-stop]"); await p.getByRole("button", { name: "Start again" }).click(); await p.waitForSelector(".ready"); await until(p, () => !/23\.05/.test(localStorage.getItem("wild-india-trip")));
    ok(await p.evaluate(() => document.activeElement.id === "ready"), "the focus was lost"); await p.getByRole("button", { name: "Bring it back" }).click(); await p.waitForSelector("[data-stop]"); ok(await p.evaluate(() => document.activeElement.id === "stops"), "the focus was lost");
  });
  test("trip: on a phone the message, the new number of days and an undo are on screen", async (p) => {
    await p.setViewportSize({ width: 360, height: 740 }); await open(p, GUJARAT); const add = p.locator(".tips button").first(); await add.scrollIntoViewIfNeeded(); await add.click(); await p.waitForSelector(".said span");
    const seen = () => p.evaluate(() => { const r = document.querySelector(".said > div").getBoundingClientRect(), nav = [...document.querySelectorAll("nav")].map((n) => n.getBoundingClientRect()).filter((n) => n.top > 400)[0]; return r.top > 0 && r.bottom <= (nav ? nav.top : innerHeight) + 1; });
    ok(await seen(), "the message is not on screen"); ok(/was added.*Your trip is (now|still) \d+ days/.test(await text(p, ".said span")), await text(p, ".said span")); ok(await p.evaluate(() => document.activeElement.classList.contains("adding")), "the focus was lost");
    await p.locator(".said").getByRole("button", { name: "Undo" }).click(); await until(p, () => document.querySelectorAll("[data-stop]").length === 2);
    await p.getByRole("button", { name: /^Remove Gir/ }).click(); await until(p, () => /Gir was removed/.test(document.querySelector(".said").textContent)); ok(await seen(), "the message is not on screen"); await p.getByRole("button", { name: "Put it back" }).click(); await stop(p, "gir").waitFor();
  });
  test("trip: a stop can be a day visit", async (p) => {
    await open(p, GUJARAT); const less = stop(p, "velavadar").getByRole("button", { name: /One night less|One less night|less/i }); await less.click(); await until(p, () => document.querySelector('[data-stop="velavadar"] output').textContent === "Day visit"); ok(await less.evaluate((b) => b.disabled || b.getAttribute("aria-disabled") === "true"), "fewer than 0 nights"); ok(/Day visit/.test(await text(p, ".days")), "not in the day by day list");
  });
  test("trip: everyday spellings find the park", async (p) => {
    await p.goto(`${U}/trip`); const box = p.locator("[role=combobox]"); await box.waitFor();
    for (const [typed, want] of [["ranthambhore", "Ranthambore"], ["sunderbans", "Sundarbans"], ["nalsarovar", "Nal Sarovar"], ["tadoba andhari", "Tadoba"], ["sasan gir", "Gir"], ["gir forest", "Gir"], ["bandavgarh", "Bandhavgarh"], ["top slip", "Anamalai"], ["ghnp", "Great Himalayan"], ["jammu & kashmir", ""], ["leh", "Leh"]]) { await box.fill(typed); await until(p, (w) => (document.querySelector("[role=option]")?.textContent ?? "-").includes(w), want); }
  });
  test("trip: every alert is shown whole", async (p) => {
    const long = RECORDS.filter((r) => r.alert && r.access?.status !== "no_visits").sort((a, b) => b.alert.length - a.alert.length).slice(0, 4);
    await open(p, `/trip#on=2027-02-06&stops=${long.map((r) => `${r.slug}.1`).join()}`); const flat = (x) => x.replace(/\s+/g, " ").trim(); for (const r of long) ok(flat(await stop(p, r.slug).textContent()).includes(flat(r.alert)), `${r.slug}: the alert is cut`);
  });
  test("trip: the printed sheet says whose trip it is and when", async (p) => {
    await open(p, GUJARAT); await p.emulateMedia({ media: "print" }); ok(/^Our trip from Ahmedabad, 6 to \d+ February 2027$/.test(await text(p, ".sheet-title")) && (await p.locator(".sheet-title").isVisible()) && (await p.locator(".site").isVisible()) && !(await p.locator("h1").isVisible()) && !(await p.locator(".adding").isVisible()), await text(p, ".sheet-title"));
  });
};
