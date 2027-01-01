import { DATE_LINES, planStamp, rimBottom, rimTop, stampRings, type StampFor } from "@/lib/stamp";
import { TRACK_SVG, type Track } from "@/lib/tracks";
import { dayMonthYear, many } from "./bits";

// Draws the picture to share, 1080 by 1350, in the look the visitor is using (day or night).
// It only ever shows what it is given here. Notes, places typed by hand and gates are never passed in.

export interface PictureStamp { place: StampFor; date: string | null; kinds: number }
export interface Picture {
  title: string;
  under: string;
  stamps: PictureStamp[];
  kinds: { name: string; track: Track }[];
  photo?: Blob | null;
}
export const WIDE = 1080, HIGH = 1350;
const EDGE = 72;

type Pen = CanvasRenderingContext2D;
const colour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const font = (weight: number, size: number, narrow = true) => `${weight} ${narrow ? "condensed " : ""}${size}px ${getComputedStyle(document.body).fontFamily}`;

/** A small drawing as an image. It holds no letters, because an image cannot use the page's font. */
async function drawing(inside: string, box: number, size: number, ink: string): Promise<HTMLImageElement> {
  const img = new Image(size, size);
  img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}" color="${ink}" fill="${ink}">${inside}</svg>`)}`;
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

/** The names of the kinds, each after its print, filling whole lines. What does not fit becomes "and 12 more". */
async function names(g: Pen, kinds: Picture["kinds"], top: number, bottom: number) {
  const size = kinds.length > 24 ? 30 : kinds.length > 9 ? 36 : kinds.length > 4 ? 44 : 54, step = Math.round(size * 1.5), gap = size * 0.9, icon = Math.round(size * 0.86), right = WIDE - EDGE;
  const ink = colour("--ink"), soft = colour("--besttext"), prints = new Map<Track, HTMLImageElement>();
  for (const t of new Set(kinds.map((k) => k.track))) prints.set(t, await drawing(TRACK_SVG[t], 24, icon * 2, soft));
  g.font = font(600, size); g.textAlign = "left";
  let x = EDGE, y = top + size;
  const rest = (n: number) => `and ${n} more`, last = top + size + Math.floor((bottom - top - size) / step) * step;
  for (const [i, k] of kinds.entries()) {
    const wide = icon + size * 0.3 + g.measureText(k.name).width, left = kinds.length - i;
    // On the last line, always keep room to say how many are left.
    if (y === last && x + wide + (left > 1 ? gap + g.measureText(rest(left - 1)).width : 0) > right) { g.fillStyle = colour("--soft"); g.fillText(rest(left), x, y); return; }
    if (x > EDGE && x + wide > right) { x = EDGE; y += step; }
    g.drawImage(prints.get(k.track)!, x, y - icon * 0.84, icon, icon);
    g.fillStyle = ink; g.fillText(k.name, x + icon + size * 0.3, y);
    x += wide + gap;
  }
}

/** Where up to seven stamps go when the picture shows a whole life list: centre, and size. */
const SPREAD: Record<number, [number, number, number][]> = {
  1: [[540, 380, 600]], 2: [[315, 340, 460], [765, 420, 460]], 3: [[290, 270, 400], [745, 240, 360], [590, 560, 380]],
  4: [[285, 240, 370], [715, 215, 350], [350, 580, 350], [780, 560, 380]], 5: [[225, 215, 320], [555, 200, 300], [875, 245, 320], [375, 545, 350], [750, 570, 350]],
  6: [[215, 220, 310], [540, 205, 320], [865, 225, 310], [215, 555, 310], [540, 560, 320], [865, 560, 310]],
  7: [[395, 165, 278], [687, 160, 278], [248, 405, 278], [540, 405, 278], [832, 402, 278], [393, 645, 278], [689, 648, 278]],
};

export async function drawPicture(c: HTMLCanvasElement, p: Picture) {
  await document.fonts.ready;
  c.width = WIDE; c.height = HIGH;
  const g = c.getContext("2d")!, paper = colour("--card"), ink = colour("--ink");
  g.fillStyle = paper; g.fillRect(0, 0, WIDE, HIGH);
  const few = p.stamps.length === 1 && p.kinds.length < 5; // a short list leaves room for a bigger stamp
  let y = few ? 905 : 800, room = WIDE - 2 * EDGE;
  if (p.photo) {
    const url = URL.createObjectURL(p.photo), img = new Image();
    try {
      img.src = url; await img.decode();
      const high = 690, by = Math.max(WIDE / img.naturalWidth, high / img.naturalHeight), w = WIDE / by, h = high / by;
      g.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) * 0.4, w, h, 0, 0, WIDE, high);
    } finally { URL.revokeObjectURL(url); }
    y = 785;
    if (p.stamps[0]) { await stampOn(g, p.stamps[0], 838, 752, 380, paper); room = 560; }
  } else if (p.stamps.length) {
    const spots = few ? [[540, 445, 740]] : SPREAD[Math.min(7, p.stamps.length)];
    for (const [i, [a, b, size]] of spots.entries()) await stampOn(g, p.stamps[i], a, b, size);
  } else for (let i = 0; i < 6; i++) {
    const img = await drawing(TRACK_SVG[p.kinds[i % p.kinds.length]?.track ?? "paw"], 24, 260, colour("--besttext"));
    g.save(); g.translate(165 + i * 150, 380 + (i % 2 ? -62 : 62)); g.rotate(Math.PI / 2); g.drawImage(img, -65, -65, 130, 130); g.restore();
  }

  // One line if it fits at a good size. Otherwise two or three, and no single word left over at the end.
  let size = 84, wide = room;
  const title = () => { g.font = font(800, size); return lines(g, p.title, wide); }, fits = () => title().every((l) => g.measureText(l).width <= room);
  while (size > 68 && title().length > 1) size -= 2;
  if (title().length > 1) {
    size = 84;
    while (size > 48 && (title().length > (p.photo ? 3 : 2) || !fits())) size -= 4;
    for (const n = title().length; wide > 200; wide -= 20) { wide -= 20; const ok = title().length === n && fits(); wide += 20; if (!ok) break; }
  }
  g.fillStyle = ink; g.textAlign = "left";
  for (const l of title()) { y += size * (l === title()[0] ? 0.72 : 1); g.fillText(l, EDGE, y); }
  g.font = font(500, 34, false); g.fillStyle = colour("--soft");
  for (const l of p.under ? lines(g, p.under, room) : []) { y += 50; g.fillText(l, EDGE, y); }
  if (p.photo && p.stamps[0]) y = Math.max(y, 925); // clear of the stamp
  y += 34; g.fillStyle = ink; g.fillRect(EDGE, y, WIDE - 2 * EDGE, 5);
  await names(g, p.kinds, y + 30, HIGH - 118);

  g.fillStyle = colour("--bar"); g.fillRect(0, HIGH - 76, WIDE, 76);
  g.drawImage(await drawing(TRACK_SVG.paw, 24, 72, colour("--barink")), EDGE, HIGH - 57, 36, 36);
  g.fillStyle = colour("--barink"); g.textAlign = "left"; g.font = font(800, 36); g.fillText("Wild India", EDGE + 50, HIGH - 26);
  g.textAlign = "right"; g.font = font(500, 30, false); g.fillText("ayaan-wildlife.vercel.app", WIDE - EDGE, HIGH - 27);
}
