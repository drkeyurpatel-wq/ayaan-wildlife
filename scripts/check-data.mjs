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
// States that official travel advice says to stay out of. Take a state out of this list when the advice changes, then look at the alert of each of its parks.
const STOPPED_STATES = ["Manipur"];
const covered = { national_park: new Map(), wildlife_sanctuary: new Map() };
let bad = 0;
const stale = [];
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
  const way = p.access, letsIn = !["no_visits", "unclear"].includes(way?.status);
  checkClosedDates(p, letsIn, say);
  // "Do not go for now" is for a ban, a closure, violence or a disaster, so there must be an alert that says which.
  if (p.alert_stop !== undefined && p.alert_stop !== true) say("alert_stop is either true or left out");
  if (p.alert_stop && !p.alert) say("alert_stop needs an alert that says why");
  if (p.alert_check_by !== undefined) {
    if (!p.alert || !/^\d{4}-\d\d-\d\d$/.test(p.alert_check_by)) say("alert_check_by is a day such as 2027-01-08, and needs an alert");
    else if (p.alert_check_by <= new Date().toISOString().slice(0, 10)) stale.push(`${p.slug} (${p.alert_check_by})`);
  }
  // An alert that names this year or last year is news, and news gets old.
  const thisYear = new Date().getFullYear();
  if (!p.alert_check_by && (p.alert?.match(/\b20\d\d\b/g) ?? []).some((y) => y >= thisYear - 1)) say("the alert is about something recent, so it needs alert_check_by, the day to look again");
  if (/^Do not (plan a trip|go|trek|travel|set out)\b.*\bfor now\b/.test((p.alert ?? "").split(". ")[0]) && !p.alert_stop) say("the alert says not to go for now, so it needs alert_stop");
  if (STOPPED_STATES.includes(p.state) && !p.alert_stop) say(`official advice is to stay away from all of ${p.state} for now, so this park needs an alert and alert_stop too`);
  if (p.high_m !== undefined && !(Number.isInteger(p.high_m) && p.high_m >= 2900 && p.high_m <= 6000)) say("high_m is a whole number of metres from 2900 to 6000. Leave it out for lower places");
  if (p.last_part !== undefined && !(typeof p.last_part === "string" && /^[A-Z].*\.$/.test(p.last_part) && p.last_part.length <= 200)) say("last_part is one to three short sentences, 200 letters at most");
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
/** season.closed_dates: the exact days a park is shut every year. A park whose note names days must have it, or the
    site would call the whole of June open when the gates shut on the 15th. An empty list means that someone has read
    the note and its days are not a yearly closure of the whole visit. */
function checkClosedDates(p, letsIn, say) {
  const s = p.season ?? {}, list = s.closed_dates, open = s.open_months ?? [];
  const MONTH = "(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*";
  const DAY = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b|\\b${MONTH} \\d{1,2}\\b(?!\\d)|\\b(?:mid|early|late|end of|middle of)[- ]${MONTH}\\b`, "i");
  const notes = [s.closed_period, ...(p.safari?.slots ?? []).map((x) => x.months)].filter(Boolean).join(" ~ ");
  if (!list) { if (letsIn && open.length && DAY.test(notes)) say(`the season note names days ("${notes.match(DAY)[0]}"), so season.closed_dates is needed, or [] if they are not a yearly closure`); return; }
  const LAST = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], real = (d) => { const [, m, n] = /^(\d\d)-(\d\d)$/.exec(d) ?? []; return +m >= 1 && +m <= 12 && +n >= 1 && +n <= LAST[m - 1]; };
  if (!Array.isArray(list) || !list.every((x) => x?.length === 2 && x.every(real))) return say('closed_dates is a list of pairs such as ["06-16", "10-15"], first and last day shut');
  // Counted day by day. A closure may run over New Year, from 12-25 to 01-05.
  const shut = (m, n) => { const d = `${String(m).padStart(2, "0")}-${String(n).padStart(2, "0")}`; return list.some(([a, b]) => (a <= b ? d >= a && d <= b : d >= a || d <= b)); };
  const days = (m) => Array.from({ length: LAST[m - 1] }, (_, i) => shut(m, i + 1));
  for (const m of open) if (days(m).every(Boolean)) say(`month ${m} is in open_months, but closed_dates shuts every day of it`);
  for (const m of s.best_months ?? []) if (days(m).filter(Boolean).length > 15) say(`month ${m} is in best_months, but closed_dates shuts most of it`);
  if (list.length && open.length) for (let m = 1; m <= 12; m++) if (!open.includes(m) && !days(m).some(Boolean) && !s.no_official_closure) say(`month ${m} is not in open_months, but closed_dates has no day of it`);
}
function checkFiles(name, say, width) {
  for (const f of [`${name}.webp`, `${name}-s.webp`, ...(width > 960 ? [`${name}-m.webp`] : [])]) {
    if (!fs.existsSync(`public/photos/${f}`)) { say(`public/photos/${f} is missing`); continue; }
    // WebP keeps camera details, location included, in chunks named EXIF and XMP.
    const b = fs.readFileSync(`public/photos/${f}`);
    for (let i = 12; i + 8 <= b.length; i += 8 + b.readUInt32LE(i + 4) + (b.readUInt32LE(i + 4) & 1)) if (/^(EXIF|XMP )$/.test(b.toString("latin1", i, i + 4))) say(`${f} still holds camera details, which may include the location`);
  }
}
// The names in Hindi and Gujarati letters must belong to something that exists.
{
  const s = JSON.parse(fs.readFileSync("data/spoken.json", "utf8")), kinds = JSON.parse(fs.readFileSync("data/wildlife.json", "utf8")).kinds;
  const records = fs.readdirSync("data/parks").filter((f) => f.endsWith(".json")), states = new Set(records.map((f) => JSON.parse(fs.readFileSync(`data/parks/${f}`, "utf8")).state));
  const real = { states: (k) => states.has(k), parks: (k) => records.includes(`${k}.json`), kinds: (k) => Object.hasOwn(kinds, k) };
  for (const [part, known] of Object.entries(real)) for (const [k, names] of Object.entries(s[part])) {
    if (!known(k)) { bad++; console.log(`data/spoken.json: there is no "${k}" in ${part}`); }
    for (const n of names) if (!/^([\u0900-\u097f\u200c\u200d\s-]+|[\u0a80-\u0aff\u200c\u200d\s-]+)$/.test(n)) { bad++; console.log(`data/spoken.json: "${n}" (${k}) is not all Hindi or all Gujarati letters`); }
  }
  for (const st of states) if (!s.states[st]) { bad++; console.log(`data/spoken.json: add the Hindi and Gujarati names of "${st}"`); }
}

// The tick lists: every animal a record names must belong to a kind in data/wildlife.json, or be ruled out there.
{
  const file = "data/wildlife.json", raw = fs.readFileSync(file, "utf8"), w = JSON.parse(raw), say = (m) => { bad++; console.log(`${file}: ${m}`); };
  const owner = new Map(), sciOwner = new Map(), has = (id) => Object.hasOwn(w.kinds, id), seen = new Set();
  // JSON.parse quietly keeps only the last of two equal keys, so count them in the text.
  const keys = [...raw.slice(raw.indexOf('"kinds": {'), raw.indexOf('"texts": {')).matchAll(/^    "([^"]+)": \{/gm)].map((m) => m[1]);
  for (const id of keys.filter((id, i) => keys.indexOf(id) !== i)) say(`two kinds share the id "${id}"`);
  for (const id of w.ids) if (!has(id)) say(`the kind "${id}" is gone, but journals on people's phones may point at it. Put it back; its name may change, its id may not`);
  for (const id of Object.keys(w.kinds)) if (!w.ids.includes(id)) say(`add "${id}" to ids, so that it can never be lost`);
  for (const [id, k] of Object.entries(w.kinds)) {
    if (!/^[a-z0-9-]+$/.test(id) || !k.name || !["mammal", "bird", "reptile", "other"].includes(k.group)) say(`"${id}" needs a plain id, a name and a group`);
    if (!["paw", "bear", "hoof", "elephant", "rhino", "bird", "reptile", "snake", "fish", "crab", "butterfly", "flower"].includes(k.track)) say(`"${id}" has an unknown track`);
    if (k.hindi !== undefined && (!/^[A-Z][a-z]+( [A-Z][a-z]+)*$/.test(k.hindi) || k.name.toLowerCase().includes(k.hindi.toLowerCase()))) say(`"${id}": write its Hindi name in plain English letters, and only when it differs from the name`);
    if (k.photo && !shots.some((x) => x.file === k.photo) && !Object.values(photos).some((x) => x.file === k.photo)) say(`"${id}": there is no photo called ${k.photo}`);
    for (const n of [k.name, ...(k.names ?? [])]) { if (owner.has(n) || Object.hasOwn(w.texts, n)) say(`"${n}" is listed twice`); owner.set(n, id); }
    for (const n of [k.sci, ...(k.sci_too ?? [])].filter(Boolean)) { if (sciOwner.has(n)) say(`"${id}" and "${sciOwner.get(n)}" share the scientific name ${n}`); sciOwner.set(n, id); }
  }
  const spoken = Object.values(w.kinds).map((k) => k.hindi).filter(Boolean);
  for (const h of spoken.filter((x, i) => spoken.indexOf(x) !== i)) say(`two kinds have the Hindi name ${h}`);
  for (const [t, ids] of Object.entries(w.texts)) {
    for (const id of ids) if (!has(id)) say(`"${t}" points at "${id}", which is not a kind`); else seen.add(id);
    if (ids.length && /enclosure|fenced|captive/i.test(t)) say(`"${t}" is not a wild animal, so it should point at nothing: []`);
  }
  for (const id of Object.values(w.first).flat()) if (!has(id)) say(`first: "${id}" is not a kind`);
  for (const [slug, ids] of Object.entries(w.captive_at)) if (!fs.existsSync(`${dir}/${slug}.json`) || !ids.every(has)) say(`captive_at: check "${slug}" and its animals`);
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const p = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8"));
    for (const a of [...(p.mammals ?? []), ...(p.birds?.resident ?? []), ...(p.birds?.migratory ?? [])]) {
      if (a.sighting_chance && !["high", "medium", "low", "rare"].includes(a.sighting_chance)) say(`${f} gives "${a.name}" the chance "${a.sighting_chance}"`);
      if (Object.hasOwn(w.texts, a.name)) continue;
      const id = owner.get(a.name);
      if (!id) { say(`${f} names "${a.name}" (${a.scientific ?? "no scientific name"}). Add it to the names of its kind, or as a new kind, or to texts`); continue; }
      seen.add(id);
      if (a.scientific && sciOwner.get(a.scientific) !== id) say(`${f} gives "${a.name}" the scientific name ${a.scientific}, which is not one of those for "${id}"`);
    }
    for (const t of p.reptiles_and_others ?? []) if (owner.has(t)) seen.add(owner.get(t)); else if (!Object.hasOwn(w.texts, t)) say(`${f} says "${t}". Add it to texts, with the kinds it means, or [] if it is too vague`);
  }
  const idle = w.ids.filter((id) => has(id) && !seen.has(id));
  if (idle.length) console.log(`${idle.length} kinds are in no park's list, only under "All of India" (that is allowed). To see them: SHOW_IDLE=1 npm run check-data`);
  if (process.env.SHOW_IDLE) console.log(idle.join(", "));
  console.log(`${Object.keys(w.kinds).length} kinds of animal on the tick lists.`);
}
// Journals remember a park by its slug, so a slug that has been published must never vanish or change.
const kept = JSON.parse(fs.readFileSync("data/kept-parks.json", "utf8"));
for (const slug of kept) if (!fs.existsSync(`${dir}/${slug}.json`)) { console.log(`The park "${slug}" has gone. Journals still point to it, so bring it back`); bad++; }
for (const f of fs.readdirSync(dir)) if (!kept.includes(f.replace(/\.json$/, ""))) { console.log(`Add "${f.replace(/\.json$/, "")}" to data/kept-parks.json`); bad++; }
for (const [k, names] of Object.entries(OFFICIAL)) {
  const want = new Set(names.map((n) => n.toLowerCase()));
  for (const n of want) if (!covered[k].has(n)) { console.log(`No guide covers "${n}", which is on the official table`); bad++; }
  for (const [n, f] of covered[k]) if (!want.has(n)) { console.log(`${f}: "${n}" is not on the official table. Fix the name, or mark it "beyond"`); bad++; }
}
console.log(`\n${Object.keys(photos).length} park photos, ${shots.length} gallery photos and ${fs.readdirSync(dir).length} parks checked, ${bad} problems.`);
if (stale.length) console.log(`\nWarnings to check again now: ${stale.join(", ")}`);
if (gaps.length) console.log(`\nStill to find:\n- ${gaps.join("\n- ")}`);
process.exit(bad ? 1 : 0);
