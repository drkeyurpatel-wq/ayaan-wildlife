// The journal and the tick lists. Everything a visitor writes stays in the browser, so these tests look there.
module.exports = ({ test, ok, until, worker, kept, U }) => {
  /** What the browser has really stored, with each photo turned into plain letters so it can be searched. */
  const stored = (p) => p.evaluate(async () => {
    const db = await new Promise((yes, no) => { const r = indexedDB.open("wild-journal"); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    const all = await new Promise((yes) => { const r = db.transaction("sightings").objectStore("sightings").getAll(); r.onsuccess = () => yes(r.result); });
    db.close();
    const letters = async (b) => b && Array.from(new Uint8Array(await b.arrayBuffer()), (n) => String.fromCharCode(n)).join("");
    return Promise.all(all.map(async (s) => ({ ...s, photo: await letters(s.photo), thumb: await letters(s.thumb) })));
  });
  const holds = (p, n) => until(p, async (n) => { const db = await new Promise((yes) => { const r = indexedDB.open("wild-journal"); r.onsuccess = () => yes(r.result); }); if (!db.objectStoreNames.length) { db.close(); return false; } const c = await new Promise((yes) => { const r = db.transaction("sightings").objectStore("sightings").count(); r.onsuccess = () => yes(r.result); }); db.close(); return c === n; }, n);
  const list = async (p, slug) => { await p.goto(`${U}/checklist?park=${slug}`); await p.waitForSelector(".ticklist input:not([disabled])", { state: "attached" }); };
  const row = (p, name) => p.locator(".ticklist li", { has: p.locator(`.tick-name b:text-is("${name}")`) });
  const journal = async (p) => { await p.goto(`${U}/journal`); await p.waitForSelector(".keep"); };
  const add = async (p, name, park) => { await p.locator(".main button").click(); await p.fill("[name=kind]", name); if (park) { await p.fill("[name=park]", park); await p.locator("[role=option]:visible").first().click(); } };

  test("journal: a tick on a park list is in the journal, and still there after a reload", async (p) => {
    await list(p, "gir"); ok(/^0 of \d+ seen here$/.test(await p.textContent(".tallies")), await p.textContent(".tallies"));
    await row(p, "Asiatic Lion").locator("label").click(); await p.waitForSelector(".stamp.inked"); ok(/^1 of /.test(await p.textContent(".tallies")), "not counted");
    ok(/New on your life list/.test(await row(p, "Asiatic Lion").textContent()), "a first is not marked"); ok(/Gir has given you a stamp/.test(await p.textContent(".told")), "no word of the stamp");
    await holds(p, 1); await p.reload(); await p.waitForSelector(".tick.on"); ok(await row(p, "Asiatic Lion").locator("input").isChecked(), "the tick is gone after a reload");
    await journal(p); ok(/You have seen 1 kind of wildlife in 1 park/.test(await p.textContent("h1")), await p.textContent("h1"));
    ok((await p.locator(".stamps button").count()) === 1 && /^Gir, Gujarat/.test(await p.locator(".stamps button").getAttribute("aria-label")), "no stamp for Gir");
    ok(/Asiatic Lion/.test(await p.textContent(".diary")) && /in Gir/.test(await p.textContent("[aria-labelledby=life]")), "not in the diary or life list");
  });
  test("journal: unticking takes today's tick away, but never something with a note", async (p) => {
    await list(p, "kanha"); const r = row(p, "Chital (Spotted Deer)"); await r.locator("label").click(); await holds(p, 1); await r.locator("label").click(); await holds(p, 0); await p.waitForSelector(".stamp.blank");
    await r.locator("label").click(); await r.locator("text=Add details").click(); await p.fill(".entry textarea", "Under the sal trees"); await p.click("text=Save changes"); await p.waitForSelector(".entry", { state: "detached" });
    await r.locator("label").click(); await p.waitForSelector(".told :text('Open it')"); ok(await r.locator("input").isChecked(), "unticked a sighting with a note"); ok((await stored(p))[0].note === "Under the sal trees", "the note is lost");
    await p.click(".told :text-is('Open it')"); ok((await p.inputValue(".entry textarea")) === "Under the sal trees", "opened the wrong one");
    await p.click("text=Delete this sighting"); await holds(p, 0); await p.click(".told :text-is('Undo')"); await holds(p, 1); ok((await stored(p))[0].note === "Under the sal trees", "undo lost the note");
  });
  test("journal: quick taps on many rows are all kept, in the order they were made", async (p) => {
    await list(p, "corbett"); const boxes = p.locator(".ticklist input"); await p.evaluate(() => [...document.querySelectorAll(".ticklist input")].slice(0, 12).forEach((b) => b.click()));
    await holds(p, 12); await p.evaluate(() => { const b = document.querySelectorAll(".ticklist input"); b[0].click(); b[1].click(); }); await holds(p, 10); ok(!(await boxes.nth(0).isChecked()) && (await boxes.nth(2).isChecked()), "the wrong rows are ticked");
  });
  test("journal: a tick works offline after a first visit to another page", async (p, c) => {
    await p.goto(`${U}/about`); await worker(p); for (const x of ["/checklist", "/journal", "/privacy", "/checklist.json"]) await kept(p, x);
    await c.setOffline(true); await list(p, "ranthambore"); await row(p, "Bengal Tiger").locator("label").click(); await holds(p, 1); await p.reload(); await p.waitForSelector(".tick.on");
    await journal(p); ok(/1 kind of wildlife in 1 park/.test(await p.textContent("h1")), "not in the journal offline");
    await p.click("text=Open a tick list"); await p.waitForSelector(".places"); await p.locator(".places a", { hasText: "All of India" }).click(); await p.waitForSelector(".tick.on"); ok(/^1 of \d{3}/.test(await p.textContent(".tallies")), "the list for all of India is wrong offline");
  });
  test("journal: a photo loses its GPS position, and offers the day it was taken", async (p) => {
    await journal(p); await add(p, "leopard", "jawai");
    // A real small JPEG with a camera's notes put in: the date taken, and a position in Jawai.
    const plainJpeg = Buffer.from((await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 2000; c.height = 1000; const g = c.getContext("2d"); g.fillStyle = "#b73"; g.fillRect(0, 0, 2000, 1000); return c.toDataURL("image/jpeg"); })).split(",")[1], "base64");
    const t = Buffer.alloc(200); let o = 0; t.write("MM\0*", 0, "latin1"); t.writeUInt32BE(8, 4);
    const entry = (at, tag, type, n, v) => { t.writeUInt16BE(tag, at); t.writeUInt16BE(type, at + 2); t.writeUInt32BE(n, at + 4); if (typeof v === "string") t.write(v, at + 8, "latin1"); else t.writeUInt32BE(v, at + 8); };
    t.writeUInt16BE(2, 8); entry(10, 0x8769, 4, 1, 40); entry(22, 0x8825, 4, 1, 90); // where the two parts are
    t.writeUInt16BE(1, 40); entry(42, 0x9003, 2, 20, 62); t.write("2025:11:23 06:40:00\0", 62, "latin1");
    t.writeUInt16BE(2, 90); entry(92, 1, 2, 2, "N\0"); entry(104, 2, 5, 3, 130); for (const n of [25, 1, 6, 1, 7777, 100]) { t.writeUInt32BE(n, 130 + o); o += 4; }
    const head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(t.length + 8, 2); const file = Buffer.concat([plainJpeg.subarray(0, 2), head, Buffer.from("Exif\0\0", "latin1"), t, plainJpeg.subarray(2)]);
    await p.locator(".shot input[type=file]").setInputFiles({ name: "leopard.jpg", mimeType: "image/jpeg", buffer: file }); await p.waitForSelector(".shot img");
    ok(/taken on 23 November 2025/.test(await p.textContent(".offer")), "the day was not read"); await p.click("text=Use that day"); ok((await p.inputValue("[name=date]")) === "2025-11-23", "the day was not used");
    await p.click("text=Save sighting"); await holds(p, 1); const [s] = await stored(p);
    for (const k of ["photo", "thumb"]) { ok(s[k].startsWith("\xff\xd8"), `no ${k}`); ok(!/Exif|2025:11:23/.test(s[k]), `the ${k} still has the camera's notes`); }
    const size = await p.evaluate(async () => { const r = []; for (const i of document.querySelectorAll(".diary img")) { await i.decode(); r.push(i.naturalWidth); } return r; }); ok(size[0] === 320, `the small picture is ${size} wide`);
    ok(s.kind === "leopard" && s.park === "jawai" && s.date === "2025-11-23", JSON.stringify({ ...s, photo: 0, thumb: 0 }));
    await p.click(".diary .sighting"); await p.locator(".shot input[type=file]").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") }); await p.waitForSelector(".shot .wrong"); ok(await p.locator(".shot img").count(), "a bad file threw the good photo away");
  });
  test("journal: something that is not on our list can be written down, edited and deleted", async (p) => {
    await journal(p); await add(p, "Blue dragonfly"); await p.locator("[role=option]:visible", { hasText: "as you typed it" }).click(); await p.click(".what :text('Other')");
    await p.fill("[name=park]", "zzz"); await p.click("[role=option]:visible >> text=Somewhere else"); await p.getByLabel("Name of the place").fill("Grandmother's garden"); await p.getByLabel("How many").fill("3"); await p.click("text=Save sighting"); await holds(p, 1);
    const [s] = await stored(p); ok(s.kind === null && s.name === "Blue dragonfly" && s.group === "other" && s.park === null && s.place === "Grandmother's garden" && s.count === 3, JSON.stringify(s));
    ok(/You have seen 1 kind of wildlife$/.test(await p.textContent("h1")), await p.textContent("h1")); await p.click(".switch :text-is('Birds')"); ok(/No birds yet/.test(await p.textContent("[aria-labelledby=life]")), "a dragonfly among the birds");
    await p.click(".diary .sighting"); await p.fill("[name=kind]", "gray horn"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.click("text=Save changes"); await p.waitForSelector(".diary :text('Grey Hornbill')"); ok(/hornbill/.test((await stored(p))[0].kind), "not tied to the list");
    await p.click(".diary .sighting"); await p.click("text=Delete this sighting"); await p.waitForSelector(".first"); await p.click(".told :text-is('Undo')"); await p.waitForSelector(".diary .sighting");
  });
  test("journal: finding forgives spelling", async (p) => {
    await journal(p); await p.locator(".main button").click();
    for (const [typed, want] of [["sambhar", "Sambar"], ["peacock", "Indian Peafowl"], ["wild dog", "Dhole"], ["hawkeagle", "Hawk-Eagle"], ["Panthera pardus", "Leopard"], ["bonellis", "Bonelli's Eagle"], ["kingfishr", "Kingfisher"]]) { await p.fill("[name=kind]", typed); await until(p, (w) => [...document.querySelectorAll(".combo [role=option]")].some((o) => o.textContent.includes(w)), want, 3000).catch(() => { throw new Error(`"${typed}" does not find ${want}`); }); }
    await p.keyboard.press("Escape"); await p.waitForTimeout(200); ok(await p.locator(".entry").count(), "Esc closed the form, not only the list");
    await p.fill("[name=kind]", ""); await p.click("text=Save sighting"); ok(/Type what you saw/.test(await p.textContent(".wrong")), "saved nothing at all"); ok(await p.evaluate(() => document.activeElement.name === "kind"), "the focus is not on the mistake");
  });
  test("journal: back up, erase everything, and bring it all back", async (p) => {
    await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await row(p, "Asiatic Lion").locator("label").click(); await holds(p, 2); await journal(p);
    await p.click(".diary .sighting"); await p.locator(".shot input[type=file]").setInputFiles(require("node:path").join(__dirname, "../../public/photos/ayaan-leopard-s.webp")); await p.waitForSelector(".shot img"); await p.click("text=Save changes"); await p.waitForSelector(".diary img");
    const before = await stored(p), [d] = await Promise.all([p.waitForEvent("download"), p.click("text=Save a backup")]), file = await d.path(); ok(/^wild-india-journal-\d{4}-\d\d-\d\d\.json$/.test(d.suggestedFilename()), d.suggestedFilename());
    await p.click("text=Erase my journal"); await p.click("text=Keep my journal"); await holds(p, 2); await p.click("text=Erase my journal"); await p.click("text=Erase everything"); await p.waitForSelector(".first"); await holds(p, 0);
    await p.setInputFiles("[name=backup]", file); await p.waitForSelector(".stamps"); await holds(p, 2); ok(/2 sightings brought back/.test(await p.textContent(".told")), await p.textContent(".told"));
    const sort = (l) => JSON.stringify([...l].sort((a, b) => a.id.localeCompare(b.id)).map((s) => Object.entries(s).sort())); ok(sort(await stored(p)) === sort(before), "it came back different");
    await p.click(".diary .sighting"); await p.fill(".entry textarea", "Written later"); await p.click("text=Save changes"); await p.waitForSelector(".entry", { state: "detached" }); await p.setInputFiles("[name=backup]", file); await until(p, () => /already here/.test(document.querySelector(".told").textContent)); ok((await stored(p)).some((s) => s.note === "Written later"), "the backup wiped out a newer note");
  });
  test("journal: a wrong backup file is refused and changes nothing", async (p) => {
    await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await holds(p, 1); await journal(p);
    for (const text of ["hello", "{}", '{"app":"Other","sightings":[]}', "[1,2]", "null", '{"app":"Wild India journal","version":1,"sightings":[{"id":5},null,"x"]}']) {
      await p.evaluate(() => document.querySelector(".told .shut")?.click()); await p.setInputFiles("[name=backup]", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(text) });
      await p.waitForSelector(".told .bad"); ok(/nothing was changed/.test(await p.textContent(".told")), `${text}: ${await p.textContent(".told")}`); }
    ok((await stored(p)).length === 1, "the journal changed");
  });
  test("journal: a browser that keeps nothing is told so kindly, and the lists can still be read", async (p) => {
    await p.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException("no", "SecurityError"); }; });
    await p.goto(`${U}/journal`); await p.waitForSelector(".alert"); ok(/Private windows/.test(await p.textContent(".alert")), "no reason given"); ok(!(await p.locator("text=Add your first sighting").count()), "still offers to add");
    await p.goto(`${U}/checklist?park=gir`); await p.waitForSelector(".ticklist li"); ok(/cannot be kept/.test(await p.textContent(".alert")), "no word on the list"); ok(await p.locator(".ticklist input").first().isDisabled(), "a tick that cannot be kept");
  });
  test("journal: a phone with no space left keeps the old journal and says why", async (p) => {
    await p.addInitScript(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (x) { if (window.noSpace) throw new DOMException("full", "QuotaExceededError"); return put.call(this, x); }; });
    await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await holds(p, 1); await p.evaluate(() => { window.noSpace = true; }); await row(p, "Sambar").locator("label").click(); await p.waitForSelector(".told .bad"); ok(/out of space/.test(await p.textContent(".told")), await p.textContent(".told")); ok(!(await row(p, "Sambar").locator("input").isChecked()), "shown as kept"); await holds(p, 1);
  });
  test("journal: a tick in one tab shows in the other", async (p, c) => { await journal(p); const q = await c.newPage(); await list(q, "gir"); await row(q, "Leopard").locator("label").click(); await p.waitForSelector(".stamps"); });
  test("tick list: birds out of season are hidden until asked for, and a search looks everywhere", async (p) => {
    await p.addInitScript(() => { const D = Date, jul = new D(2026, 6, 10, 9).getTime(); window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [jul])); } static now() { return jul; } }; });
    await list(p, "keoladeo"); await p.locator(".switch button", { hasText: "Birds" }).click(); ok(/here in July/.test(await p.textContent(".toggle.only")), "wrong month"); const few = await p.locator(".ticklist li").count();
    await p.click(".toggle.only"); await until(p, (n) => document.querySelectorAll(".ticklist li").length > n, few); await p.fill("[name=find]", "jackal"); await p.waitForSelector(".ticklist :text('Golden Jackal')");
    await p.fill("[name=find]", "unicorn"); await p.click("text=Add “unicorn”"); ok((await p.inputValue("[name=kind]")) === "unicorn" && /Keoladeo/.test(await p.inputValue("[name=park]")), "the form starts empty"); await p.click("text=Save sighting"); await p.waitForSelector("#extra"); ok(/1 more you added/.test(await p.textContent(".tallies")), await p.textContent(".tallies"));
  });
  test("tick list: it can be used from the keyboard, and the park guide leads to it", async (p) => {
    // Leaving while the gate map is still zooming makes Leaflet complain, so let it finish first.
    await p.goto(`${U}/parks/gir`); await p.waitForSelector(".gate-map .leaflet-marker-icon"); await p.waitForTimeout(600); await p.click("text=Tick what you see here"); await p.waitForURL(/checklist\?park=gir/); await p.waitForSelector(".ticklist input:not([disabled])", { state: "attached" }); await p.locator(".ticklist input").first().focus(); await p.keyboard.press("Space"); await holds(p, 1); await p.keyboard.press("Space"); await holds(p, 0);
    for (const [s, words] of [["nowhere", /no park at that address/], ["baghmara-pitcher-plant", /no list for this park/]]) { await p.goto(`${U}/checklist?park=${s}`); await until(p, (t) => new RegExp(t, "i").test(document.querySelector("main").textContent), words.source); }
    await p.goto(`${U}/parks/arabithittu`); ok(!(await p.locator("text=Tick what you see here").count()), "a list for a place nobody may enter");
  });
  test("tick list: a long list comes back where you left it", async (p) => {
    await list(p, "all"); await p.locator(".switch button", { hasText: "Birds" }).click(); await until(p, () => document.querySelectorAll(".ticklist li").length > 500); await p.evaluate(() => window.scrollTo(0, 9000)); await p.waitForTimeout(600); const y = await p.evaluate(() => window.scrollY);
    await p.reload(); await until(p, (y) => Math.abs(window.scrollY - y) < 400, y); ok((await p.locator(".switch [aria-pressed=true]").textContent()).startsWith("Birds"), "back on another part");
  });
  test("journal: the picture to share is drawn, and holds no note or place of your own", async (p) => {
    await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await row(p, "Leopard").locator("text=Add details").click(); await p.fill(".entry textarea", "SECRET NOTE"); await p.click("text=Save changes"); await holds(p, 1); await journal(p);
    await p.evaluate(() => { window.drawn = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.drawn.push(t); return f.call(this, t, ...a); }; });
    await p.click(".stamps button"); await p.click("text=Share my trip"); await p.waitForSelector("canvas[data-ready]");
    const look = await p.evaluate(() => { const c = document.querySelector("canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4000) seen.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`); return { w: c.width, h: c.height, colours: seen.size, words: window.drawn.join(" ") }; });
    ok(look.w === 1080 && look.h === 1350 && look.colours > 3, JSON.stringify(look)); ok(/Leopard/.test(look.words) && /Leopard seen in Gir/.test(look.words) && /ayaan-wildlife\.vercel\.app/.test(look.words), look.words); ok(!/SECRET/.test(look.words), "the note is in the picture");
    const [d] = await Promise.all([p.waitForEvent("download"), p.click("text=Save the picture")]); ok(d.suggestedFilename() === "wild-india.png", d.suggestedFilename());
  });
  test("journal and tick lists still fit with large text", async (p) => {
    await p.setViewportSize({ width: 320, height: 740 }); const bad = [];
    const look = async (what) => { await p.addStyleTag({ content: "html{font-size:200%!important}" }); await p.waitForTimeout(200); bad.push(...await p.evaluate((what) => [...document.querySelectorAll("main *, dialog[open] *")].filter((e) => !e.closest("svg *, .sr") && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${what}: ${e.tagName} ${e.getAttribute("class")} "${e.textContent.slice(0, 20)}"`).slice(0, 3), what)); };
    await journal(p); await look("the first visit"); await p.goto(`${U}/privacy`); await look("/privacy"); await p.goto(`${U}/checklist`); await p.waitForSelector(".places.long li"); await look("the park picker");
    await list(p, "gir"); await look("a tick list"); await p.locator(".ticklist label").first().click(); await holds(p, 1); await look("a ticked list"); await journal(p); await look("the journal");
    await p.click(".stamps button"); await look("a visit"); await p.click("text=Share my trip"); await p.waitForSelector("canvas[data-ready]"); await look("the share window"); await journal(p); await p.locator(".main button").click(); await look("the form"); ok(!bad.length, bad.join("; "));
  });
  test("journal and tick lists fit a small phone", async (p) => {
    await p.setViewportSize({ width: 360, height: 740 }); const wide = async (what) => { const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(w <= 360, `${what} is ${w} wide`); };
    await journal(p); await wide("the first visit"); await p.goto(`${U}/privacy`); await wide("/privacy"); await p.goto(`${U}/checklist`); await p.waitForSelector(".places.long li"); await wide("the park picker");
    for (const s of ["mahatma-gandhi-marine", "nagarjunsagar-srisailam", "gir"]) { await list(p, s); await wide(s); await p.locator(".ticklist label").first().click(); } await holds(p, 3); await journal(p); await wide("the journal");
    const small = await p.evaluate(() => [...document.querySelectorAll("main button, main a.btn, main label.tick")].filter((e) => e.getBoundingClientRect().height && e.getBoundingClientRect().height < 43).map((e) => e.textContent)); ok(!small.length, `too small to tap: ${small}`);
    await p.locator(".main button").click(); await wide("the form"); ok(await p.locator(".entry-foot .btn").isVisible(), "the save button is out of reach");
  });
};
