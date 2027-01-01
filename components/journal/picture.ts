import { LOGO_BOX, logo } from "@/lib/logo";
import { DATE_LINES, planStamp, rimBottom, rimTop, stampRings, type StampFor } from "@/lib/stamp";
import { TRACK_SVG, type Track } from "@/lib/tracks";
import { dayMonthYear, many } from "./bits";

// Draws the picture to share, in the look the visitor is using (day or night), in one of two shapes.
// It only ever shows what it is given here. Notes, places typed by hand and gates are never passed in.

export interface PictureStamp { place: StampFor; date: string | null; kinds: number }
export interface Picture {
  title: string;
  under: string;
  stamps: PictureStamp[];
  /** The names to write. With none, a line of prints fills their place. */
  kinds: { name: string; track: Track }[];
  trail: Track;
  photo?: Blob | null;
}
/** "post" suits a chat or a feed. "tall" fills a phone, for a Status or a Story. Those apps lay their own buttons over the top and
    the bottom, so a tall picture keeps words and stamps away from both: `clear` at the top, and a deep `foot`. */
export type Shape = "post" | "tall";
export const WIDE = 1080, HIGH: Record<Shape, number> = { post: 1350, tall: 1920 };
const LOOKS = { post: { clear: 0, foot: 76, photo: 620, stamps: 640, title: 84, under: 34, names: 1 }, tall: { clear: 200, foot: 250, photo: 860, stamps: 940, title: 104, under: 38, names: 1.16 } };
const EDGE = 72;

type Pen = CanvasRenderingContext2D;
const colour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const font = (weight: number, size: number, narrow = true) => `${weight} ${narrow ? "condensed " : ""}${size}px ${getComputedStyle(document.body).fontFamily}`;

/** A small drawing as an image. It holds no letters, because an image cannot use the page's font. */
async function drawing(inside: string, box: number, size: number, ink: string, wide = box): Promise<HTMLImageElement> {
  const long = Math.round((size * wide) / box), img = new Image(long, size);
  img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${long}" height="${size}" viewBox="0 0 ${wide} ${box}" color="${ink}" fill="${ink}">${inside}</svg>`)}`;
  await img.decode();
  return img;
}

/** Letters one by one around a circle, over the top or along the bottom. */
function around(g: Pen, text: string, r: number, below: boolean) {
  const all = g.measureText(text).width;
  [...text].forEach((c, i) => {
    const mid = g.measureText(text.slice(0, i)).width + g.measureText(c).width / 2 - all / 2, a = below ? Math.PI - mid / r : mid / r;
    g.save(); g.translate(100 + r * Math.sin(a), 100 - r * Math.cos(a)); g.rotate(below ? a - Math.PI : a); g.fillText(c, 0, 0); g.restore();
  });
}

async function stampOn(g: Pen, s: PictureStamp, x: number, y: number, size: number, patch?: string) {
  const plan = planStamp(s.place), ink = colour(plan.ink), c = document.createElement("canvas"), h = c.getContext("2d")!;
  c.width = c.height = size;
  h.drawImage(await drawing(stampRings(plan) + (s.date ? DATE_LINES : ""), 200, size, ink), 0, 0, size, size);
  h.scale(size / 200, size / 200);
  const t = s.date ? 52 : 64;
  h.drawImage(await drawing(TRACK_SVG[s.place.track], 24, Math.round((t * size) / 200), ink), 100 - t / 2, s.date ? 47 : 58, t, t);
  h.fillStyle = ink; h.textAlign = "center";
  h.font = font(750, plan.size); around(h, plan.top, rimTop(plan.size), false);
  h.font = font(750, plan.small); around(h, plan.bottom, rimBottom(plan.small), true);
  h.font = font(750, 20); if (s.date) h.fillText(dayMonthYear(s.date), 100, 127);
  h.font = font(750, 15); h.fillText(many(s.kinds, "kind"), 100, s.date ? 152 : 146);
  h.globalCompositeOperation = "destination-out";
  for (const [a, b, r] of plan.worn) { h.beginPath(); h.arc(a, b, r, 0, 7); h.fill(); }
  g.save(); g.translate(x, y); g.rotate((plan.tilt * Math.PI) / 180);
  if (patch) { g.fillStyle = patch; g.beginPath(); g.arc(0, 0, size / 2 + size * 0.035, 0, 7); g.fill(); }
  g.drawImage(c, -size / 2, -size / 2); g.restore();
}

/** Breaks a line of words so that each part fits. */
function lines(g: Pen, text: string, wide: number): string[] {
  const out: string[] = [];
  for (const w of text.split(" ")) { const last = out[out.length - 1]; if (last !== undefined && g.measureText(`${last} ${w}`).width <= wide) out[out.length - 1] = `${last} ${w}`; else out.push(w); }
  return out;
}

interface Name { text: string; track?: Track; x: number; y: number }
/** Sets the names of the kinds in whole lines, as large as the room allows. What does not fit at the smallest size becomes "and 12 more". */
function setNames(g: Pen, kinds: Picture["kinds"], room: number, by: number) {
  const right = WIDE - EDGE;
  for (let size = Math.round(by * (kinds.length > 24 ? 34 : kinds.length > 9 ? 42 : 54)); ; size -= 2) {
    const step = Math.round(size * 1.5), gap = size * 0.9, icon = Math.round(size * 0.86), before = icon + size * 0.3, out: Name[] = [];
    g.font = font(600, size);
    const last = size + Math.max(0, Math.floor((room - size * 1.25) / step)) * step, rest = (n: number) => `and ${n} more`;
    let x = EDGE, y = size, all = true;
    for (const [i, k] of kinds.entries()) {
      const wide = before + g.measureText(k.name).width, left = kinds.length - i;
      if (x > EDGE && x + wide > right) { if (y === last) all = false; else { x = EDGE; y += step; } }
      // On the last line, always keep room to say how many are left.
      if (!all || (size <= 30 && y === last && x + wide + (left > 1 ? gap + g.measureText(rest(left - 1)).width : 0) > right)) { all = false; out.push({ text: rest(left), x, y }); break; }
      out.push({ text: k.name, track: k.track, x, y }); x += wide + gap;
    }
    if (all || size <= 30) return { out, size, icon, before, high: y + size * 0.25 };
  }
}

/** Snakes, butterflies and the like leave no footprints, so their drawings stand upright in a line. */
const WALKS: Track[] = ["paw", "bear", "hoof", "elephant", "rhino", "bird", "reptile"];
/** A line of prints across the picture, left and right foot in turn. */
async function trail(g: Pen, track: Track, mid: number, size: number, ink: string) {
  const img = await drawing(TRACK_SVG[track], 24, size * 2, ink), n = Math.floor((WIDE - 2 * EDGE) / (size * 1.5)), step = (WIDE - 2 * EDGE - size) / (n - 1), walks = WALKS.includes(track);
  for (let i = 0; i < n; i++) { g.save(); g.translate(EDGE + size / 2 + i * step, mid + (walks ? (i % 2 ? -0.42 : 0.42) * size : 0)); if (walks) g.rotate(Math.PI / 2); g.drawImage(img, -size / 2, -size / 2, size, size); g.restore(); }
}

/** Where up to seven stamps go when the picture shows a whole life list: centre, and size, in a space 1080 wide and 800 high. */
const SPREAD: Record<number, [number, number, number][]> = {
  2: [[315, 340, 460], [765, 440, 460]], 3: [[290, 270, 400], [745, 240, 360], [590, 580, 380]],
  4: [[285, 240, 370], [715, 215, 350], [350, 590, 350], [780, 570, 380]], 5: [[225, 215, 320], [555, 200, 300], [875, 245, 320], [375, 565, 350], [750, 590, 350]],
  6: [[215, 220, 310], [540, 205, 320], [865, 225, 310], [215, 565, 310], [540, 580, 320], [865, 570, 310]],
  7: [[395, 165, 278], [687, 160, 278], [248, 405, 278], [540, 405, 278], [832, 402, 278], [393, 645, 278], [689, 648, 278]],
};

/** From the top: the photo or the stamps, the title, a rule, the names, and our name at the foot. The words are measured first,
    and whatever room they leave goes to the photo or the stamps. */
export async function drawPicture(c: HTMLCanvasElement, p: Picture, shape: Shape) {
  await document.fonts.ready;
  const look = LOOKS[shape], high = HIGH[shape];
  c.width = WIDE; c.height = high;
  const g = c.getContext("2d")!, paper = colour("--card"), ink = colour("--ink"), ink2 = colour("--besttext"), stamped = !!p.photo && p.stamps.length > 0;
  g.fillStyle = paper; g.fillRect(0, 0, WIDE, high);

  // The title: one line if it fits at a good size. Otherwise two or three, and no single word left over at the end.
  const room = stamped ? 560 : WIDE - 2 * EDGE, most = look.title;
  let size = most, wide = room;
  const title = () => { g.font = font(800, size); return lines(g, p.title, wide); }, fits = () => title().every((l) => g.measureText(l).width <= room);
  while (size > most * 0.8 && title().length > 1) size -= 2;
  if (title().length > 1) {
    size = most;
    while (size > 48 && (title().length > (stamped ? 3 : 2) || !fits())) size -= 4;
    for (const n = title().length; wide > 200; wide -= 20) { wide -= 20; const ok = title().length === n && fits(); wide += 20; if (!ok) break; }
  }
  const said = title(); g.font = font(500, look.under, false);
  const under = p.under ? lines(g, p.under, room) : [];
  const below = look.under * 1.2 + size * 0.12; // from one line to the line under it
  let tall = 50 + size * (said.length - 0.28) + under.length * below; // the title and the line under it
  if (stamped) tall = Math.max(tall, 245); // the stamp hangs down beside them

  const end = high - look.foot - 46, plain = !p.kinds.length && !p.stamps.length && !p.photo, between = plain ? 0 : 68; // around the rule
  const names = p.kinds.length ? setNames(g, p.kinds, end - tall - between - (p.photo ? look.photo : look.stamps), look.names) : null;
  const top = end - (names?.high ?? (plain ? 0 : 116)) - between - tall; // what is left for the photo or the stamps

  if (p.photo) {
    const url = URL.createObjectURL(p.photo), img = new Image();
    try {
      img.src = url; await img.decode();
      const by = Math.max(WIDE / img.naturalWidth, top / img.naturalHeight), w = WIDE / by, h = top / by;
      g.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) * 0.4, w, h, 0, 0, WIDE, top);
    } finally { URL.revokeObjectURL(url); }
    if (stamped) await stampOn(g, p.stamps[0], 838, top + 48, 380, paper);
  } else if (p.stamps.length === 1) await stampOn(g, p.stamps[0], WIDE / 2, look.clear + (top - look.clear) / 2 + 14, Math.min(880, (top - look.clear) * 0.9));
  else if (p.stamps.length) {
    const space = top - look.clear, by = Math.min(1.06, space / 800);
    for (const [i, [x, y, d]] of SPREAD[Math.min(7, p.stamps.length)].entries()) await stampOn(g, p.stamps[i], WIDE / 2 + (x - WIDE / 2) * Math.min(1, by), look.clear + (y / 800) * space + 8, d * by);
  } else await trail(g, p.trail, look.clear + (top - look.clear) / 2, 150, ink2);

  let y = top + 50;
  g.fillStyle = ink; g.textAlign = "left"; g.font = font(800, size);
  for (const [i, l] of said.entries()) { y += size * (i ? 1 : 0.72); g.fillText(l, EDGE, y); }
  g.font = font(500, look.under, false); g.fillStyle = colour("--soft");
  for (const l of under) { y += below; g.fillText(l, EDGE, y); }
  y = top + tall + 36; g.fillStyle = ink; if (!plain) g.fillRect(EDGE, y, WIDE - 2 * EDGE, 5);

  y = top + tall + between;
  if (names) {
    const prints = new Map<Track, HTMLImageElement>(), { icon } = names;
    for (const t of new Set(p.kinds.map((k) => k.track))) prints.set(t, await drawing(TRACK_SVG[t], 24, icon * 2, ink2));
    g.font = font(600, names.size);
    for (const n of names.out) {
      if (n.track) g.drawImage(prints.get(n.track)!, n.x, y + n.y - icon * 0.84, icon, icon);
      g.fillStyle = n.track ? ink : colour("--soft"); g.fillText(n.text, n.x + (n.track ? names.before : 0), y + n.y);
    }
  } else if (!plain) await trail(g, p.trail, y + 66, 62, ink2);

  const foot = high - look.foot, light = colour("--barink"), big = shape === "tall" ? 1.25 : 1, mid = foot + 38 * big * big;
  g.fillStyle = colour("--bar"); g.fillRect(0, foot, WIDE, look.foot);
  const logoHigh = 58 * big;
  g.drawImage(await drawing(logo("#f0a63c"), LOGO_BOX.high, 176, light, LOGO_BOX.wide), EDGE - 4, mid - logoHigh * 0.56, (logoHigh * LOGO_BOX.wide) / LOGO_BOX.high, logoHigh);
  g.fillStyle = light; g.textAlign = "right"; g.font = font(500, 30 * big, false); g.fillText("wildindia.app", WIDE - EDGE, mid + 11 * big);
  if (shape === "tall") { g.globalAlpha = 0.16; await trail(g, "paw", foot + 168, 54, light); g.globalAlpha = 1; }
}
