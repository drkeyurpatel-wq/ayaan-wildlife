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
    await p.goto(`${U}/journal`); await p.waitForSelector(".alert"); ok(/private windows/.test(await p.textContent(".alert")), "no reason given"); ok(!(await p.locator("text=Add your first sighting").count()), "still offers to add");
    await p.goto(`${U}/checklist?park=gir`); await p.waitForSelector(".ticklist li"); ok(/cannot be kept/.test(await p.textContent(".alert")), "no word on the list"); ok(await p.locator(".ticklist input").first().isDisabled(), "a tick that cannot be kept");
  });
  test("journal: a phone with no space left keeps the old journal and says why", async (p) => {
    await p.addInitScript(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (x) { if (window.noSpace) throw new DOMException("full", "QuotaExceededError"); return put.call(this, x); }; });
    await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await holds(p, 1); await p.evaluate(() => { window.noSpace = true; }); await row(p, "Sambar").locator("label").click(); await p.waitForSelector(".told .bad"); ok(/out of space/.test(await p.textContent(".told")), await p.textContent(".told")); ok(!(await row(p, "Sambar").locator("input").isChecked()), "shown as kept"); await holds(p, 1);
  });
  test("journal: a tick in one tab shows in the other", async (p, c) => { await journal(p); const q = await c.newPage(); await list(q, "gir"); await row(q, "Leopard").locator("label").click(); await p.waitForSelector(".stamps"); });
  /** Puts sightings straight into the database, each with a small made-up photo when asked. */
  const seed = (p, n, photo) => p.evaluate(async ([n, photo]) => {
    const db = await new Promise((yes) => { const r = indexedDB.open("wild-journal"); r.onsuccess = () => yes(r.result); }), t = db.transaction("sightings", "readwrite");
    const c = document.createElement("canvas"); c.width = c.height = 40; const shot = await new Promise((yes) => c.toBlob(yes, "image/jpeg")), t2 = db.transaction("sightings", "readwrite");
    for (let i = 0; i < n; i++) t2.objectStore("sightings").put({ id: `s${i}`, kind: "leopard", name: "Leopard", group: "mammal", park: "gir", place: null, date: `2025-0${1 + (i % 9)}-1${i % 10}`, made: 1.7e12 + i, quick: false, note: `note ${i}`, ...(photo && { photo: shot, thumb: shot }) });
    await new Promise((yes) => { t2.oncomplete = yes; }); db.close();
  }, [n, photo]);
  const said = (p, words) => until(p, (w) => new RegExp(w).test(document.querySelector(".told")?.textContent ?? ""), words.source).catch(async () => { throw new Error(`expected ${words}, but it says "${await p.textContent(".told")}"`); });
  const entry = (p) => p.locator(".entry"), shutEntry = (p) => entry(p).waitFor({ state: "detached" });

  test("journal: a half-written sighting survives Esc, the cross, Back and a reload", async (p) => {
    await journal(p); await p.locator(".main button").click(); await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await shutEntry(p); ok(!(await p.textContent(".told")), "a message about an empty form");
    await add(p, "Leopard", "gir"); await p.fill(".entry textarea", "On the wall at dusk"); await p.locator(".shot input[type=file]").setInputFiles(require("node:path").join(__dirname, "../../public/photos/ayaan-leopard-s.webp")); await p.waitForSelector(".shot img");
    const whole = async (photo) => { ok((await p.inputValue("[name=kind]")) === "Leopard" && (await p.inputValue(".entry textarea")) === "On the wall at dusk" && /Gir/.test(await p.inputValue("[name=park]")), "the words are gone"); ok((await p.locator(".shot img").count()) === (photo ? 1 : 0), "the photo is wrong"); };
    await p.keyboard.press("Escape"); await shutEntry(p); await said(p, /was not saved/); await p.click("text=Go on writing"); await whole(true);
    await p.click(".entry .close"); await shutEntry(p); await p.click(".told .shut"); await p.locator(".main button").click(); await whole(true);
    await p.click("text=Open a tick list", { force: true }).catch(() => {}); await p.evaluate(() => [...document.querySelectorAll("main a")].find((a) => /tick list/.test(a.textContent)).click()); await p.waitForSelector(".places.long li"); await p.goBack(); await said(p, /was not saved/); await p.click("text=Go on writing"); await whole(true);
    await p.reload(); await said(p, /was not saved/); await p.click("text=Go on writing"); await whole(false); ok(/choose the photo again/.test(await p.textContent(".entry .offer")), "no word about the photo");
    await p.click("text=Save sighting"); await holds(p, 1); ok((await stored(p))[0].note === "On the wall at dusk", "the note is not stored"); await p.reload(); await p.waitForSelector(".stamps"); await p.waitForTimeout(300); ok(!(await p.textContent(".told")), "a saved sighting is offered again");
    await p.locator(".main button").click(); ok((await p.inputValue("[name=kind]")) === "", "the next one is not empty");
  });
  test("journal: changes that were not saved can be taken up again or undone, and each sighting has its own", async (p) => {
    await list(p, "gir"); for (const n of ["Leopard", "Sambar"]) await row(p, n).locator("label").click(); await holds(p, 2);
    for (const [n, t] of [["Leopard", "first"], ["Sambar", "second"]]) { await row(p, n).locator("text=Add details").click(); await p.fill(".entry textarea", t); await p.keyboard.press("Escape"); await shutEntry(p); }
    await row(p, "Leopard").locator("text=Add details").click(); ok((await p.inputValue(".entry textarea")) === "first", "the first one is lost"); await p.click("text=Undo my changes"); ok((await p.inputValue(".entry textarea")) === "", "not undone"); await p.keyboard.press("Escape"); await shutEntry(p);
    await row(p, "Leopard").locator("text=Add details").click(); ok(!(await p.locator(".entry .offer").count()), "thrown away, but back again"); await p.keyboard.press("Escape"); await shutEntry(p);
    await row(p, "Sambar").locator("text=Add details").click(); ok((await p.inputValue(".entry textarea")) === "second", "the second one is lost"); await p.click("text=Save changes"); await shutEntry(p); ok((await stored(p)).map((s) => s.note ?? "").sort().join() === ",second", "stored wrongly");
    await journal(p); await p.click("text=Erase my journal"); await p.click("text=Erase everything"); await p.waitForSelector(".first"); ok((await p.evaluate(() => sessionStorage.getItem("wild-drafts"))) === "{}", "a draft outlives erasing");
  });
  test("journal: closing the window while it saves still saves", async (p) => {
    await journal(p); await add(p, "Leopard", "gir"); await p.evaluate(() => { document.querySelector(".entry-foot .btn").click(); document.querySelector(".entry .close").click(); }); await holds(p, 1); await said(p, /is in your journal/); ok(!(await entry(p).count()), "the window is back");
  });
  test("journal: two tabs changing one sighting keep both changes, and erasing in one leaves the other writing", async (p, c) => {
    await journal(p); await seed(p, 1, true); await p.reload(); await p.click(".diary .sighting"); const q = await c.newPage(); await journal(q); await q.click(".diary .sighting");
    await q.getByLabel("How many").fill("4"); await q.click("text=Remove the photo"); await q.click("text=Save changes"); await shutEntry(q); await p.fill(".entry textarea", "from the first tab"); await p.click("text=Save changes"); await shutEntry(p);
    let [s] = await stored(p); ok(s.note === "from the first tab" && s.count === 4 && !s.photo && !("photo" in s && s.photo), JSON.stringify({ ...s, photo: !!s.photo }));
    await p.waitForSelector(".diary :text('4 seen')"); await p.click(".diary .sighting"); await p.fill(".entry textarea", "still writing"); await q.click("text=Erase my journal"); await q.click("text=Erase everything"); await q.waitForSelector(".first"); await p.waitForSelector(".first", { state: "attached" });
    ok((await p.inputValue(".entry textarea")) === "still writing", "the window went away"); await p.click("text=Save changes"); await holds(p, 1); [s] = await stored(p); ok(s.note === "still writing" && s.count === 4 && s.name === "Leopard", JSON.stringify(s));
  });
  test("journal: a failed read is tried again, and never looks like an empty journal", async (p, c) => {
    await c.addInitScript(() => { const all = IDBObjectStore.prototype.getAll; window.fail = Number(sessionStorage.getItem("fail") || 0); IDBObjectStore.prototype.getAll = function () { if (window.fail > 0) { window.fail--; throw new DOMException("Connection to Indexed Database server lost", "UnknownError"); } return all.call(this); }; });
    await journal(p); await seed(p, 2); await p.evaluate(() => sessionStorage.setItem("fail", "1")); await p.reload(); await p.waitForSelector(".stamps");
    await p.evaluate(() => sessionStorage.setItem("fail", "2")); await p.reload(); await p.waitForSelector("h1:text('did not open')"); const words = await p.textContent("main"); ok(/Nothing has been erased/.test(words) && !/private/i.test(words), words); await p.click("text=Try again"); await p.waitForSelector(".stamps");
    await p.goto(`${U}/checklist?park=gir`); await p.waitForSelector(".alert"); ok(/did not open/.test(await p.textContent(".alert")) && (await p.locator(".ticklist input").first().isDisabled()), "the list takes ticks"); await p.click("text=Try again"); await p.waitForSelector(".tick.on");
    await p.evaluate(() => { window.fail = 9; }); const q = await c.newPage(); await q.addInitScript(() => sessionStorage.clear()); await list(q, "gir"); await row(q, "Sambar").locator("label").click(); await holds(q, 3); await p.waitForTimeout(500); ok((await p.locator(".tick.on").count()) === 1, "the list on the screen went away");
  });
  test("journal: a page saved before an update can still open the newer journal", async (p) => {
    await p.goto(`${U}/about`); await p.evaluate(() => new Promise((yes, no) => { const r = indexedDB.open("wild-journal", 2); r.onupgradeneeded = () => { r.result.createObjectStore("sightings", { keyPath: "id" }); r.result.createObjectStore("later"); }; r.onsuccess = () => { r.result.close(); yes(); }; r.onerror = () => no(r.error); }));
    await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await holds(p, 1); await p.reload(); await p.waitForSelector(".tick.on");
  });
  test("journal: a damaged backup gives back every good line, and a good copy fills the gaps", async (p) => {
    await journal(p); await seed(p, 45, true); await p.reload(); await p.waitForSelector(".stamps"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("text=Save a backup")]), text = require("node:fs").readFileSync(await d.path(), "utf8"), lines = text.split("\n"); ok(lines.length === 47, `${lines.length} lines`);
    const empty = async () => { await p.click("text=Erase my journal"); await p.click("text=Erase everything"); await p.waitForSelector(".first"); await p.evaluate(() => document.querySelector(".told .shut")?.click()); };
    const give = (t, name = "wild-india-journal-x.json") => p.setInputFiles("[name=backup]", { name, mimeType: "application/json", buffer: Buffer.from(t) });
    await empty(); await give(text); await said(p, /^45 sightings brought back\.×$/); await holds(p, 45); ok((await stored(p)).every((s) => s.photo.startsWith("\xff\xd8") && /^note/.test(s.note)), "not the same");
    await empty(); await give(lines.slice(0, 31).join("\n") + "\n" + lines[31].slice(0, 400)); await said(p, /^31 sightings brought back\. 1 photo in the backup is damaged and did not come back\. The file is damaged, and 14 more sightings could not be read/); await holds(p, 31);
    await p.evaluate(() => document.querySelector(".told .shut")?.click()); await give(text); await said(p, /^14 sightings and 1 missing photo brought back\. 31 were already here\.×$/); await holds(p, 45); ok((await stored(p)).every((s) => s.photo), "a photo is still missing");
    const hurt = [...lines]; hurt[5] = hurt[5].replace(/(base64,.{50})./, "$1*"); hurt[6] = hurt[6].replace(/(base64,.{50})./, '$1"'); hurt[7] = hurt[7].replace(/"date":"[^"]+"/, '"date":"2026-02-30"'); hurt[8] = hurt[8].slice(3);
    await empty(); await give(hurt.join("\r\n")); await said(p, /^43 sightings brought back\. 2 photos in the backup are damaged and did not come back\. The file is damaged, and 2 more sightings could not be read/); await holds(p, 43); ok((await stored(p)).filter((s) => !s.photo).every((s) => s.note), "the words beside a bad photo are gone");
    await empty(); await give("x" + lines.slice(1).join("\n")); await said(p, /^4[45] sightings brought back/);
    await empty(); await give(text.replace('"version":1', '"version":2')); await said(p, /newer version/); await holds(p, 0); await give(lines[0]); await said(p, /damaged and no sighting/);
  });
  test("journal: a bigger backup fills the device only part of the way, and says so", async (p) => {
    await journal(p); await seed(p, 50); await p.reload(); await p.waitForSelector(".stamps"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("text=Save a backup")]), file = await d.path(); await p.click("text=Erase my journal"); await p.click("text=Erase everything"); await p.waitForSelector(".first");
    await p.evaluate(() => { const put = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (x) { if (++n > 47) throw new DOMException("full", "QuotaExceededError"); return put.call(this, x); }; }); await p.setInputFiles("[name=backup]", file); await said(p, /^40 sightings brought back, but not the rest\. This device is out of space/); await holds(p, 40);
  });
  test("journal: a full device is named as the reason, and the words stay in the window", async (p) => {
    await journal(p); await seed(p, 1); await p.reload(); await p.click(".diary .sighting"); await p.fill(".entry textarea", "keep me");
    // The browser refuses the request, and gives its reason only when the whole job is called off.
    await p.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (x) { const t = this.transaction, r = put.call(this, x); let why = null; if (window.room) return r; Object.defineProperty(t, "error", { get: () => why }); t.db.addEventListener("abort", () => { why = new DOMException("full", "QuotaExceededError"); }, true); t.abort(); return r; }; });
    await p.click("text=Save changes"); await p.waitForSelector(".entry-foot .wrong"); ok(/out of space/.test(await p.textContent(".entry-foot .wrong")), await p.textContent(".entry-foot .wrong")); ok((await p.inputValue(".entry textarea")) === "keep me", "the words are gone");
    await p.evaluate(() => { window.room = true; }); await p.click("text=Save changes"); await shutEntry(p); ok((await stored(p))[0].note === "keep me", "not stored");
  });
  test("journal: odd days, numbers and long texts are spoken about, not changed in silence", async (p) => {
    await journal(p); await add(p, "Leopard", "gir"); const wrong = async (words) => { await p.click(".entry-foot .btn"); await until(p, (w) => new RegExp(w).test(document.querySelector(".entry .wrong")?.textContent ?? ""), words.source); };
    await p.fill("[name=date]", "0026-12-31"); await wrong(/too long ago/); await p.fill("[name=date]", "2999-01-01"); await wrong(/not come yet/); await p.fill("[name=date]", "2025-01-31"); await p.fill("[name=count]", "-3"); await wrong(/whole number/); ok(await p.evaluate(() => document.activeElement.name === "count"), "the focus is not on the mistake"); await p.fill("[name=count]", "");
    await p.fill(".entry textarea", "a".repeat(10000)); ok(!/full/.test(await p.textContent(".entry")), "full too soon"); await p.fill(".entry textarea", ""); await p.focus(".entry textarea"); await p.evaluate(() => document.execCommand("insertText", false, "b".repeat(25000))); await p.waitForSelector(".entry :text('This note is full')"); ok((await p.getAttribute("[name=kind]", "maxlength")) === "120", "a name of any length");
    await p.click("text=Save sighting"); await holds(p, 1); ok((await stored(p))[0].note.length === 20000, "the note was cut again");
    // Written down in India just after midnight, and opened in London, where it is still yesterday.
    await p.evaluate(async () => { const db = await new Promise((yes) => { const r = indexedDB.open("wild-journal"); r.onsuccess = () => yes(r.result); }), d = new Date(Date.now() + 864e5), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; db.transaction("sightings", "readwrite").objectStore("sightings").put({ id: "x", kind: "sambar", name: "Sambar", group: "mammal", park: "gir", place: null, date: day, made: 1, quick: true }); db.close(); });
    await p.reload(); await p.locator(".diary .sighting", { hasText: "Sambar" }).click(); await p.fill(".entry textarea", "seen from the train"); await p.click("text=Save changes"); await shutEntry(p);
  });
  test("journal: the browser is asked again to keep the journal once the app is on the home screen", async (p) => {
    await p.addInitScript(() => { window.asked = 0; navigator.storage.persisted = async () => false; navigator.storage.persist = async () => { window.asked++; return false; }; const m = window.matchMedia; window.matchMedia = (q) => (/standalone/.test(q) ? { matches: localStorage.getItem("home") === "yes" } : m.call(window, q)); });
    await list(p, "gir"); const times = async (n, what) => { await p.waitForTimeout(200); const a = await p.evaluate(() => window.asked); ok(a === n, `${what}: asked ${a} times`); };
    await row(p, "Leopard").locator("label").click(); await holds(p, 1); await times(1, "the first save"); await row(p, "Sambar").locator("label").click(); await holds(p, 2); await times(1, "the second save"); await p.evaluate(() => window.dispatchEvent(new Event("appinstalled"))); await times(2, "installed");
    await p.evaluate(() => { localStorage.setItem("wild-journal-asked", "2026-01-01"); }); await row(p, "Nilgai").locator("label").click(); await holds(p, 3); await times(2, "in a tab on another day"); await p.evaluate(() => localStorage.setItem("home", "yes")); await row(p, "Nilgai").locator("label").click(); await row(p, "Nilgai").locator("label").click(); await holds(p, 3); await times(3, "from the home screen");
  });
  test("journal: after deleting and undoing, the keyboard is still where the visitor was", async (p) => {
    await journal(p); await p.locator(".main button").focus(); await p.keyboard.press("Enter"); await p.fill("[name=kind]", "Leopard"); await p.keyboard.press("Enter"); await p.click("text=Save sighting"); await holds(p, 1); await until(p, () => document.activeElement.dataset.id || document.activeElement.tagName === "H1");
    await seed(p, 3); await p.reload(); await p.waitForSelector(".stamps"); const on = () => p.evaluate(() => document.activeElement.textContent);
    for (const park of [false, true]) { if (park) await p.click(".stamps button"); await p.locator(`${park ? "dialog" : ".diary"} .sighting`).first().click(); await p.locator("text=Delete this sighting").focus(); await p.keyboard.press("Enter"); await until(p, () => document.activeElement.textContent === "Undo").catch(async () => { throw new Error(`after deleting: ${await on()}`); }); await p.keyboard.press("Enter"); await said(p, /is back/); await until(p, () => document.activeElement.matches(".sighting")).catch(async () => { throw new Error(`after undo: ${await on()}`); }); }
  });
  test("journal: the name and the cross of a window stay in view, and never lie over the form", async (p) => {
    await p.setViewportSize({ width: 360, height: 640 }); await journal(p); await seed(p, 40); await p.reload(); await p.click(".stamps button"); const seen = (what, sel) => p.evaluate(([what, sel]) => { const d = document.querySelector(sel), b = d.querySelector(".close").getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return hit?.matches(".close") && b.y >= 0 && b.right <= innerWidth ? "" : `${what}: the cross is at ${Math.round(b.x)}, ${Math.round(b.y)}`; }, [what, sel]);
    await p.evaluate(() => { document.querySelector(".visit").scrollTop = 1500; }); let bad = await seen("the park window", ".visit"); ok(!bad, bad); await p.locator(".visit .sighting").last().click();
    await p.evaluate(() => { document.querySelector(".entry-body").scrollTop = 300; }); bad = await seen("the form", ".entry"); ok(!bad, bad); const over = await p.evaluate(() => { const b = document.querySelector(".entry .close").getBoundingClientRect(), r = document.querySelector(".entry-body").getBoundingClientRect(); return r.top < b.bottom; }); ok(!over, "the form is under the cross"); await p.keyboard.press("Escape"); await shutEntry(p);
    await p.click(".visit button:text('Share this trip')"); await p.waitForSelector("canvas[data-ready]"); await p.evaluate(() => { document.querySelector(".share").scrollTop = 400; }); bad = await seen("the share window", ".share"); ok(!bad, bad); await p.setViewportSize({ width: 1000, height: 420 }); await p.evaluate(() => { document.querySelector(".share").scrollTop = 200; }); bad = await seen("the wide share window", ".share"); ok(!bad, bad);
    ok(await p.evaluate(() => document.querySelector(".share-side").getBoundingClientRect().left > document.querySelector(".share canvas").getBoundingClientRect().right), "the choices are not beside the picture");
  });
  test("journal: iPhones hear about the week on both pages, and once more after 20 new sightings", async (p, c) => {
    await c.addInitScript(() => { Object.defineProperty(navigator, "userAgent", { get: () => "iPhone" }); }); await journal(p); ok(/In a private window, your journal is deleted/.test(await p.textContent(".first")), "no word about private windows");
    await seed(p, 3); await p.reload(); await p.waitForSelector(".hint"); ok(/In a private window/.test(await p.textContent(".keep")), "no word about private windows under Keep it safe"); await p.goto(`${U}/checklist?park=gir`); await p.waitForSelector("text=clear a website's ticks"); await journal(p); await p.click("text=Close this note"); ok(!(await p.locator(".hint").count()), "still there");
    await p.evaluate(() => localStorage.setItem("wild-journal-hint", "2023-01-01")); await p.reload(); await p.waitForSelector(".stamps"); ok(!(await p.locator(".hint").count()), "back too soon"); await seed(p, 25); await p.reload(); await p.waitForSelector(".hint"); ok(/added 25 sightings that are not in a backup/.test(await p.textContent(".hint")), await p.textContent(".hint"));
    await p.click("text=Do not show this again"); await p.reload(); await p.waitForSelector(".stamps"); ok(!(await p.locator(".hint").count()), "back a third time");
  });
  test("tick list: birds out of season are hidden until asked for, and a search looks everywhere", async (p) => {
    await p.addInitScript(() => { const D = Date, jul = new D(2026, 6, 10, 9).getTime(); window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [jul])); } static now() { return jul; } }; });
    await list(p, "keoladeo"); await p.locator(".switch button", { hasText: "Birds" }).click(); ok(/here in July/.test(await p.textContent(".toggle.only")), "wrong month"); const few = await p.locator(".ticklist li").count();
    await p.click(".toggle.only"); await until(p, (n) => document.querySelectorAll(".ticklist li").length > n, few); await p.fill("[name=find]", "jackal"); await p.waitForSelector(".ticklist :text('Golden Jackal')");
    await p.fill("[name=find]", "kangaroo"); await p.click("text=Add “kangaroo”"); ok((await p.inputValue("[name=kind]")) === "kangaroo" && /Keoladeo/.test(await p.inputValue("[name=park]")), "the form starts empty"); await p.click("text=Save sighting"); await p.waitForSelector("#extra"); ok(/1 more you added/.test(await p.textContent(".tallies")), await p.textContent(".tallies"));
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
    await p.click(".stamps button"); await p.click(".visit button:text('Share this trip')"); await p.waitForSelector("canvas[data-ready]");
    const look = await p.evaluate(() => { const c = document.querySelector("canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4000) seen.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`); return { w: c.width, h: c.height, colours: seen.size, words: window.drawn.join(" ") }; });
    ok(look.w === 1080 && look.h === 1350 && look.colours > 3, JSON.stringify(look)); ok(/Leopard/.test(look.words) && /Leopard seen in Gir/.test(look.words) && /wildindia\.app/.test(look.words), look.words); ok(!/SECRET/.test(look.words), "the note is in the picture");
    const [d] = await Promise.all([p.waitForEvent("download"), p.click("text=Save the picture")]); ok(d.suggestedFilename() === "wild-india.png", d.suggestedFilename());
  });
  /** The day n days ago, as the journal writes it. */
  const ago = (n) => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  /** Puts these sightings in the journal: kind, name, park and day, and anything else. */
  const put = async (p, ...all) => { await journal(p); await p.evaluate(async (all) => { const db = await new Promise((yes) => { const r = indexedDB.open("wild-journal"); r.onsuccess = () => yes(r.result); }), t = db.transaction("sightings", "readwrite"); all.forEach(([kind, name, park, date, more], i) => t.objectStore("sightings").put({ id: `p${i}`, kind, name, group: "mammal", park, place: null, date, made: 1e12 + i, quick: true, ...more })); await new Promise((yes) => { t.oncomplete = yes; }); db.close(); }, all); };
  /** Changes the list of kinds on its way to the page. */
  const kinds = (c, change) => c.route("**/checklist.json", async (r) => { const x = await r.fetch(), j = await x.json(); change(j.kinds); await r.fulfill({ response: x, json: j }); });
  const names = (p, sel) => p.locator(`${sel} .tick-name b`).allTextContents();

  test("tick list: ticks go to the day you choose, until you close the list", async (p) => {
    await list(p, "gir"); ok(/^Ticks are for today, \d+ [A-Z][a-z]+\.$/.test(await p.textContent(".tick-day p")), await p.textContent(".tick-day p")); await row(p, "Nilgai").locator("label").click(); await holds(p, 1);
    await p.click("text=Change the day"); await p.fill("[name=day]", "2999-01-01"); await p.waitForSelector(".tick-day .wrong"); ok(/today/.test(await p.textContent(".tick-day p")), "took a day that has not come"); await p.fill("[name=day]", "2026-02-14"); await until(p, () => /14 February 2026/.test(document.querySelector(".tick-day p").textContent)); ok(!(await p.locator(".tick-day .wrong").count()), "still says it is wrong");
    await row(p, "Leopard").locator("label").click(); await row(p, "Sambar").locator("label").click(); await holds(p, 3); const days = Object.fromEntries((await stored(p)).map((s) => [s.kind, s.date])); ok(days.leopard === "2026-02-14" && days.sambar === "2026-02-14" && days.nilgai === ago(0), JSON.stringify(days));
    await row(p, "Sambar").locator("label").click(); await holds(p, 2); await row(p, "Nilgai").locator("label").click(); await said(p, /Seen it again on 14 Feb 2026/); await p.click("text=Add that day"); await holds(p, 3); ok((await stored(p)).some((s) => s.kind === "nilgai" && s.date === "2026-02-14"), "the second nilgai has the wrong day");
    await p.click("text=All tick lists"); await p.locator(".places a", { hasText: "Gir" }).first().click(); await until(p, () => /for today/.test(document.querySelector(".tick-day p")?.textContent ?? ""));
  });
  test("tick list: a wrong tick from another day can be opened and deleted", async (p) => {
    await put(p, ["leopard", "Leopard", "gir", ago(3)]); await list(p, "gir"); await row(p, "Leopard").locator("label").click(); await said(p, /so the tick stays\. Seen it again today\? Or open it to change or delete it/); ok((await p.locator(".told button").allTextContents()).join() === "Add today,Open it,×", "the wrong buttons");
    await p.click(".told button:text-is('Open it')"); await p.click("text=Delete this sighting"); await holds(p, 0); ok(!(await row(p, "Leopard").locator("input").isChecked()), "still ticked");
  });
  test("tick list: a row shows that a photo, a note or a number was kept", async (p) => {
    await put(p, ["leopard", "Leopard", "gir", ago(3), { note: "On the wall" }], ["sambar", "Sambar", "gir", ago(3), { count: 7 }], ["nilgai", "Nilgai", "gir", ago(3)]); await list(p, "gir"); await p.waitForSelector(".tick.on");
    await row(p, "Nilgai").locator("text=Add details").click(); await p.locator(".shot input[type=file]").setInputFiles(require("node:path").join(__dirname, "../../public/photos/ayaan-leopard-s.webp")); await p.waitForSelector(".shot img"); await p.click("text=Save changes"); await shutEntry(p);
    for (const [n, w] of [["Leopard", "Your note"], ["Sambar", "7 seen"], ["Nilgai", "Your photo"]]) ok((await row(p, n).locator("button").textContent()) === w, `${n}: ${await row(p, n).locator("button").textContent()}`); ok(await row(p, "Nilgai").locator("button img").count(), "no small photo");
  });
  test("tick list: a search that finds little in the park looks through every kind", async (p) => {
    await list(p, "gir"); await p.fill("[name=find]", "red panda"); await p.waitForSelector("#more"); ok((await names(p, ".ticklist"))[0] === "Red Panda", (await names(p, ".ticklist")).join()); ok(!(await p.locator("text=Nothing like that").count()), "says there is nothing");
    await row(p, "Red Panda").locator("label").click(); await holds(p, 1); await p.fill("[name=find]", ""); await p.waitForSelector("#extra"); await row(p, "Red Panda").locator("label").click(); await holds(p, 0); ok(!(await p.locator("#extra").count()), "cannot be unticked"); await p.fill("[name=find]", "leopard"); await p.waitForTimeout(300); ok((await names(p, ".ticklist"))[0] === "Leopard", "the park's own leopard is not first");
  });
  test("tick list: everyday names find the right animal, and the middle of a scientific name finds nothing", async (p) => {
    await list(p, "all"); const first = async (typed, want) => { await p.fill("[name=find]", typed); await until(p, (w) => new RegExp(w).test(document.querySelector(".ticklist .tick-name b")?.textContent ?? ""), want, 3000).catch(async () => { throw new Error(`"${typed}" finds ${(await names(p, ".ticklist")).slice(0, 4)}`); }); };
    for (const [typed, want] of [["hanuman langur", "Grey Langur"], ["hanuman langur monkey", "Grey Langur"], ["seven sisters", "Jungle Babbler"], ["crow pheasant", "Greater Coucal"], ["jungle crow", "Large-billed Crow"], ["bat", "Bat|Flying Fox"], ["tiger", "Tiger$"], ["crab", "Crab"], ["Panthera pardus", "^Leopard$"], ["kingfishr", "Kingfisher"]]) await first(typed, want);
    await p.fill("[name=find]", "bat"); await p.waitForTimeout(400); const bats = await names(p, ".ticklist"); ok(!bats.some((n) => /Frogmouth|Turtle|Terrapin|Cheetah/.test(n)), bats.join()); await p.fill("[name=find]", "crab"); await p.waitForTimeout(400); const crabs = await names(p, ".ticklist"); ok(/Crab( \(|$)/.test(crabs[0]), crabs.slice(0, 4).join());
  });
  test("tick list: Hindi names are shown and can be searched", async (p, c) => {
    await kinds(c, (all) => { all.find((k) => k.id === "leopard").hindi = "tendua"; }); await list(p, "gir"); ok(/Hindi: tendua/.test(await row(p, "Leopard").textContent()), "not shown"); await p.fill("[name=find]", "tendua"); await until(p, () => document.querySelector(".ticklist .tick-name b")?.textContent === "Leopard");
  });
  test("journal: a name typed by hand joins the kind that is added to the list later", async (p, c) => {
    await kinds(c, (all) => { all.push({ id: "test-gecko", name: "Test Gecko (Wall Lizard)", group: "reptile", track: "reptile", also: "Room Gecko, House Lizard" }); });
    await put(p, [null, "room gecko", "gir", ago(9), { quick: false }], [null, "Wall lizard", "gir", ago(8), { quick: false }], ["test-gecko", "Test Gecko (Wall Lizard)", "gir", ago(7)], [null, "butterfly", "gir", ago(6), { group: "other" }]); await p.reload();
    await until(p, () => /2 kinds of wildlife in 1 park/.test(document.querySelector("h1").textContent)).catch(async () => { throw new Error(await p.textContent("h1")); }); const life = await p.textContent("[aria-labelledby=life]"); ok(/Seen 3 times/.test(life) && /butterfly/.test(life), life); ok((await stored(p)).some((s) => s.kind === null && s.name === "room gecko"), "what was typed is changed");
  });
  test("journal: the next park of a planned trip is waiting among the stamps and the tick lists", async (p) => {
    await put(p, ["leopard", "Leopard", "gir", ago(9)]); await p.reload(); ok((await p.locator(".stamps .next a").getAttribute("href")) === "/", "no general next park");
    await p.evaluate(() => localStorage.setItem("wild-india-trip", JSON.stringify({ trip: { stops: [{ slug: "gir" }, { slug: "no-such-park" }, { slug: "velavadar" }] } }))); await p.reload(); await until(p, () => /Velavadar is next on your trip/.test(document.querySelector(".stamps .next")?.textContent ?? ""));
    await p.click(".stamps .next a"); await p.waitForURL(/park=velavadar/); await p.click("text=All tick lists"); await p.waitForSelector("#planned"); ok((await p.locator("[aria-labelledby=planned] b").allTextContents()).join() === "Gir,Velavadar", "the wrong parks");
    for (const bad of ["{}", "nonsense", '{"trip":{"stops":5}}', '{"trip":null}']) { await p.evaluate((b) => localStorage.setItem("wild-india-trip", b), bad); await p.reload(); await p.waitForSelector(".places.long li"); ok(!(await p.locator("#planned").count()), `a trip from ${bad}`); }
  });
  /** Everything written in the picture since the last look, and its size. */
  const drawn = async (p) => { await p.waitForTimeout(700); await p.waitForSelector("canvas[data-ready]"); return p.evaluate(() => { const c = document.querySelector(".share canvas"), words = window.drawn.join("|"); window.drawn = []; return { words, size: `${c.width}x${c.height}` }; }); };
  const spy = (p) => p.addInitScript(() => { window.drawn = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.drawn.push(t); return f.call(this, t, ...a); }; });
  test("journal: a trip can be shared from the diary, in two shapes, and today's date is never in it by itself", async (p) => {
    await spy(p); await put(p, ["leopard", "Leopard", "gir", ago(1)], ["sambar", "Sambar", "gir", ago(2)], ["bengal-tiger", "Bengal Tiger", "kanha", ago(30)]); await p.reload(); await p.waitForSelector(".diary"); ok((await p.locator(".diary button:text('Share this trip')").count()) === 2, "not one button for each trip"); ok(/Only you can see this/.test(await p.textContent("main")), "no word on who can see it");
    await p.locator(".diary button:text('Share this trip')").first().click(); let d = await drawn(p); ok(/2 kinds seen in Gir/.test(d.words) && !/20\d\d/.test(d.words) && d.size === "1080x1350", JSON.stringify(d)); ok(/yesterday/.test(await p.textContent(".share")) && /Only you can see this/.test(await p.textContent(".share")), "no reason given");
    await p.click("text=Show the dates"); d = await drawn(p); ok(/20\d\d/.test(d.words), "no dates when asked for"); await p.click(".share .switch :text('Tall')"); d = await drawn(p); ok(d.size === "1080x1920" && /Leopard/.test(d.words) && /Sambar/.test(d.words), JSON.stringify(d)); await p.click(".share .close");
    await p.click("text=Share my life list"); d = await drawn(p); ok(!/20\d\d/.test(d.words), "the life list shows yesterday"); await p.click(".share .close"); await p.locator(".diary button:text('Share this trip')").last().click(); d = await drawn(p); ok(/20\d\d/.test(d.words), "an old trip has no date");
    ok((d.words.match(/Bengal Tiger/g) ?? []).length === 1 && (d.words.match(/20\d\d/g) ?? []).length === 1, `said twice: ${d.words}`);
  });
  test("journal: the picture names all four animals of a park with a long name, and asks to check a photo", async (p) => {
    await spy(p); await put(p, ...[["nicobar-megapode", "Nicobar Megapode"], ["nicobar-pigeon", "Nicobar Pigeon"], ["saltwater-crocodile", "Saltwater Crocodile"], ["leatherback-sea-turtle", "Leatherback Sea Turtle"]].map(([k, n]) => [k, n, "nicobar-sanctuaries", ago(9)])); await p.reload(); await p.locator(".diary .sighting").first().click();
    await p.locator(".shot input[type=file]").setInputFiles(require("node:path").join(__dirname, "../../public/photos/ayaan-leopard-s.webp")); await p.waitForSelector(".shot img"); await p.click("text=Save changes"); await shutEntry(p); await p.click(".diary button:text('Share this trip')");
    for (const how of ["plain", "photo"]) { if (how === "photo") { ok(!/number plate/.test(await p.textContent(".share")), "asks before there is a photo"); await p.locator(".pick-photo button").nth(1).click(); ok(/number plate/.test(await p.textContent(".share")), "does not ask"); } for (const shape of ["For a chat", "Tall"]) { await p.click(`.share .switch :text('${shape}')`); const { words } = await drawn(p); if (words) ok(/Megapode/.test(words) && /Pigeon/.test(words) && /Crocodile/.test(words) && /Leatherback/.test(words) && !/more/.test(words), `${how}, ${shape}: ${words}`); } }
  });
  test("journal: a long journal has links to its parts and a short first life list", async (p) => {
    await p.goto(`${U}/journal`); const some = await p.evaluate(async () => (await (await fetch("/checklist.json")).json()).kinds.slice(0, 30).map((k) => [k.id, k.name])); await put(p, ...some.map(([k, n], i) => [k, n, "gir", ago(9 + i)])); await p.reload(); await p.waitForSelector(".jumps"); ok((await p.locator("[aria-labelledby=life] .sightings li").count()) === 12, "not twelve");
    await p.click("text=Show 18 more"); ok((await p.locator("[aria-labelledby=life] .sightings li").count()) === 30, "not all"); await p.setViewportSize({ width: 390, height: 740 }); for (const at of ["diary", "keep"]) { await p.click(`.jumps a[href='#${at}']`); await p.waitForTimeout(400); const y = await p.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, at); ok(y > 50 && y < 300, `${at} is at ${y}`); }
    ok(await p.evaluate(() => { const d = document.body.appendChild(document.createElement("p")); d.className = "what"; return getComputedStyle(d).display === "block"; }), "the journal's rules reach the trip page");
  });
  test("tick list: on a phone the search box moves up, so the answers fit above the keyboard", async (p, c) => {
    const phone = await c.browser().newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }), q = await phone.newPage();
    try { await list(q, "nalsarovar"); await q.tap("[name=find]"); await q.fill("[name=find]", "duck"); await q.waitForTimeout(500); const b = await q.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { box: r("[name=find]").top, first: r(".ticklist li").bottom }; }); ok(b.box >= 56 && b.box < 80 && b.first < 220, JSON.stringify(b)); } finally { await phone.close(); }
  });
  test("journal and tick lists still fit with large text", async (p) => {
    await p.setViewportSize({ width: 320, height: 740 }); const bad = [];
    const look = async (what) => { await p.addStyleTag({ content: "html{font-size:200%!important}" }); await p.waitForTimeout(200); bad.push(...await p.evaluate((what) => [...document.querySelectorAll("main *, dialog[open] *")].filter((e) => !e.closest("svg *, .sr") && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${what}: ${e.tagName} ${e.getAttribute("class")} "${e.textContent.slice(0, 20)}"`).slice(0, 3), what)); };
    await journal(p); await look("the first visit"); await p.goto(`${U}/privacy`); await look("/privacy"); await p.goto(`${U}/checklist`); await p.waitForSelector(".places.long li"); await look("the park picker");
    await list(p, "gir"); await look("a tick list"); await p.locator(".ticklist label").first().click(); await holds(p, 1); await look("a ticked list"); await journal(p); await look("the journal");
    await p.click(".stamps button"); await look("a visit"); await p.click(".visit button:text('Share this trip')"); await p.waitForSelector("canvas[data-ready]"); await look("the share window"); await journal(p); await p.locator(".main button").click(); await look("the form"); ok(!bad.length, bad.join("; "));
  });
  test("journal and tick lists fit a small phone", async (p) => {
    await p.setViewportSize({ width: 360, height: 740 }); const wide = async (what) => { const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(w <= 360, `${what} is ${w} wide`); };
    await journal(p); await wide("the first visit"); await p.goto(`${U}/privacy`); await wide("/privacy"); await p.goto(`${U}/checklist`); await p.waitForSelector(".places.long li"); await wide("the park picker");
    for (const s of ["mahatma-gandhi-marine", "nagarjunsagar-srisailam", "gir"]) { await list(p, s); await wide(s); await p.locator(".ticklist label").first().click(); } await holds(p, 3); await journal(p); await wide("the journal");
    const small = await p.evaluate(() => [...document.querySelectorAll("main button, main a.btn, main label.tick")].filter((e) => e.getBoundingClientRect().height && e.getBoundingClientRect().height < 43).map((e) => e.textContent)); ok(!small.length, `too small to tap: ${small}`);
    await p.locator(".main button").click(); await wide("the form"); ok(await p.locator(".entry-foot .btn").isVisible(), "the save button is out of reach");
  });

  /** Gives a backup to the page, with no older message left on the screen. */
  const bring = async (p, text) => { await p.evaluate(() => document.querySelector(".told .shut")?.click()); await p.setInputFiles("[name=backup]", { name: "wild-india-journal-x.json", mimeType: "application/json", buffer: Buffer.from(text) }); };
  const backup = async (p) => { const [d] = await Promise.all([p.waitForEvent("download"), p.click("text=Save a backup")]); return require("node:fs").readFileSync(await d.path(), "utf8"); };
  const erase = async (p) => { await p.click("text=Erase my journal"); await p.click("text=Erase everything"); await p.waitForSelector(".first"); };
  const openRow = async (p) => { await p.click(".diary .sighting"); await p.waitForSelector(".entry"); };
  const saveEntry = async (p) => { await p.click(".entry-foot .btn"); await shutEntry(p); };
  /** A real press with the mouse: down, a short wait, and up again at the same spot. */
  const press = async (p, place) => { const b = await p.locator(place).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up(); };
  const photoFile = require("node:path").join(__dirname, "../../public/photos/ayaan-leopard-s.webp");

  test("journal: a newer backup fills the empty boxes, and says when something is different", async (p) => {
    await journal(p); await seed(p, 3); await p.reload(); await p.waitForSelector(".stamps"); const line = (o) => JSON.stringify({ kind: "leopard", name: "Leopard", group: "mammal", park: "gir", place: null, made: 1.7e12, quick: false, ...o }), file = (...l) => `{"app":"Wild India journal","version":1,"count":${l.length},"sightings":[\n${l.join(",\n")}\n]}`;
    const old = await backup(p), s0 = { id: "s0", date: "2025-01-10" }, s1 = { id: "s1", date: "2025-02-11" }; await erase(p);
    await bring(p, file(line(s0), line({ ...s1, note: "mine" }))); await said(p, /^2 sightings brought back\.×$/);
    await bring(p, file(line({ ...s0, note: "Written later", count: 2 }), line({ ...s1, note: "mine" }))); await said(p, /^1 sighting got back a missing note, number or place\.×$/);
    let all = await stored(p); ok(all.find((s) => s.id === "s0").note === "Written later" && all.find((s) => s.id === "s0").count === 2, "the note or the number did not come back");
    await bring(p, file(line({ ...s0, note: "Written later", count: 2 }), line({ ...s1, note: "another" }))); await said(p, /^Nothing new was added\. 1 sighting is different in the backup\. We kept the one in your journal\. Keep the file/);
    await bring(p, old); await said(p, /^1 sighting brought back\. 2 were already here\. 2 sightings are different in the backup\. We kept the ones in your journal/); all = await stored(p); ok(all.length === 3 && all.find((s) => s.id === "s1").note === "mine", "the journal's own note was replaced");
    await bring(p, file(line({ ...s0, date: "2025-01-12", note: "Written later", count: 2 }))); await said(p, /1 sighting is different/); await bring(p, await backup(p)); await said(p, /^Everything in that backup is already here\.×$/);
  });
  test("journal: words written after a photo survive when the photo is damaged, and a photo that cannot open is left out", async (p) => {
    await journal(p); await add(p, "Leopard", "gir"); await p.locator(".shot input[type=file]").setInputFiles(photoFile); await p.waitForSelector(".shot img"); await saveEntry(p); await holds(p, 1);
    await openRow(p); await p.fill(".entry textarea", "My precious note"); await p.getByLabel("How many").fill("7"); await saveEntry(p);
    const good = await backup(p), cut = good.replace(/(base64,.{50})./, '$1"'), blank = good.replace(/("photo":"data:image\/jpeg;base64,.{40}).{3000}/, (all, head) => head + "A".repeat(3000)); ok(cut !== good && blank !== good, "nothing was damaged");
    for (const [name, text] of [["cut", cut], ["blank", blank]]) {
      await erase(p); await bring(p, text); await said(p, /^1 sighting brought back\. 1 photo in the backup is damaged and did not come back\. Keep the file/);
      let [s] = await stored(p); ok(s.note === "My precious note" && s.count === 7, `${name}: the note is lost`); ok(!s.photo && !s.thumb, `${name}: a broken photo was kept`);
      await bring(p, good); await said(p, /^1 missing photo brought back\.×$/); [s] = await stored(p); ok(s.photo.startsWith("\xff\xd8") && s.thumb, `${name}: the good photo did not come back`);
    }
  });
  test("journal: a backup on one line does not count photos that never were", async (p) => {
    await journal(p); await seed(p, 2, true); await p.reload(); await p.waitForSelector(".stamps"); const x = JSON.parse(await backup(p)); delete x.sightings[0].photo; delete x.sightings[0].thumb; await erase(p);
    await bring(p, JSON.stringify(x)); await said(p, /^2 sightings brought back\.×$/); ok((await stored(p)).filter((s) => s.photo).length === 1, "the photo is not right");
  });
  test("journal: one press on Save is enough while a list of answers is open", async (p) => {
    await p.setViewportSize({ width: 1280, height: 1000 }); await journal(p); let n = 0;
    for (const words of ["hiran", "Lion", "Wolf spider"]) { await p.locator(".main button").click(); await p.locator("[name=kind]").pressSequentially(words); await p.waitForSelector("[role=option]:visible"); await press(p, ".entry-foot .btn"); await shutEntry(p).catch(() => { throw new Error(`"${words}": the first press did nothing`); }); await holds(p, ++n); }
    await p.locator(".main button").click(); await p.fill("[name=kind]", "Wolf spider"); await p.click("[name=park]"); await p.waitForSelector("[role=option]:visible"); await press(p, ".entry-foot .btn"); await shutEntry(p).catch(() => { throw new Error("the first press did nothing with the list of parks open"); }); await holds(p, ++n);
    await p.locator(".main button").click(); await p.fill("[name=kind]", "mor"); await p.waitForSelector("[role=option]:visible"); await press(p, ".entry .close"); await shutEntry(p);
  });
  test("journal: Enter never puts another animal in place of a Hindi word", async (p) => {
    await p.addInitScript(() => localStorage.setItem("wild-journal-park", "gir")); await journal(p); await p.locator(".main button").click(); await p.waitForSelector(".combo-title");
    for (const [typed, want] of [["બાઘડો", "બાઘડો"], ["வரையாடு", "வரையாடு"], ["🐯", "🐯"], ["साँप", "साँप"], ["चिड़िया", "चिड़िया"], ["मुर्गी", "मुर्गी"], ["વાઘ", "Bengal Tiger"], ["बाघ", "Bengal Tiger"], ["मोर", "Indian Peafowl"], ["मगरमच्छ", "Mugger Crocodile"], ["लंगूर", "Northern Plains Grey Langur"], ["sambhar", "Sambar"], ["રીંછ", "રીંછ"], ["દીપડો", "Leopard"], ["કાળિયાર", "Blackbuck"]]) {
      await p.fill("[name=kind]", typed); await p.waitForTimeout(60); ok(!/Often seen/.test(await p.textContent(".combo")), `"${typed}" counts as nothing`); await p.press("[name=kind]", "Enter"); await p.waitForTimeout(60);
      const now = await p.inputValue("[name=kind]"); ok(now === want, `"${typed}" became "${now}"`); ok((await p.locator(".what").count()) === (want === typed ? 1 : 0), `"${typed}": the question what it is`);
    }
    await p.fill("[name=kind]", "चिड़िया"); await p.press("[name=kind]", "Enter"); await p.click(".what :text('A bird')"); await saveEntry(p); await holds(p, 1); const [s] = await stored(p); ok(s.name === "चिड़िया" && s.group === "bird" && s.kind === null, JSON.stringify(s));
    await list(p, "gir"); const names = () => p.locator("ul.ticklist").first().locator(".tick-name b").allTextContents();
    for (const [typed, want] of [["मोर", /^Indian Peafowl$/], ["लंगूर", /^Northern Plains Grey Langur$/], ["hiran", /Chital.*Sambar|Sambar.*Chital/], ["ullu", /Owl/], ["saanp", /Cobra/]]) { await p.fill("[name=find]", typed); await p.waitForTimeout(250); ok(want.test((await names()).join()), `"${typed}" finds ${await names()}`); }
    await p.fill("[name=find]", "🐯"); await p.waitForSelector(".empty"); ok(!(await names()).length, "a sign that means nothing shows every animal");
  });
  test("journal: a park typed in full is chosen, and a name we do not know is asked about", async (p) => {
    await p.addInitScript(() => localStorage.setItem("wild-journal-park", "gir")); await journal(p);
    for (const [i, typed] of ["Kaziranga", "kaziranga national park", "काजीरंगा"].entries()) { await add(p, "Sambar"); await p.fill("[name=park]", typed); if (i) await p.click(".entry textarea"); if (i) ok(/^Kaziranga, Assam$/.test(await p.inputValue("[name=park]")), `"${typed}" became "${await p.inputValue("[name=park]")}"`); await p.click(".entry-foot .btn"); await shutEntry(p); await holds(p, i + 1); ok((await stored(p)).every((s) => s.park === "kaziranga"), `"${typed}" was saved in another park`); await p.evaluate(() => localStorage.setItem("wild-journal-park", "gir")); }
    await add(p, "Sambar"); await p.fill("[name=park]", "Nani's village"); await p.press("[name=park]", "Enter"); await p.click(".entry textarea"); ok((await p.inputValue("[name=park]")) === "Nani's village", "the words are gone"); ok(/Choose the park from the list/.test(await p.textContent(".entry .wrong")), "no word about it");
    await p.click(".entry-foot .btn"); await p.waitForTimeout(200); await holds(p, 3); ok(await p.evaluate(() => document.activeElement.name === "park"), "the focus is not on the mistake"); await p.click("[role=option]:visible >> text=Somewhere else"); await saveEntry(p); await holds(p, 4); ok((await stored(p)).some((s) => s.park === null), "not saved without a park");
  });
  test("journal: a half-written animal of your own is offered by the next new sighting", async (p) => {
    await list(p, "gir"); for (const n of ["one", "two"]) { await p.fill("[name=find]", `zzq ${n}`); await p.click(`text=Add “zzq ${n}”`); await p.fill(".entry textarea", `note ${n}`); await p.keyboard.press("Escape"); await shutEntry(p); }
    await p.reload(); await journal(p); for (const n of ["two", "one"]) { await p.locator(".main button").click(); ok(/not saved yet/.test(await p.textContent(".entry .offer")), `no word about ${n}`); ok((await p.inputValue("[name=kind]")) === `zzq ${n}` && (await p.inputValue(".entry textarea")) === `note ${n}`, `${n} is not offered`); await saveEntry(p); }
    await p.locator(".main button").click(); ok(!(await p.inputValue("[name=kind]")) && !(await p.locator(".entry .offer").count()), "the third is not empty"); await holds(p, 2);
  });
  test("journal: a photo that is still being worked on waits for its own sighting", async (p) => {
    await p.addInitScript(() => { const real = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (...a) { setTimeout(() => real.apply(this, a), 700); }; });
    await journal(p); await p.locator(".main button").click(); await p.locator(".shot input[type=file]").setInputFiles(photoFile); await p.keyboard.press("Escape"); if (await entry(p).count()) await p.keyboard.press("Escape"); await shutEntry(p); await said(p, /was not saved/);
    await p.click("text=Go on writing"); ok(/not saved yet/.test(await p.textContent(".entry .offer")), "no word about it"); await p.waitForSelector(".shot img"); ok(!/choose the photo again/.test(await p.textContent(".entry .offer")), "asks for a photo that is there");
    // Thrown away while it is being worked on: then it must not turn up later.
    await p.click("text=Start again"); await p.locator(".shot input[type=file]").setInputFiles(photoFile); await p.waitForSelector("text=Working on it"); await p.keyboard.press("Escape"); if (await entry(p).count()) await p.keyboard.press("Escape"); await shutEntry(p); await p.click("text=Go on writing"); await p.click("text=Start again"); await p.fill("[name=kind]", "Leopard"); await p.waitForTimeout(1800); ok(!(await p.locator(".shot img").count()), "the photo is back"); await saveEntry(p); await holds(p, 1); ok(!(await stored(p))[0].photo, "saved with another photo");
    await p.locator(".main button").click(); await p.locator(".shot input[type=file]").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") }); await p.waitForSelector(".shot .wrong"); await p.keyboard.press("Escape"); if (await entry(p).count()) await p.keyboard.press("Escape"); await shutEntry(p); await p.reload(); await p.waitForSelector(".diary .sighting"); await p.waitForTimeout(300); ok(!(await p.textContent(".told")), "a photo that failed is offered as a sighting");
  });
  test("journal: two tabs changing one note keep both, and Undo does not replace newer words", async (p, c) => {
    await journal(p); await seed(p, 1); await p.reload(); await openRow(p); const q = await c.newPage(); await journal(q); await openRow(q);
    await q.fill(".entry textarea", "note from B"); await saveEntry(q); await p.fill(".entry textarea", "note from A"); await saveEntry(p); ok((await stored(p))[0].note === "note from B\n\nnote from A", `stored: ${(await stored(p))[0].note}`);
    await p.reload(); await openRow(p); await p.fill(".entry textarea", "the newest words"); await q.reload(); await openRow(q); await q.click("text=Delete this sighting"); await holds(q, 0); await saveEntry(p); await holds(p, 1); await q.click(".told :text-is('Undo')"); await said(q, /is back/); ok((await stored(p))[0].note === "the newest words", "the old note is back");
  });
};
