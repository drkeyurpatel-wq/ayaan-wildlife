// The tick lists: one kind for each real animal, and only wild ones.
module.exports = ({ test, ok, U, RECORDS, COUNT }) => {
  const list = async (p) => { const r = await p.request.get(`${U}/checklist.json`); ok(r.ok(), `checklist.json answered ${r.status()}`); return { ...(await r.json()), bytes: (await r.body()).length }; };
  const has = (c, slug, id) => !!c.parks[slug]?.k.some((i) => c.kinds[i].id === id);
  const twice = (l) => l.filter((x, i) => l.indexOf(x) !== i);

  test("tick lists: no animal is listed twice, under any name", async (p) => {
    const { kinds } = await list(p);
    for (const key of ["id", "name", "sci"]) ok(!twice(kinds.map((k) => k[key]).filter(Boolean)).length, `the same ${key} twice: ${twice(kinds.map((k) => k[key]).filter(Boolean))}`);
    const names = kinds.map((k) => k.name.toLowerCase());
    for (const pair of [["leopard", "indian leopard"], ["tibetan wolf", "himalayan wolf"], ["himalayan griffon", "himalayan vulture"]]) ok(pair.filter((n) => names.includes(n)).length === 1, `${pair} should be one kind`);
    ok(["indian-wolf", "himalayan-wolf", "red-fox", "desert-fox"].every((id) => kinds.some((k) => k.id === id)), "wolves and foxes that look different were merged");
    ok(!kinds.some((k) => /\bgray\b/i.test(k.name)), "grey is spelt with an a");
  });
  test("tick lists: every park in them exists, and its numbers point at real kinds", async (p) => {
    const { kinds, parks, bytes } = await list(p), slugs = Object.keys(parks);
    ok(slugs.length > COUNT * 0.9 && slugs.length <= COUNT, `${slugs.length} parks`); ok(bytes < 400000, `${bytes} bytes is a lot for a weak signal`);
    for (const [slug, x] of Object.entries(parks)) {
      ok(x.n && x.s && x.k.length, `${slug} is empty`); ok(!twice(x.k).length, `${slug} lists a kind twice`);
      ok(x.k.every((i) => kinds[i]), `${slug} points at a missing kind`);
      for (const i of [...Object.keys(x.c ?? {}), ...Object.keys(x.m ?? {})]) ok(x.k.includes(+i), `${slug} has a chance or months for an animal it does not list`);
      ok(Object.values(x.m ?? {}).every((m) => m > 0 && m < 4096), `${slug} has odd months`);
    }
  });
  test("tick lists: fenced-in animals do not count", async (p) => {
    const c = await list(p);
    ok(has(c, "gir", "asiatic-lion") && has(c, "tadoba", "bengal-tiger"), "wild lions or tigers are missing");
    for (const [slug, id] of [["bannerghatta", "asiatic-lion"], ["van-vihar", "bengal-tiger"], ["gandhi-sagar", "cheetah"], ["nawabganj", "chital"], ["bethuadahari", "gharial"], ["dadra-and-nagar-haveli", "blackbuck"]]) ok(!has(c, slug, id), `${id} at ${slug} is behind a fence`);
  });
  test("tick lists: famous animals come first, and visiting birds have their months", async (p) => {
    const c = await list(p), at = (id) => c.kinds.findIndex((k) => k.id === id);
    ok(c.kinds[0].id === "bengal-tiger" && c.kinds.find((k) => k.group === "bird").id === "indian-peafowl", "the order is wrong");
    ok(c.kinds[c.parks.gir.k[0]].id === "asiatic-lion", "Gir should start with its lions"); ok(c.parks.gir.c[at("asiatic-lion")] === "high", "the chance of a lion is missing");
    const crane = c.parks.gir.m[at("demoiselle-crane")]; ok(crane & 1 && !(crane & (1 << 5)), "cranes are in Gir in January, not June");
  });
  test("tick lists: each picture is there", async (p) => {
    const { kinds } = await list(p), photos = kinds.filter((k) => k.photo); ok(photos.length > 20, "few pictures");
    for (const k of photos) ok((await p.request.get(`${U}/photos/${k.photo}-s.webp`)).ok(), `no picture for ${k.name}`);
  });
  test("tick lists: an animal named in a record can be ticked in that park", async (p) => {
    const c = await list(p);
    for (const r of RECORDS.filter((x) => x.slug !== "dadra-and-nagar-haveli")) for (const m of r.mammals) {
      if (/^(Sambar|Nilgai|Sloth Bear|Golden Jackal)$/.test(m.name)) ok(has(c, r.slug, m.name.toLowerCase().replace(" ", "-")), `${m.name} is missing at ${r.slug}`);
    }
  });
  const kind = (c, id) => c.kinds.find((k) => k.id === id), chance = (c, slug, id) => c.parks[slug]?.c?.[c.kinds.findIndex((k) => k.id === id)];
  test("tick lists: each park has the right kind of langur", async (p) => {
    const c = await list(p);
    for (const [slug, id] of [["gir", "northern-plains-grey-langur"], ["corbett", "tarai-grey-langur"], ["dudhwa", "tarai-grey-langur"], ["bandipur", "black-footed-grey-langur"], ["bandipur", "tufted-grey-langur"], ["wayanad", "nilgiri-langur"], ["hirpora", "kashmir-grey-langur"], ["murlen", "phayres-leaf-monkey"]]) ok(has(c, slug, id), `${id} is missing at ${slug}`);
    ok(!c.parks.keoladeo.k.some((i) => /langur/i.test(c.kinds[i].name)), "langurs died out in Keoladeo");
  });
  test("tick lists: everyday animals and the well known parks' common birds are there", async (p) => {
    const c = await list(p), birds = (slug) => c.parks[slug].k.filter((i) => c.kinds[i].group === "bird").length;
    for (const id of ["rock-pigeon", "common-house-gecko", "common-mormon", "honey-bee", "dragonfly", "house-bat", "monocled-cobra", "common-snipe"]) ok(kind(c, id), `${id} is missing`);
    for (const id of ["indian-peafowl", "white-throated-kingfisher", "asian-openbill", "northern-pintail", "eurasian-coot", "spotted-owlet", "sarus-crane"]) ok(has(c, "keoladeo", id), `${id} is missing at keoladeo`);
    for (const slug of ["keoladeo", "chilika", "point-calimere", "nalsarovar", "thol", "gir", "kanha", "ranthambore", "kaziranga", "periyar", "silent-valley", "hemis"]) ok(birds(slug) >= 40 && birds(slug) <= 80, `${slug} has ${birds(slug)} birds`);
  });
  test("tick lists: animals that are nearly never seen do not say Known for it", async (p) => {
    const c = await list(p);
    for (const [slug, id] of [["nannaj-bustard", "great-indian-bustard"], ["kutch-bustard", "great-indian-bustard"], ["sri-lankamalleswara", "jerdons-courser"], ["ghatigaon", "cheetah"], ["lippa-asrang", "snow-leopard"], ["kane", "clouded-leopard"], ["barnadi", "hispid-hare"], ["great-himalayan", "western-tragopan"], ["point-calimere", "spoon-billed-sandpiper"]]) ok(chance(c, slug, id) === "rare", `${id} at ${slug} is ${chance(c, slug, id)}`);
    ok(chance(c, "satpura", "sloth-bear") === "medium" && chance(c, "satpura", "barasingha") === "low" && has(c, "manas", "barasingha"), "check Satpura and Manas");
  });
  test("tick lists: Hindi names and the right track", async (p) => {
    const c = await list(p), hindi = c.kinds.filter((k) => k.hindi);
    ok(hindi.length > 110 && !twice(hindi.map((k) => k.hindi)).length, `${hindi.length} Hindi names`);
    ok(kind(c, "bengal-tiger").hindi === "Bagh" && kind(c, "indian-peafowl").hindi === "Mor", "Bagh or Mor is missing");
    for (const [id, track] of [["king-cobra", "snake"], ["bengal-monitor", "reptile"], ["blue-mormon", "butterfly"], ["fiddler-crab", "crab"]]) ok(kind(c, id).track === track, `${id} has the track ${kind(c, id).track}`);
  });
  /** Written in Hindi or Gujarati letters, then in English letters as people type them, and what both should find. */
  const SPOKEN = `मोर|mor|Indian Peafowl, बाघ|bagh|Bengal Tiger, शेर|sher|Asiatic Lion, सिंह|singh|Asiatic Lion, हाथी|hathi|Asian Elephant, हिम तेंदुआ|him tendua|Snow Leopard, चीता|cheeta|Cheetah, चीतल|cheetal|Chital (Spotted Deer), सांभर|sambhar|Sambar, नीलगाय|neelgai|Nilgai,
    बारहसिंगा|barasinga|Barasingha (Swamp Deer), काला हिरण|kala hiran|Blackbuck, चिंकारा|chinkara|Chinkara (Indian Gazelle), चौसिंगा|chausingha|Four-horned Antelope (Chousingha), गैंडा|gainda|One-horned Rhinoceros, भालू|bhaloo|Sloth Bear, रीछ|reechh|Sloth Bear, भेड़िया|bheriya|Indian Wolf, सियार|siyaar|Golden Jackal, गीदड़|geedar|Golden Jackal,
    लोमड़ी|lomri|Indian Fox, लकड़बग्घा|lakarbagga|Striped Hyena, नेवला|newla|Indian Grey Mongoose, खरगोश|khargosh|Indian Hare, साही|saahi|Indian Crested Porcupine, जंगली सूअर|jangli suar|Wild Boar, जंगली बिल्ली|jangli billi|Jungle Cat, चमगादड़|chamgadad|Indian Flying Fox, बंदर|bandar|Rhesus Macaque, चूहा|chooha|House Mouse,
    कौआ|kaua|House Crow, गौरैया|goraiya|House Sparrow, कबूतर|kabootar|Rock Pigeon, तोता|tota|Rose-ringed Parakeet, नीलकंठ|nilkanth|Indian Roller, उल्लू|ullu|Barn Owl, चील|cheel|Black Kite, कोयल|koyal|Asian Koel, सारस|saras|Sarus Crane, हुदहुद|hudhud|Common Hoopoe,
    टिटहरी|titahri|Red-wattled Lapwing, खरमोर|kharmor|Lesser Florican, नागराज|naagraj|King Cobra, अजगर|ajgar|Indian Rock Python, मगर|magar|Mugger Crocodile, घड़ियाल|ghariyal|Gharial, कछुआ|kachua|Indian Star Tortoise, मेंढक|mendhak|Indian Bullfrog, गिरगिट|girgit|Oriental Garden Lizard, केकड़ा|kekra|Mud Crab,
    मधुमक्खी|madhumakhi|Honey Bee, વાઘ|vagh|Bengal Tiger, સિંહ|sinh|Asiatic Lion, દીપડો|deepdo|Leopard, મોર|mor|Indian Peafowl, ઘુડખર|ghudkhar|Indian Wild Ass`.split(",").map((x) => x.trim().split("|"));
  test("tick lists: a name finds its animal in Hindi letters and in English ones", async (p) => {
    await p.goto(`${U}/checklist?park=all`); await p.waitForSelector(".ticklist li"); const wrong = [];
    for (const [hindi, english, want] of SPOKEN) for (const typed of [hindi, english]) {
      await p.fill("[name=find]", typed);
      const top = () => p.locator(".ticklist .tick-name b").first().textContent({ timeout: 300 }).catch(() => "nothing"); let got = ""; for (let i = 0; i < 12 && got !== want; i++) { await p.waitForTimeout(25); got = await top(); }
      if (got !== want) wrong.push(`${typed} finds ${got}, not ${want}`);
    }
    ok(!wrong.length, wrong.join("; "));
  });
  test("tick lists: a word for a whole family finds that family", async (p) => {
    await p.goto(`${U}/checklist?park=all`); await p.waitForSelector(".ticklist li");
    // The word, some animals it must find, and one it must not.
    for (const [word, yes, no] of [["hiran", "Chital (Spotted Deer)|Sambar|Blackbuck|Chinkara (Indian Gazelle)", "Nilgai"], ["ullu", "Spotted Owlet|Brown Fish Owl|Indian Eagle-Owl", "Sri Lanka Frogmouth"], ["saanp", "Indian Cobra (Spectacled Cobra)|Russell's Viper|Common Krait", "Common Skink"], ["bandar", "Bonnet Macaque|Nilgiri Langur", "Hoolock Gibbon"],
      ["chidiya", "Indian Roller|House Sparrow", "House Mouse"], ["machhli", "Golden Mahseer|Whale Shark", "Octopus"], ["titli", "Blue Mormon|Painted Lady (butterfly)", "Dragonfly"], ["lomdi", "Red Fox", "Indian Flying Fox"], ["kachhua", "Olive Ridley Turtle", "Oriental Turtle Dove"], ["chuha", "House Rat (Black Rat)", "Indian Rat Snake"], ["साँप", "King Cobra", "Gharial"], ["मछली", "Golden Mahseer", "Dugong"], ["चिड़िया", "Indian Roller", "Gharial"]]) {
      await p.fill("[name=find]", word); await p.waitForTimeout(word.startsWith("ch") || word === "चिड़िया" ? 900 : 300); const names = await p.locator(".ticklist .tick-name b").allTextContents();
      for (const n of yes.split("|")) ok(names.includes(n), `"${word}" does not find ${n}`); ok(!names.includes(no), `"${word}" finds ${no}`);
    }
  });
};
