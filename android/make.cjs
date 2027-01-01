// Creates the Android project in android/project from the settings below and the site's own icons.
// The app opens www.wildindia.app full screen, so changes to the site reach it without a new version in the store.
// Run: npm install --no-save @bubblewrap/core@1.28.1   then   node android/make.cjs
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const { TwaManifest, TwaGenerator, ConsoleLog } = require("@bubblewrap/core");
const PUBLIC = path.join(__dirname, "../public"), OUT = path.join(__dirname, "project"), SITE = "https://www.wildindia.app";

// Every file that goes to the store needs a higher number than the last one.
const VERSION = { appVersionCode: 1, appVersion: "1.0.0" };

(async () => {
  // The tool wants to download the icons. Hand it the ones in this repository.
  const files = http.createServer((q, r) => {
    const f = path.join(PUBLIC, new URL(q.url, "http://x").pathname);
    if (!f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader("content-type", f.endsWith(".png") ? "image/png" : "application/json"); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => files.listen(0, "127.0.0.1", r));
  const here = `http://127.0.0.1:${files.address().port}`;
  const shortcut = (name, shortName, url) => ({ name, shortName, url, chosenIconUrl: `${here}/icon-192.png` });
  const app = new TwaManifest({
    packageId: "app.wildindia", // Never change this after the first upload: the store would see a different app.
    host: "www.wildindia.app", startUrl: "/", fullScopeUrl: `${SITE}/`, webManifestUrl: `${here}/manifest.webmanifest`,
    name: "Wild India: Parks & Journal", launcherName: "Wild India", ...VERSION,
    display: "standalone", orientation: "default", minSdkVersion: 24, fallbackType: "customtabs",
    themeColor: "#2b1d12", themeColorDark: "#0a1720", navigationColor: "#2b1d12", navigationColorDark: "#0a1720",
    navigationDividerColor: "#2b1d12", navigationDividerColorDark: "#0a1720", backgroundColor: "#fbf6e9", splashScreenFadeOutDuration: 300,
    iconUrl: `${here}/icon-512.png`, maskableIconUrl: `${here}/icon-mask.png`,
    shortcuts: [shortcut("Tick what you see", "Tick list", "/checklist"), shortcut("My journal", "Journal", "/journal"), shortcut("Plan a trip", "Trip", "/trip"), shortcut("Find an animal", "Animals", "/animals")],
    // No messages, no location and no other permissions: the browser asks for the location itself when "Near me" is tapped.
    enableNotifications: false, enableSiteSettingsShortcut: true, features: {}, alphaDependencies: { enabled: false },
    signingKey: { path: "./android.keystore", alias: "wildindia" }, generatorApp: "bubblewrap-cli", fingerprints: [], additionalTrustedOrigins: [], retainedBundles: [],
  });
  const wrong = app.validate(); if (wrong) throw new Error(wrong);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
  await new TwaGenerator().createTwaProject(OUT, app, new ConsoleLog("android"));
  for (const f of fs.readdirSync(OUT, { recursive: true })) {
    if (!/\.(gradle|xml|java)$/.test(f)) continue;
    const at = path.join(OUT, f), was = fs.readFileSync(at, "utf8");
    // jcenter() closed in 2021 and only passes requests on.
    const now = was.split(here).join(SITE).split("jcenter()").join("mavenCentral()");
    if (now !== was) fs.writeFileSync(at, now);
  }
  // The start screen follows a phone that is set to dark. The tool knows only one colour, so the two are written here.
  const gradle = path.join(OUT, "app/build.gradle"), line = 'resValue "color", "backgroundColor", twaManifest.backgroundColor';
  const text = fs.readFileSync(gradle, "utf8"); if (!text.includes(line)) throw new Error("The tool has changed: set the start screen's colour another way.");
  fs.writeFileSync(gradle, text.replace(line, "// backgroundColor is in res/values and res/values-night"));
  for (const [dir, colour] of [["values", "#FBF6E9"], ["values-night", "#0F1F27"]]) {
    const at = path.join(OUT, "app/src/main/res", dir); fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, "start.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="backgroundColor">${colour}</color></resources>\n`);
  }
  console.log(`Made ${path.relative(process.cwd(), OUT)}, version ${VERSION.appVersion} (${VERSION.appVersionCode})`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
