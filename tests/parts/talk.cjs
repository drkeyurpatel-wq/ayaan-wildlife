// The close-up gate map, the links for writing to us, and the file that ties the Android app to the site.
const fs = require("node:fs"), path = require("node:path");
const ROOT = path.join(__dirname, "../..");
// A piece of the real map around Gir (data: OpenStreetMap contributors), so the tests need no outside connection.
const GROUND = require("node:zlib").gunzipSync(fs.readFileSync(path.join(ROOT, "tests/fixtures/gir.pbf.gz")));

module.exports = ({ test, ok, until, worker, kept, U, RECORDS }) => {
  /** Stands in for the map supplier. `asked` collects every address that was asked for. */
  const supplier = async (c, asked = [], week = { now: "20270101_000000_pt" }) => {
    await c.route("https://tiles.openfreemap.org/**", (r) => {
      const u = r.request().url(); asked.push(u); const headers = { "access-control-allow-origin": "*" };
      if (u.endsWith("/planet")) return r.fulfill({ headers, json: { tiles: [`https://tiles.openfreemap.org/planet/${week.now}/{z}/{x}/{y}.pbf`] } });
      return r.fulfill({ headers, contentType: "application/x-protobuf", body: GROUND });
    });
    return asked;
  };
  /** How many different colours the map has in it, and the colour of most of it. Zero when nothing is drawn. */
  const painted = () => {
    const n = {}; for (const c of document.querySelectorAll(".gate-map canvas.leaflet-tile")) { if (!c.width) continue; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4 * 97) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; n[k] = (n[k] || 0) + 1; } }
    const all = Object.entries(n).sort((a, b) => b[1] - a[1]); return { colours: all.length, main: all[0]?.[0] || "", brightest: Math.max(0, ...all.slice(0, 1).map(([k]) => k.split(",").reduce((a, b) => a + +b, 0))) };
  };
  const drawn = (p) => until(p, () => [...document.querySelectorAll(".gate-map canvas.leaflet-tile-loaded")].some((c) => c.width > 0));

  test("gate map: draws the land, names the park, and changes with the look", async (p, c) => {
    const asked = await supplier(c); await p.goto(`${U}/parks/gir`); await p.locator(".gate-map").scrollIntoViewIfNeeded(); await drawn(p);
    await until(p, () => document.querySelector(".gate-map.named")); ok(!(await p.locator(".gate-map .middle").isVisible()), "the dot covers the park's name");
    const day = await p.evaluate(painted); ok(day.colours > 8, `only ${day.colours} colours were drawn`);
    await p.click(".look"); await p.waitForTimeout(300); await drawn(p); const night = await p.evaluate(painted); ok(night.colours > 8 && night.brightest < day.brightest / 2, `night is not dark: ${JSON.stringify([day, night])}`);
    ok(/OpenStreetMap/.test(await p.textContent(".gate-map .leaflet-control-attribution")) && /OpenMapTiles/.test(await p.textContent(".gate-map .leaflet-control-attribution")), "the map makers are not credited");
    ok(asked.length > 1 && asked.length < 30, `${asked.length} files for one map`);
  });
  test("gate map: a map you have seen is there without signal, even after the supplier's weekly change", async (p, c) => {
    const week = { now: "20270101_000000_pt" }; await supplier(c, [], week);
    await p.goto(`${U}/about`); await worker(p); await p.goto(`${U}/parks/gir`); await kept(p, "/parks/gir"); await p.locator(".gate-map").scrollIntoViewIfNeeded(); await drawn(p);
    await until(p, async () => { const k = (await caches.keys()).find((x) => x.startsWith("wild-tiles")); return k && (await (await caches.open(k)).keys()).length > 1; });
    const keys = await p.evaluate(async () => (await (await caches.open((await caches.keys()).find((x) => x.startsWith("wild-tiles")))).keys()).map((k) => k.url)); ok(keys.every((k) => !/2027/.test(k)), `the week is in the kept address: ${keys[1]}`);
    // A week later the supplier gives a new address, and then the signal goes.
    week.now = "20270108_000000_pt"; await c.route(/openfreemap\.org\/planet\/.+/, (r) => r.abort());
    await p.goto(`${U}/parks/gir`); await p.locator(".gate-map").scrollIntoViewIfNeeded(); await drawn(p); ok((await p.evaluate(painted)).colours > 8, "the kept map is empty");
  });
  test("gate map: with no map data the gates still show", async (p, c) => {
    await c.route("https://tiles.openfreemap.org/**", (r) => r.abort()); await p.goto(`${U}/parks/gir`); await p.waitForSelector(".gate-map .spot.gate", { state: "attached" }); await p.waitForTimeout(800);
    ok(await p.locator(".gate-map .spot.gate").first().isVisible() && await p.locator(".gate-map .middle").isVisible(), "a gate or the park's middle is missing");
  });

  const letter = (href) => { const u = new URL(href); return { to: u.pathname, subject: u.searchParams.get("subject"), body: u.searchParams.get("body") }; };
  test("feedback: every guide can be corrected by email, with its own name and address in the letter", async (p) => {
    for (const slug of ["gir", "nalsarovar", "pench", RECORDS.find((r) => r.access?.status === "no_visits").slug, RECORDS.find((r) => /&|'|’/.test(r.name))?.slug ?? "kanha"]) {
      await p.goto(`${U}/parks/${slug}`); const links = await p.locator("a[href^='mailto:']").evaluateAll((l) => l.map((a) => a.href)); ok(links.length >= 1, `${slug} has no link`);
      for (const h of links) { const m = letter(h), name = await p.textContent("h1"); ok(m.to === "hello@wildindia.app" && m.subject.startsWith(name) && m.body.includes(`https://www.wildindia.app/parks/${slug}`) && !/\+/.test(h), `${slug}: ${JSON.stringify(m)}`); }
      ok(await p.getByRole("link", { name: "Email a correction" }).isVisible(), `${slug}: the button is missing`);
    }
  });
  test("feedback: About and the privacy page give the address, and say what happens to a letter", async (p) => {
    await p.goto(`${U}/about#tell`); const m = letter(await p.getByRole("link", { name: "Write to us" }).getAttribute("href")); ok(m.to === "hello@wildindia.app" && /think/.test(m.subject), JSON.stringify(m));
    await p.goto(`${U}/privacy`); const t = await p.textContent("main"); ok(/hello@wildindia\.app/.test(t) && /Google runs our mailbox/.test(t) && /OpenFreeMap/.test(t) && !/GitHub/.test(t), "the privacy page is out of date");
  });
  test("android: the site names the app, so it opens without a browser bar", async () => {
    const r = await fetch(`${U}/.well-known/assetlinks.json`), j = await r.json(); ok(r.ok && /json/.test(r.headers.get("content-type")), "not served as JSON");
    const t = j[0].target; ok(t.package_name === "app.wildindia" && t.sha256_cert_fingerprints.length && t.sha256_cert_fingerprints.every((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f)), JSON.stringify(t));
  });
};
