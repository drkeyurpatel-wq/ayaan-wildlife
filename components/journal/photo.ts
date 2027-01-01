import { dayOf, today } from "@/lib/journal";

// Photos for the journal. Each one is drawn again at a smaller size. The new file holds only the picture,
// so the place stored inside the original (its GPS position) is gone. That matters for rare animals.

const BIG = 1600, SMALL = 320;

export async function shrink(file: Blob): Promise<{ photo: Blob; thumb: Blob }> {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode(); // the browser also turns the picture the right way up
    return { photo: await redraw(img, BIG, 0.86), thumb: await redraw(img, SMALL, 0.8) };
  } finally { URL.revokeObjectURL(url); }
}

/** True when this is a picture that can be shown. Browsers from before 2021 cannot be asked this way; there we believe it. */
export async function opens(photo: Blob): Promise<boolean> {
  if (!globalThis.createImageBitmap) return true;
  try { (await createImageBitmap(photo)).close(); return true; } catch { return false; }
}

async function redraw(img: HTMLImageElement, most: number, quality: number): Promise<Blob> {
  const by = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * by)); c.height = Math.max(1, Math.round(img.naturalHeight * by));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // JPEG has no see-through parts
  g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((yes, no) => c.toBlob((b) => (b ? yes(b) : no(new Error("no picture"))), "image/jpeg", quality));
}

/** The day a photo was taken, read from the notes a camera leaves in a JPEG (EXIF). Null when there are none. */
export async function takenOn(file: Blob): Promise<string | null> {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null; // not a JPEG
    for (let at = 2; v.getUint8(at) === 0xff; at += 2 + v.getUint16(at + 2)) {
      if (v.getUint16(at) === 0xffda) return null; // the picture itself starts here
      if (v.getUint16(at) === 0xffe1 && v.getUint32(at + 4) === 0x45786966) return exifDay(v, at + 10); // "Exif"
    }
  } catch {} // cut short or damaged: no date then
  return null;
}

function exifDay(v: DataView, start: number): string | null {
  const little = v.getUint16(start) === 0x4949, u16 = (p: number) => v.getUint16(start + p, little), u32 = (p: number) => v.getUint32(start + p, little);
  /** Where the value of one entry stands, in a list of entries. */
  const entry = (list: number, tag: number) => { for (let i = 0, n = u16(list); i < n; i++) if (u16(list + 2 + i * 12) === tag) return list + 2 + i * 12 + 8; return 0; };
  const main = u32(4), more = entry(main, 0x8769), taken = (more && entry(u32(more), 0x9003)) || entry(main, 0x0132); // "date taken", else "date changed"
  if (!taken) return null;
  const at = start + u32(taken), text = String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + at, 10)), m = text.match(/^(\d{4}):(\d\d):(\d\d)$/);
  if (!m) return null;
  const day = `${m[1]}-${m[2]}-${m[3]}`, real = new Date(+m[1], +m[2] - 1, +m[3]);
  // A camera with a flat battery says 1970 or 2000-00-00, and a wrongly set one can be in the future.
  return dayOf(real) === day && +m[1] > 1990 && day <= today() ? day : null;
}
