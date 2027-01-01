// Checks every park record before it goes on the site. Run: npm run check-data
import fs from "node:fs";
const FOREST = ["tropical_wet_evergreen","semi_evergreen","moist_deciduous","dry_deciduous","thorn_scrub","grassland","terai_sal","mangrove","wetland","desert","montane_temperate","alpine","shola_grassland","subtropical_pine","coastal_marine","salt_marsh"];
const dir = "data/parks";
// One spelling each, because the state filter goes by the exact words.
const STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
// Sites that Corbett and Ranthambore name as fake, and real ones that were taken over or hacked. No guide may link to them.
const UNSAFE = JSON.parse(fs.readFileSync("data/unsafe-sites.json", "utf8"));
// The environment ministry's table of February 2025 (eiacp.moef.gov.in), names tidied. Every place on it has exactly one guide.
const OFFICIAL = JSON.parse(fs.readFileSync("data/official-places.json", "utf8"));
const covered = { national_park: new Map(), wildlife_sanctuary: new Map() };
let bad = 0;
const gaps = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const say = (m) => { console.log(`${f}: ${m}`); bad++; };
  let p;
  try { p = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")); } catch (e) { say("not valid JSON"); continue; }
  if (p.slug + ".json" !== f) say("slug does not match file name");
  for (const k of ["name", "state", "type", "summary"]) if (!p[k]) say(`missing ${k}`);
  if (p.state && !STATES.includes(p.state)) say(`unknown state "${p.state}"`);
  const c = p.center;
  const at = (v) => typeof v === "number" && Number.isFinite(v);
  if (!at(c?.lat) || !at(c?.lng) || c.lat < 6 || c.lat > 37 || c.lng < 68 || c.lng > 98) { say("centre is missing, not a number, or outside India"); continue; }
  for (const list of [p.mammals, p.birds?.resident, p.birds?.migratory, p.gates]) for (const x of list ?? []) if (typeof x?.name !== "string" || !x.name.trim()) say("an animal, bird or gate has no name");
  for (const m of p.mammals ?? []) if (m?.sighting_chance != null && !["high", "medium", "low", "rare"].includes(m.sighting_chance)) say(`unknown sighting chance "${m.sighting_chance}" for ${m.name}`);
  for (const m of [...(p.season?.open_months ?? []), ...(p.season?.best_months ?? [])]) if (!Number.isInteger(m) || m < 1 || m > 12) say(`"${m}" is not a month number`);
  for (const t of p.forest_types ?? []) if (!FOREST.includes(t)) say(`unknown forest type "${t}"`);
  for (const g of p.gates ?? []) if (g.lat != null && (Math.abs(g.lat - c.lat) > 1.5 || Math.abs(g.lng - c.lng) > 1.5)) say(`gate "${g.name}" is far from the park centre`);
  for (const s of p.safari?.slots ?? []) {
    if (s.months != null && typeof s.months !== "string") say(`months for the slot "${s.name}" must be words, like "Oct–May"`);
    if (s.in_months && !s.in_months.every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) say(`in_months for the slot "${s.name}" must be month numbers`);
    if (/night (safari|drive)/i.test(s.name ?? "") && (p.type === "tiger_reserve" || p.designations?.some((d) => /tiger reserve/i.test(d)))) say("lists a night safari, but these ended in tiger reserves in November 2025");
  }
  const part = p.season?.partly_open;
  if (part && (!part.months?.every((m) => Number.isInteger(m) && m >= 1 && m <= 12) || !part.what)) say("partly_open needs months and what");
  if (part?.months?.some((m) => p.season.open_months.includes(m))) say("a month is both open and partly open");
  if (part?.until && !(new Date(part.until) >= new Date(new Date().toISOString().slice(0, 10)))) say(`the partly_open exception ended on ${part.until}; check what replaced it`);
  const names = (p.safari?.slots ?? []).filter((s) => !s.in_months).map((s) => s.name);
  if (new Set(names).size < names.length) say("two slots share a name; add in_months so the planner can tell them apart");
  if (![undefined, true, false].includes(p.safari?.booking?.online)) say("booking.online must be true or false");
  const u = p.safari?.booking?.official_url;
  let site = null;
  try { if (u) site = new URL(u); } catch {}
  if (u && (!site || !/^https?:$/.test(site.protocol) || /\s/.test(u))) say("booking link is not a web address");
  else if (site && !/\.(gov|nic)\.in$/.test(site.hostname) && p.safari.booking.confirmed_official === undefined) say("booking site is not on a government address and confirmed_official is not set");
  if (/this session|firecrawl|search[- ]engine|web[- ]search|search results?|\bextracts?\b|before publishing/i.test(JSON.stringify({ ...p, research_notes: "" }))) say("text mentions how the research was done");
  for (const [, host] of JSON.stringify(p).matchAll(/https?:\/\/([^\/"\s:?#]+)/gi)) if (UNSAFE.some((x) => host.toLowerCase() === x || host.toLowerCase().endsWith("." + x))) say(`links to ${host}, which is on the unsafe list`);
  if (!p.safari?.last_verified && !p.safari?.collected_on) say("no collected_on date");
  const way = p.access;
  if (way && (!["permission", "no_visits", "unclear"].includes(way.status) || !way.note)) say("access needs a status (permission, no_visits or unclear) and a note");
  if (way?.status === "no_visits" && (p.season?.open_months?.length || p.safari?.slots?.length || u)) say("access is no_visits, but it lists open months, timings or a booking link");
  for (const x of p.covers ?? []) {
    if (!covered[x?.kind] || !x.name) { say("every place in covers needs a kind and a name"); continue; }
    if (x.beyond) continue;
    const had = covered[x.kind].get(x.name.toLowerCase());
    if (had) say(`"${x.name}" is also covered by ${had}`); else covered[x.kind].set(x.name.toLowerCase(), f);
  }
  const miss = [];
  if (!u) miss.push("booking link");
  if (!p.safari?.prices?.length) miss.push("prices");
  if (!p.safari?.slots?.some((s) => s.time)) miss.push("timings");
  if (!p.season?.open_months?.length) miss.push("open months");
  if (miss.length && !["no_visits", "unclear"].includes(way?.status)) gaps.push(`${p.name}: no ${miss.join(", ")}`);
}
// Photos: every one needs its files, a description and a credit, and must not say where it was taken.
const list = "data/photos.json", photos = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, "utf8")) : {};
for (const [slug, x] of Object.entries(photos)) {
  const say = (m) => { bad++; console.log(`photo for ${slug}: ${m}`); };
  if (!fs.existsSync(`${dir}/${slug}.json`)) say("there is no such park");
  if (!x.alt || !x.credit || !(x.width > 0) || !(x.height > 0)) say("needs alt, credit, width and height");
  if ((x.license || x.source) && !(x.license && x.source && x.title && (x.license_url || /public domain/i.test(x.license)))) say("someone else's photo needs license, license_url, source and title");
  checkFiles(x.file, say, x.width);
}
// The gallery holds only Ayaan's own photos, so it needs no credit for each.
const gallery = JSON.parse(fs.readFileSync("data/gallery.json", "utf8")), shots = gallery.flatMap((g) => g.photos);
for (const g of gallery) if (g.slug && !fs.existsSync(`${dir}/${g.slug}.json`)) { bad++; console.log(`gallery: there is no park called ${g.slug}`); }
for (const x of shots) {
  const say = (m) => { bad++; console.log(`gallery photo ${x.file}: ${m}`); };
  if (!x.alt || !x.caption || !(x.width > 0) || !(x.height > 0)) say("needs alt, caption, width and height");
  if (shots.filter((y) => y.file === x.file).length > 1) say("is listed twice");
  checkFiles(x.file, say, x.width);
}
function checkFiles(name, say, width) {
  for (const f of [`${name}.webp`, `${name}-s.webp`, ...(width > 960 ? [`${name}-m.webp`] : [])]) {
    if (!fs.existsSync(`public/photos/${f}`)) { say(`public/photos/${f} is missing`); continue; }
    // WebP keeps camera details, location included, in chunks named EXIF and XMP.
    const b = fs.readFileSync(`public/photos/${f}`);
    for (let i = 12; i + 8 <= b.length; i += 8 + b.readUInt32LE(i + 4) + (b.readUInt32LE(i + 4) & 1)) if (/^(EXIF|XMP )$/.test(b.toString("latin1", i, i + 4))) say(`${f} still holds camera details, which may include the location`);
  }
}
for (const [k, names] of Object.entries(OFFICIAL)) {
  const want = new Set(names.map((n) => n.toLowerCase()));
  for (const n of want) if (!covered[k].has(n)) { console.log(`No guide covers "${n}", which is on the official table`); bad++; }
  for (const [n, f] of covered[k]) if (!want.has(n)) { console.log(`${f}: "${n}" is not on the official table. Fix the name, or mark it "beyond"`); bad++; }
}
console.log(`\n${Object.keys(photos).length} park photos, ${shots.length} gallery photos and ${fs.readdirSync(dir).length} parks checked, ${bad} problems.`);
if (gaps.length) console.log(`\nStill to find:\n- ${gaps.join("\n- ")}`);
process.exit(bad ? 1 : 0);
