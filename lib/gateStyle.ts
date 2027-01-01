import type { LabelRule, LabelSymbolizer, PaintRule } from "protomaps-leaflet";

type Kit = typeof import("protomaps-leaflet");
/** How the close-up map of a park's gates is drawn: forest, water, the park's own edge, roads, railways and place names,
    in the colours of the chosen look. Borders between countries and states are left out on purpose. The map data shows some of
    them as disputed, and nobody needs them to find a gate. */
const LOOK = {
  day: { ground: "#f4ead2", wood: "#cfd5a4", grass: "#e6e2b8", marsh: "#cbd9c0", park: "#7d8f3c", town: "#e8d8b8", water: "#a9c9cd", river: "#7fb0b8", casing: "#c9ae78", road: "#fffdf6", main: "#f2cf7a", rail: "#8a7455", ink: "#3b2a1a", green: "#4c5a1c", sea: "#245a66", halo: "#fbf6e9" },
  night: { ground: "#14252d", wood: "#1f3d35", grass: "#1b3232", marsh: "#1a3b40", park: "#7fae8e", town: "#22383f", water: "#1d4b5d", river: "#3b7686", casing: "#0f1f27", road: "#45626b", main: "#8a7440", rail: "#6b858c", ink: "#dfe8e2", green: "#a5d3b3", sea: "#8cc4d0", halo: "#0f1f27" },
};
type Props = Record<string, string | number | boolean | undefined>;
/** The first name a place has in Latin letters. A place without one gets no name. The map data has only Chinese names for some
    villages in Arunachal Pradesh, even where it says "English", and Burmese, Tamil or Kannada ones elsewhere: most visitors
    could not read those, and a Chinese name does not belong on a place in India. */
const latin = (s: unknown) => typeof s === "string" && /\p{Script=Latin}/u.test(s) && !/(?!\p{Script=Latin})\p{L}/u.test(s);
const nameKey = (p: Props) => ["name:latin", "name:en", "name"].find((k) => latin(p[k]));
/** Mistakes in the map data: Girnar, a forested mountain beside Junagadh, is down as a pond as well. */
const NOT_WATER = new Set([9078468]);
const first = (s: unknown) => String(s ?? "").toLowerCase().split(/[\s-]/)[0];

/** `own` is called with the spot where the map writes this park's own name, in pixels of the whole world at that zoom. */
export function gateStyle(k: Kit, night: boolean, family: string, park: string, own: (at: { x: number; y: number }, zoom: number) => void): { paintRules: PaintRule[]; labelRules: LabelRule[]; backgroundColor: string } {
  const c = night ? LOOK.night : LOOK.day;
  const is = (key: string, ...v: string[]) => (_z: number, f: { props: unknown }) => v.includes(String((f.props as Props)[key]));
  // Wider as the map comes closer.
  const grow = (at8: number, at14: number) => (z: number) => at8 + (at14 - at8) * Math.min(1, Math.max(0, (z - 8) / 6));
  const fill = (dataLayer: string, color: string, filter?: PaintRule["filter"]): PaintRule => ({ dataLayer, symbolizer: new k.PolygonSymbolizer({ fill: color }), filter });
  const line = (dataLayer: string, color: string, width: number | ((z: number) => number), filter: PaintRule["filter"], more: { dash?: number[]; dashColor?: string; dashWidth?: number; minzoom?: number } = {}): PaintRule =>
    ({ dataLayer, minzoom: more.minzoom, filter, symbolizer: new k.LineSymbolizer({ color, width, dash: more.dash, dashColor: more.dashColor ?? color, dashWidth: more.dashWidth ?? 1, lineCap: more.dash ? "butt" : "round", lineJoin: "round" }) });
  const road = (classes: string[], a: number, b: number, color: string, minzoom?: number) => {
    const f = is("class", ...classes);
    return { under: line("transportation", c.casing, (z) => grow(a, b)(z) + 1.6, f, { minzoom }), over: line("transportation", color, grow(a, b), f, { minzoom }) };
  };
  const roads = [road(["minor", "service", "track", "unclassified"], .5, 2.6, c.road, 12), road(["tertiary"], .8, 3.6, c.road, 10), road(["secondary"], 1.1, 4.4, c.road), road(["primary"], 1.5, 5, c.main), road(["motorway", "trunk"], 1.9, 5.6, c.main)];
  const edge = (_z: number, f: { props: unknown; geomType: number }) => f.geomType === 3 && ["national_park", "wildlife_refuge"].includes(String((f.props as Props).class));
  const words = (size: number, weight: number, color: string) => ({ labelProps: (_z: number, f?: { props: unknown }) => { const k = f && nameKey(f.props as Props); return k ? [k] : []; }, font: `${weight} ${size}px ${family}`, fill: color, stroke: c.halo, width: 2, lineHeight: 1.25, maxLineChars: 18 });
  const place = (classes: string[], size: number, weight: number, minzoom?: number): LabelRule => ({ dataLayer: "place", minzoom, filter: is("class", ...classes), sort: (a, b) => Number((a as Props).rank ?? 99) - Number((b as Props).rank ?? 99), symbolizer: new k.CenteredTextSymbolizer(words(size, weight, c.ink)) });
  /** Passes a park's label on as it is, and says so when it is this park's and is really drawn. */
  const tell = (inner: LabelSymbolizer): LabelSymbolizer => ({
    place(layout, geom, f) {
      const all = inner.place(layout, geom, f), p = f.props as Props;
      if (!all || first(p[nameKey(p) ?? ""]) !== first(park)) return all;
      return all.map((l) => ({ ...l, draw: (ctx, extra) => { own(geom[0][0], layout.zoom); l.draw(ctx, extra); } }));
    },
  });
  return {
    backgroundColor: c.ground,
    paintRules: [
      fill("landcover", c.grass, is("class", "grass")), fill("landcover", c.marsh, is("class", "wetland")), fill("landcover", c.wood, is("class", "wood")),
      fill("landuse", c.town, is("class", "residential")),
      { dataLayer: "park", filter: edge, symbolizer: new k.PolygonSymbolizer({ fill: c.park, opacity: night ? .16 : .14 }) },
      line("waterway", c.river, grow(.8, 2.4), undefined), fill("water", c.water, (_z, f) => !NOT_WATER.has(Number((f.props as Props).id))),
      { dataLayer: "park", filter: edge, symbolizer: new k.PolygonSymbolizer({ fill: "rgba(0,0,0,0)", stroke: c.park, width: 1.6 }) },
      ...roads.map((r) => r.under), ...roads.map((r) => r.over),
      line("transportation", c.rail, 1.4, is("class", "rail"), { dash: [5, 3] }),
    ],
    labelRules: [
      place(["city"], 15, 700), place(["town"], 13.5, 650),
      { dataLayer: "park", filter: (_z, f) => f.geomType === 1 && ["national_park", "wildlife_refuge"].includes(String((f.props as Props).class)), symbolizer: tell(new k.CenteredTextSymbolizer(words(13, 650, c.green))) },
      { dataLayer: "water_name", filter: (_z, f) => f.geomType === 1, symbolizer: new k.CenteredTextSymbolizer(words(12.5, 550, c.sea)) },
      place(["village"], 12.5, 550, 11), place(["hamlet", "suburb", "neighbourhood"], 12, 500, 13),
    ],
  };
}
