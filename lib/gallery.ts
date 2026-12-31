import data from "@/data/gallery.json";

/** Ayaan's best photos, grouped by the place they were taken. Edit data/gallery.json to add one. */
export interface Shot { file: string; caption: string; alt: string; width: number; height: number; place?: string }
export interface Place { slug?: string; name: string; text: string; photos: Shot[] }
export const GALLERY: Place[] = data.map((p) => ({ ...p, photos: p.photos.map((x) => ({ ...x, place: p.slug && p.name })) }));
export const placeId = (p: Place) => p.slug ?? "more";
export const shotCount = GALLERY.reduce((n, p) => n + p.photos.length, 0);
export const shot = (file: string): Shot => {
  const found = GALLERY.flatMap((p) => p.photos).find((x) => x.file === file);
  if (!found) throw new Error(`${file} is not in data/gallery.json`);
  return found;
};
/** A few of his photos for a park's page, without the one already at the top of it. */
export const shotsFor = (slug: string, top?: string): Shot[] => (GALLERY.find((p) => p.slug === slug)?.photos ?? []).filter((x) => x.file !== top).slice(0, 4);

/** Where each photo sits: the share of its row it takes on a wide screen (d) and on a phone (m),
    and how many gaps between photos that row has (dg, mg). */
export interface Spot { x: Shot; d: number; dg: number; m: number; mg: number }
const ratio = (x: Shot) => x.width / x.height;
const sum = (l: Shot[]) => l.reduce((n, x) => n + ratio(x), 0);

/** Photos in one row are equally tall when each takes a share of the width equal to its ratio. So the only
    choice is where to break the rows. Try every break and keep the set whose rows are closest to `ideal`. */
export function breakRows(list: Shot[], ideal: number): Shot[][] {
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= list.length; end++) {
    best[end] = { cost: Infinity, from: 0 };
    for (let from = 0; from < end; from++) {
      const s = sum(list.slice(from, end)), cost = best[from].cost + (s < ideal ? 2 : 1) * Math.log(s / ideal) ** 2;
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  const rows: Shot[][] = [];
  for (let end = list.length; end > 0; end = best[end].from) rows.unshift(list.slice(best[end].from, end));
  return rows;
}
export function layOut(list: Shot[]): Spot[] {
  const phone = new Map(breakRows(list, 2.3).flatMap((row) => row.map((x) => [x.file, { m: ratio(x) / sum(row), mg: row.length - 1 }] as const)));
  return breakRows(list, 4.6).flatMap((row) => row.map((x) => ({ x, d: ratio(x) / sum(row), dg: row.length - 1, ...phone.get(x.file)! })));
}
