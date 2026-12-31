// Prepares one photo for the site. Run: node scripts/add-photo.mjs <picture> <name>
// Writes public/photos/<name>.webp, a middle size <name>-m.webp when the photo is wide enough, and <name>-s.webp, with every embedded detail (location, camera,
// owner) left out, and prints the size to put in data/photos.json.
import fs from "node:fs";
import sharp from "sharp";
const [src, name] = process.argv.slice(2);
if (!src || !/^[a-z0-9-]+$/.test(name ?? "")) { console.error("Use: node scripts/add-photo.mjs <picture> <name-in-small-letters>"); process.exit(1); }
fs.mkdirSync("public/photos", { recursive: true });
// rotate() turns the picture the way the camera was held. sharp drops embedded details unless asked to keep them.
const make = (width, quality, file) => sharp(src).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toFile(file);
const big = await make(1600, 72, `public/photos/${name}.webp`);
if (big.width > 960) await make(960, 70, `public/photos/${name}-m.webp`);
await make(480, 68, `public/photos/${name}-s.webp`);
console.log(JSON.stringify({ file: name, width: big.width, height: big.height }));
