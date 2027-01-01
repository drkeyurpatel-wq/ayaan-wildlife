// Drives: lib/drive.ts and the roads in lib/roads.ts. Real distances come from the guides, state road charts and local drivers.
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

/** From, to, real km, real hours where a source gives them. None of these is one single road in roads.ts. */
const HILLS = [
  ["Shimla", "pin-valley", 448, 14], ["Shimla", "kibber", 440, 14], ["Shimla", "rakchham-chitkul", 240, 8.5], ["Chandigarh", "great-himalayan", 230, 6.5], ["Leh", "changthang", 225, 7.5], ["Srinagar", "kishtwar", 224], ["Jammu", "Srinagar", 262, 7], ["Srinagar", "Leh", 425],
  ["Dehradun", "gangotri", 250, 9], ["Dehradun", "govind", 200, 8], ["Dehradun", "kedarnath", 245, 7.5], ["Haldwani", "askot", 250, 10],
  ["Siliguri", "Gangtok", 118, 4.5], ["Gangtok", "khangchendzonga", 125, 5.5], ["Siliguri", "khangchendzonga", 148, 6], ["Gangtok", "shingba", 121, 5], ["Siliguri", "singalila", 90, 3.5],
  ["Guwahati", "eaglenest", 335, 9], ["Imphal", "Dimapur", 212, 8], ["Silchar", "Shillong", 212, 6.5], ["Silchar", "Aizawl", 175, 6.75], ["Aizawl", "phawngpui", 264, 11], ["Aizawl", "dampa", 130, 5], ["Agartala", "Shillong", 466, 11],
  ["eravikulam", "parambikulam", 150, 5], ["Kochi", "parambikulam", 200, 5], ["Kochi", "eravikulam", 135, 4.25], ["Kochi", "periyar", 165, 5], ["Coimbatore", "mudumalai", 150, 4], ["eravikulam", "periyar", 110, 3.5],
];
const PLAINS = [
  ["Jamnagar", "Bhuj", 262, 5], ["velavadar", "vansda", 450], ["Ahmedabad", "gir", 350, 7], ["Ahmedabad", "Bhuj", 345, 6.75], ["Junagadh", "Surat", 522, 9], ["Delhi", "Jaipur", 280, 5.25], ["Chennai", "Bengaluru", 347, 6], ["Nagpur", "Jabalpur", 275],
  ["Bengaluru", "bandipur", 218, 5.25], ["Delhi", "Chandigarh", 245], ["Kolkata", "Siliguri", 570], ["Mumbai", "tadoba", 862], ["Delhi", "ranthambore", 380, 7.5], ["Ahmedabad", "Udaipur", 262], ["Dibrugarh", "namdapha", 156],
];
/** Drives where the straight line goes over a cliff, a wide river or a forest with no road. Real distances from road guides on the web, 1 January 2027. */
const ROUND = [
  // The west face of the Western Ghats
  ["Mumbai", "bhimashankar", 222, 4.5], ["Nashik", "bhimashankar", 193], ["Mumbai", "kalsubai", 165, 4.2], ["Kolhapur", "malvan-marine", 153, 4], ["mollem", "kali-dandeli", 83], ["Madikeri", "Mangaluru", 138, 3.3], ["Mangaluru", "Chikmagalur", 150, 3.5], ["Mysuru", "kudremukh", 257], ["periyar", "Thiruvananthapuram", 199, 5.1],
  // The hills south of Kollegal
  ["Bengaluru", "mm-hills", 208, 5], ["Mysuru", "mm-hills", 143, 4],
  // The Chambal, and the one road into Kuno
  ["ranthambore", "kuno", 150, 3.5], ["Jaipur", "kuno", 325], ["Kota", "kuno", 214], ["Gwalior", "kuno", 165],
  // Rivers of the east: Mahanadi, Gandak, Ghaghara and the mouths of the Ganga
  ["Kolkata", "sundarbans", 100, 3.5], ["Kolkata", "bhitarkanika", 375, 8.5], ["Patna", "valmiki", 310], ["dudhwa", "katarniaghat", 88, 2.2],
  // The Teesta, the Jia Bharali and the Karbi hills
  ["Siliguri", "gorumara", 69, 2], ["Siliguri", "jaldapara", 140], ["nameri", "pakke", 60, 2], ["Dimapur", "kaziranga", 180, 4.5], ["Diphu", "kaziranga", 195], ["Tezpur", "Itanagar", 158, 4],
];

module.exports = ({ test, ok, RECORDS }) => {
  const places = new Map(RECORDS.map((r) => { const g = r.gates?.find((x) => x.lat && x.lng) ?? r.center; return [r.slug, { slug: r.slug, lat: g.lat, lng: g.lng }]; }));
  for (const [name, lat, lng] of [["Junagadh", 21.52, 70.46], ["Chikmagalur", 13.32, 75.77], ["Madikeri", 12.42, 75.74], ["Diphu", 25.84, 93.43], ["Tezpur", 26.63, 92.79]]) places.set(name, { lat, lng });
  const at = (name) => { const p = places.get(name) ?? lib("geo").CITIES.find((c) => c.name === name); if (!p) throw new Error(`no place called ${name}`); return p; };
  const go = (a, b) => lib("drive").drive(at(a), at(b));
  const PORT_BLAIR = "Sri Vijaya Puram (Port Blair)";

  test("drives: the distance and the time are close to the real road", async () => {
    for (const [a, b, km, hours] of [...HILLS, ...PLAINS]) {
      const d = go(a, b), hilly = HILLS.some((x) => x[0] === a && x[1] === b);
      ok(d, `${a} to ${b} has a road`);
      ok(d.km > km * 0.8 && d.km < km * 1.3, `${a} to ${b} is about ${d.km} km, really ${km}`);
      // Too long is a small mistake. Too short in the hills puts a family on a mountain road in the dark.
      if (hours) ok(d.hours > hours * (hilly ? 0.85 : 0.75) && d.hours < hours * 1.5, `${a} to ${b} is about ${d.hours} hours, really ${hours}`);
    }
  });

  test("drives: a way round a cliff, a river or a forest is never shown much too short", async () => {
    for (const [a, b, km, hours] of ROUND) {
      const d = go(a, b); ok(d.km > km * 0.85 && d.km < km * 1.3, `${a} to ${b} is about ${d.km} km, really ${km}`);
      if (hours) ok(d.hours >= hours * 0.75 && d.hours < hours * 1.5, `${a} to ${b} is about ${d.hours} hours, really ${hours}`);
    }
    ok(go("bhimashankar", "karnala").km >= 170, `Bhimashankar to Karnala is about ${go("bhimashankar", "karnala").km} km`);
  });

  test("drives: no road goes over the sea, a gulf or another country", async () => {
    for (const [a, b, least] of [["Kolkata", "Agartala", 1400], ["sundarbans", "trishna", 1400], ["kutch-bustard", "gulf-of-kutch-marine", 330], ["Bhavnagar", "Surat", 330], ["great-himalayan", "pin-valley", 300], ["valley-of-flowers", "gangotri", 330]]) ok(go(a, b).km >= least, `${a} to ${b} goes round, ${go(a, b).km} km`);
    for (const [a, b] of [["Chennai", PORT_BLAIR], ["Kochi", "pitti"], [PORT_BLAIR, "saddle-peak"], ["campbell-bay", "saddle-peak"], [PORT_BLAIR, "islets-baratang"]]) ok(go(a, b) === null, `${a} to ${b} has no road for a day's drive`);
    ok(go(PORT_BLAIR, "mahatma-gandhi-marine").km < 40, "from Port Blair to Wandoor you can drive"); ok(go(PORT_BLAIR, "mount-manipur").km === 55, "and round the harbour to Mount Harriet");
  });

  test("drives: a long day in the hills is marked, a long day on the plains is not", async () => {
    for (const [a, b] of HILLS.filter((x) => x[1] !== "parambikulam" || x[0] !== "Kochi")) ok(go(a, b).hills, `${a} to ${b} is in the hills`);
    for (const [a, b] of [["Delhi", "Jaipur"], ["Delhi", "ranthambore"], ["Ahmedabad", "gir"], ["Nagpur", "Jabalpur"], ["Lucknow", "Varanasi"], ["Guwahati", "manas"]]) ok(!go(a, b).hills, `${a} to ${b} is not`);
  });

  test("drives: every park on the mainland can be reached, and the way back is as long as the way there", async () => {
    const { drive } = lib("drive"), { isIsland, distanceKm } = lib("geo"), all = [...places.values()].filter((p) => !isIsland(p));
    for (const p of all) {
      const there = drive(at("Delhi"), p), back = drive(p, at("Delhi"));
      ok(there && there.km >= distanceKm(p, at("Delhi")) * 0.99, `${p.slug} from Delhi`);
      ok(JSON.stringify(there) === JSON.stringify(back), `${p.slug} there and back`);
    }
    for (const a of all) for (const b of all.slice(0, 60)) ok(JSON.stringify(drive(a, b)) === JSON.stringify(drive(b, a)), `${a.slug} to ${b.slug} and back`);
    // The trip page tries every park between two stops, so this has to be fast. New copies, so that nothing is worked out yet.
    const fresh = all.map((p) => ({ ...p })), [one, two] = fresh, began = Date.now();
    for (const p of fresh) { drive(one, p); drive(p, two); }
    ok(Date.now() - began < 1500, `${fresh.length * 2} drives in ${Date.now() - began} ms`);
  });

  test("drives: the table of roads makes sense", async () => {
    const { TOWNS, ROADS, WALLS, ONE_WAY_IN } = lib("roads"), { distanceKm } = lib("geo"), spot = (n) => ({ lat: TOWNS[n][0], lng: TOWNS[n][1] });
    for (const [a, b, km, hours] of ROADS) {
      ok(TOWNS[a] && TOWNS[b], `${a} and ${b} are both in the list of towns`);
      ok(km >= distanceKm(spot(a), spot(b)) * 0.9, `${a} to ${b}: ${km} km is not shorter than a straight line`);
      ok(km / hours > 14 && km / hours < 46, `${a} to ${b}: ${Math.round(km / hours)} km an hour`);
    }
    for (const name of WALLS.flat().filter((p) => typeof p === "string")) ok(TOWNS[name], `${name} is a gap in a wall, so it has to be in the list of towns`);
    for (const name of ONE_WAY_IN) ok(ROADS.some((r) => r[0] === name || r[1] === name), `there is a road to ${name}`);
  });

  test("drives: a place outside India is not taken for India", async () => {
    const { inIndia } = lib("drive"), { CITIES } = lib("geo");
    for (const p of [...places.entries()]) ok(inIndia(p[1]), `${p[0]} is in India`);
    for (const c of CITIES) ok(inIndia(c), `${c.name} is in India`);
    for (const [n, lat, lng] of [["Colombo", 6.93, 79.86], ["Jaffna", 9.67, 80.02], ["Dhaka", 23.81, 90.41], ["Kathmandu", 27.71, 85.32], ["Lahore", 31.55, 74.34], ["Karachi", 24.86, 67], ["Thimphu", 27.47, 89.64], ["Yangon", 16.84, 96.17], ["London", 51.5, -0.12]]) ok(!inIndia({ lat, lng }), `${n} is not`);
  });
};
