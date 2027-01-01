// When to go, and when not to: closed days, stop signs, heights and the last part of the way.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { spawnSync } = require("node:child_process");
const ROOT = path.join(__dirname, "../..");

module.exports = ({ test, ok, ready, until, U, RECORDS }) => {
  const at = (slug) => RECORDS.find((r) => r.slug === slug);
  /** True when the park is shut on that day ("06-16") every year. */
  const shut = (slug, d) => at(slug).season.closed_dates.some(([a, b]) => (a <= b ? d >= a && d <= b : d >= a || d <= b));
  /** Runs the data check on a copy of the data, after spoiling one record. */
  const check = (slug, spoil) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parks-"));
    try {
      fs.cpSync(path.join(ROOT, "data"), path.join(dir, "data"), { recursive: true }); fs.symlinkSync(path.join(ROOT, "public"), path.join(dir, "public"));
      const file = path.join(dir, "data/parks", `${slug}.json`), p = JSON.parse(fs.readFileSync(file, "utf8"));
      spoil(p); fs.writeFileSync(file, JSON.stringify(p));
      const run = spawnSync(process.execPath, [path.join(ROOT, "scripts/check-data.mjs")], { cwd: dir, encoding: "utf8" });
      return { passed: run.status === 0, said: run.stdout };
    } finally { fs.rmSync(dir, { recursive: true }); }
  };

  test("visit: the exact closed days are right, first and last day included", async () => {
    for (const [slug, open, closed] of [["girnar", ["06-15", "10-16"], ["06-16", "10-15"]], ["kanha", ["06-30", "10-01"], ["07-01", "09-30"]], ["suhelwa", ["12-24", "01-06", "06-15", "11-15"], ["12-25", "01-01", "01-05", "06-16", "11-14"]], ["pawalgarh", ["06-30", "10-15"], ["07-01", "10-14"]], ["bor", ["06-14", "10-01"], ["06-15", "09-30"]]]) {
      for (const d of open) ok(!shut(slug, d), `${slug} should be open on ${d}`);
      for (const d of closed) ok(shut(slug, d), `${slug} should be shut on ${d}`);
    }
    ok(at("corbett").season.closed_dates.length === 0, "part of Corbett is open all year, so it has no closed days for the whole park");
  });
  test("visit: the data check fails when closed days or a stop sign go missing", async () => {
    ok(check("girnar", () => {}).passed, "the real data should pass");
    for (const [slug, spoil, word] of [["girnar", (p) => delete p.season.closed_dates, /names days/], ["girnar", (p) => { p.season.closed_dates = [["06-31", "10-15"]]; }, /list of pairs/], ["girnar", (p) => { p.season.closed_dates = [["06-16", "10-31"]]; }, /shuts every day/], ["keibul-lamjao", (p) => delete p.alert_stop, /all of Manipur/], ["parasnath", (p) => delete p.alert, /needs an alert/], ["hemis", (p) => { p.high_m = 300; }, /high_m/]]) {
      const r = check(slug, spoil); ok(!r.passed && word.test(r.said), `a spoiled ${slug} got through: ${word}`);
    }
  });
  test("visit: every park in Manipur says do not go for now, in the list and on its page", async (p) => {
    const all = RECORDS.filter((r) => r.state === "Manipur"); ok(all.length >= 9 && all.every((r) => r.alert && r.alert_stop), "a Manipur park has no stop sign");
    await p.goto(`${U}/?q=${encodeURIComponent("Keibul Lamjao")}`); await ready(p);
    const row = p.locator(".results li", { has: p.locator("a[href='/parks/keibul-lamjao']") }); ok(/Do not go for now/.test(await row.first().textContent()), "the list still suggests Keibul Lamjao");
    await p.goto(`${U}/parks/keibul-lamjao`); ok(/Do not plan a trip here for now/.test(await p.locator(".alert").first().textContent()), "no warning on the guide");
  });
  test("visit: ordinary care is not a stop sign, and winter snow does not hide a summer lake", async (p) => {
    for (const slug of ["guindy", "gudavi", "sahyadri", "nagarhole", "chandra-tal", "churdhar"]) ok(at(slug).alert && !at(slug).alert_stop, `${slug} should warn, not stop`);
    for (const slug of ["parasnath", "kishtwar", "thajiwas", "dhauladhar", "galathea-np"]) ok(at(slug).alert_stop, `${slug} should stop`);
    await p.goto(`${U}/?q=${encodeURIComponent("Parasnath")}`); await ready(p); ok(/Do not go for now/.test(await p.locator(".results li").first().textContent()), "Parasnath is still suggested");
  });
  test("visit: high places give their height, and places without a road say how you get in", async () => {
    for (const slug of ["hemis", "changthang", "karakoram", "kibber", "pin-valley", "chandra-tal", "valley-of-flowers", "gangotri", "singalila", "khangchendzonga"]) ok(at(slug).high_m > 3000, `${slug} has no height`);
    for (const slug of ["valley-of-flowers", "gangotri", "hemis", "sundarbans", "silent-valley"]) ok(at(slug).last_part, `${slug} does not say how you do the last part`);
  });
  test("visit: a place we say not to go to has no booking steps, and the planner does not call it closed all year", async (p) => {
    await p.goto(`${U}/plan?park=gulmarg`); await p.selectOption(".plan-form select >> nth=1", "6"); const main = await p.textContent("main");
    ok(/Do not go to Gulmarg for now/.test(main) && /In most years (June is|it is open in June)/.test(main) && /Do not book anything yet/.test(main), main.slice(0, 500)); ok(!/What to do, in order|Packing list|is closed in June/.test(main), "still says how to book");
    await p.goto(`${U}/parks/gulmarg`); const acts = await p.textContent(".actions"); ok(/Choose another park/.test(acts) && !/booking|Plan a trip here|Book on/.test(acts), acts);
  });
  test("plan: it starts in the month chosen on the map, and shows the trip you saved", async (p) => {
    await p.goto(`${U}/`); await ready(p); await p.click(".months button[aria-label=November]"); await p.goto(`${U}/plan?park=gir`); await until(p, () => document.querySelectorAll(".plan-form select")[1].value === "11").catch(() => { throw new Error("forgot the month"); });
    await p.goto(`${U}/trip?stops=gir.2,jawai.1&from=ahmedabad`); await p.waitForSelector("#stops"); await p.goto(`${U}/plan`); await p.waitForSelector(".your-trip"); const line = await p.textContent(".your-trip"); ok(/Gir/.test(line) && /Jawai/.test(line), line); await p.click(".your-trip a"); await p.waitForSelector("#stops");
  });
  test("search: every state, the well-known parks and the animals are found in Hindi and in Gujarati letters", async (p) => {
    await p.goto(U); const all = await p.evaluate(() => fetch("/spoken.json").then((r) => r.json())), records = RECORDS; const wrong = [];
    const found = async (q) => { await p.fill("[name=q]", q); await p.waitForTimeout(25); return p.$$eval(".results li a", (x) => x.map((e) => e.getAttribute("href").slice(7))); };
    await found("गुजरात"); await until(p, () => document.querySelectorAll(".results li").length > 3 && document.querySelectorAll(".results li").length < 60);
    for (const [state, names] of Object.entries(all.states)) for (const q of [names[0], names.at(-1)]) { const want = records.filter((r) => r.state === state).map((r) => r.slug), got = await found(q); if (got.length !== want.length || !want.every((s) => got.includes(s))) wrong.push(`${q} (${state}): ${got.length} of ${want.length}`); }
    for (const [q, slug] of [["रणथंभौर", "ranthambore"], ["સુંદરવન", "sundarbans"], ["કાઝીરંગા", "kaziranga"], ["ગીર", "gir"], ["भरतपुर पक्षी अभयारण्य", "keoladeo"], ["कान्हा टाइगर रिजर्व", "kanha"], ["ગીર રાષ્ટ્રીય ઉદ્યાન", "gir"], ["રીંછ", ""], ["કાળિયાર", ""], ["ગેંડો", ""]]) { const got = await found(q); if (slug ? got[0] !== slug : got.length < 4) wrong.push(`${q}: ${got.slice(0, 3)}`); }
    const both = await found("गुजरात शेर"); if (!both.includes("gir") || both.some((s) => records.find((r) => r.slug === s).state !== "Gujarat")) wrong.push(`a state and an animal: ${both.slice(0, 4)}`);
    ok(!wrong.length, wrong.slice(0, 8).join("; "));
  });
  test("search: one-word park names, Hindi animals, and no letters from the middle of other words", async (p) => {
    await p.goto(`${U}/`); await ready(p); const first = async (typed) => { await p.fill("[name=q]", typed); await p.waitForTimeout(700); return p.locator(".results .r-name").allTextContents(); };
    ok((await first("nalsarovar"))[0]?.includes("Nal Sarovar"), "nalsarovar is not found"); const sher = await first("sher"); ok(sher.length && sher.length < 12 && sher[0].includes("Gir"), `sher finds ${sher.length}: ${sher.slice(0, 4)}`); ok((await first("bagh")).length > 30, "bagh finds no tigers"); ok((await first("fisher")).length > 5, "the middle of a name finds nothing");
    for (const [typed, want] of [["काजीरंगा", "Kaziranga"], ["ગીર", "Gir"], ["शेर", "Gir"], ["घड़ियाल", "National Chambal"]]) ok((await first(typed)).some((n) => n.includes(want)), `${typed} does not find ${want}`);
    ok((await first("વાઘ")).length > 30, "the Gujarati word finds no tigers"); ok((await first("हिरन")).length > 100, "the Hindi word finds no deer");
    await first("zzzz"); ok(!/filter/.test(await p.textContent(".empty")), "speaks of a filter that is not set"); ok(await p.locator("a[href='#save']").first().isVisible(), "no way to the offline box");
  });
  test("logo: it says the name, leads home, and leaves room for the rest of the bar on a small phone", async (p) => {
    for (const w of [320, 390, 1360]) {
      await p.setViewportSize({ width: w, height: 740 }); await p.goto(`${U}/about`); const brand = p.locator(".bar a.brand"), box = await brand.locator("svg").boundingBox();
      ok(box.height > 24 && box.width > 120, `the logo is ${box.width} by ${box.height} at ${w}`); ok((await p.getByRole("link", { name: "Wild India", exact: true }).count()) === 1, "the logo has no name");
      const bar = await p.evaluate(() => [...document.querySelectorAll(".bar > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.right])); ok(bar.every(([, right], i) => right <= w + 1 && (!i || bar[i - 1][1] <= bar[i][0] + 1)), `the bar overlaps at ${w}: ${JSON.stringify(bar)}`);
      await brand.click(); await p.waitForURL(`${U}/`);
    }
    for (const f of ["icon.svg", "icon-192.png", "icon-512.png", "icon-mask.png", "apple-touch-icon.png", "og.png"]) ok((await p.request.get(`${U}/${f}`)).ok(), `${f} is missing`);
  });
  test("address: links to the first address lead to the same page on www.wildindia.app, and no page names the old one", async (p) => {
    const ask = (path, host) => new Promise((done, fail) => { const at = new URL(U); require("http").get({ hostname: at.hostname, port: at.port, path, headers: { host } }, (r) => { r.resume(); done(r); }).on("error", fail); });
    const old = await ask("/parks/gir?a=1", "ayaan-wildlife.vercel.app"); ok(old.statusCode === 308 && old.headers.location === "https://www.wildindia.app/parks/gir?a=1", `${old.statusCode} ${old.headers.location}`);
    ok((await ask("/parks/gir", "www.wildindia.app")).statusCode === 200, "the new address is sent away too");
    for (const u of ["/", "/parks/gir", "/sitemap.xml", "/robots.txt"]) { const t = await (await p.request.get(U + u)).text(); ok(!t.includes("ayaan-wildlife.vercel.app"), `${u} still names the old address`); }
    await p.goto(`${U}/parks/gir`); ok((await p.getAttribute("link[rel=canonical]", "href")) === "https://www.wildindia.app/parks/gir", "wrong canonical address");
  });
  test("visit: no trek is offered where the park gives no permits, and each such place says who to ask", async (p) => {
    for (const [slug, who] of [["govind", /Purola/], ["kibber", /01900-202509/], ["pin-valley", /01900-202509/]]) ok(at(slug).alert_stop && at(slug).alert_check_by && who.test(at(slug).alert), `${slug} should stop, say who to ask and have a day to look again`);
    ok(!/usual winter trek/.test(JSON.stringify(at("govind"))), "Kedarkantha is still called the usual winter trek");
    ok(/Only when the park office is giving permits/.test(at("govind").safari.slots.find((s) => /Kedarkantha/.test(s.name)).note), "the winter trek does not say that it needs a permit");
    await p.goto(`${U}/?q=Kibber`); await ready(p); ok(/Do not go for now/.test(await p.locator(".results li").first().textContent()), "the list still suggests Kibber");
  });
  test("visit: a few closed days are in the warning, with their dates, and it is read again the day after", async (p) => {
    for (const [slug, dates, again] of [["bhitarkanika", /12 to 14 January 2027/, "2027-01-15"], ["satkosia", /16 and 17 January 2027/, "2027-01-18"], ["simlipal", /21 February 2027/, "2027-02-22"], ["corbett", /21 March .* 22 March 2027/, "2027-03-23"]]) ok(dates.test(at(slug).alert) && at(slug).alert_check_by === again, `${slug} does not give its closed days`);
    await p.goto(`${U}/trip#from=bhubaneswar&on=2027-01-12&stops=bhitarkanika.2`); await p.locator(".n-alert", { hasText: "12 to 14 January 2027" }).waitFor();
  });
  test("visit: high treks that are stopped are named, and their true height is given", async () => {
    ok(/Nelong/.test(at("gangotri").alert) && /Kedartal/.test(at("gangotri").alert) && at("gangotri").high_m >= 4750, "Gangotri does not warn about its high treks");
    ok(/Ravanshila/.test(at("kedarnath").alert) && /when forest staff allow it/.test(at("kedarnath").last_part), "the guide still sends people up to Chandrashila");
    ok(at("kugti").high_m > 5000, "Kugti Pass has no height");
  });
  test("visit: a warning about something recent must have a day to look again", async () => {
    const r = check("bhitarkanika", (p) => delete p.alert_check_by); ok(!r.passed && /needs alert_check_by/.test(r.said), "a warning with no day to look again got through");
  });
};
