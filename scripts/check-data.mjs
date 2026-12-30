// Checks every park record before it goes on the site. Run: npm run check-data
import fs from "node:fs";
const FOREST = ["tropical_wet_evergreen","semi_evergreen","moist_deciduous","dry_deciduous","thorn_scrub","grassland","terai_sal","mangrove","wetland","desert","montane_temperate","alpine","shola_grassland","subtropical_pine","coastal_marine","salt_marsh"];
const dir = "data/parks";
let bad = 0;
const gaps = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const say = (m) => { console.log(`${f}: ${m}`); bad++; };
  let p;
  try { p = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")); } catch (e) { say("not valid JSON"); continue; }
  if (p.slug + ".json" !== f) say("slug does not match file name");
  for (const k of ["name", "state", "type", "summary"]) if (!p[k]) say(`missing ${k}`);
  const c = p.center;
  if (!c || c.lat < 6 || c.lat > 37 || c.lng < 68 || c.lng > 98) say("centre is missing or outside India");
  for (const t of p.forest_types ?? []) if (!FOREST.includes(t)) say(`unknown forest type "${t}"`);
  for (const g of p.gates ?? []) if (g.lat != null && (Math.abs(g.lat - c.lat) > 1.5 || Math.abs(g.lng - c.lng) > 1.5)) say(`gate "${g.name}" is far from the park centre`);
  const u = p.safari?.booking?.official_url;
  if (u && !/^https?:\/\//.test(u)) say("booking link is not a web address");
  const miss = [];
  if (!u) miss.push("booking link");
  if (!p.safari?.prices?.length) miss.push("prices");
  if (!p.safari?.slots?.some((s) => s.time)) miss.push("timings");
  if (!p.season?.open_months?.length) miss.push("open months");
  if (miss.length) gaps.push(`${p.name}: no ${miss.join(", ")}`);
}
console.log(`\n${fs.readdirSync(dir).length} parks checked, ${bad} problems.`);
if (gaps.length) console.log(`\nStill to find:\n- ${gaps.join("\n- ")}`);
process.exit(bad ? 1 : 0);
