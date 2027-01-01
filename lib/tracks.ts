/** Animal tracks used as map markers: each park gets the print of what it is best known for. */
export type Track = "paw" | "bear" | "hoof" | "elephant" | "rhino" | "bird" | "reptile" | "fish" | "flower" | "snake" | "butterfly" | "crab";

const toe = (cx: number, cy: number, rx: number, ry: number, r: number) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${r} ${cx} ${cy})"/>`;
const line = (d: string, w: number) => `<path d="${d}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;

export const TRACK_SVG: Record<Track, string> = {
  paw: toe(12, 16, 5.6, 4.6, 0) + toe(4.6, 10.4, 2.1, 2.9, -24) + toe(9, 6, 2.2, 3.1, -8) + toe(15, 6, 2.2, 3.1, 8) + toe(19.4, 10.4, 2.1, 2.9, 24),
  bear: '<path d="M4.500 13.500c0-3 3.500-4 7.500-4s7.500 1 7.500 4-2.500 7.500-7.500 7.500-7.500-4.500-7.500-7.500z"/>' + [4, 7.900, 12, 16.100, 20].map((x, i) => toe(x, [7.400, 5.600, 5, 5.600, 7.400][i], 1.600, 2, 0)).join("") + line("M3.600 3.400V2M7.700 1.900V.8M12 1.500V.6M16.300 1.900V.8M20.400 3.400V2", 1),
  hoof: '<path d="M11 3C6.500 7 5 13 6.800 20.500c2.600.9 4-.5 4.300-3z"/><path d="M13 3c4.500 4 6 10 4.200 17.500-2.600.9-4-.5-4.300-3z"/>',
  elephant: '<path d="M12 7c5 0 8.500 3.300 8.500 7.700S17 22 12 22s-8.500-2.900-8.500-7.300S7 7 12 7z"/>' + line("M3.200 8.400l1.700-2.200M8 4.300l2.300-1M13.700 3.300l2.300 1M19.100 6.200l1.700 2.200", 2.400),
  rhino: toe(12, 15.500, 6.500, 5.500, 0) + toe(12, 5.500, 3.600, 3, 0) + toe(4.400, 9.500, 2.500, 3.400, -30) + toe(19.600, 9.500, 2.500, 3.400, 30),
  bird: line("M12 21.500V14M12 15V3M12 15L4 7.500M12 15l8-7.500", 2.800),
  reptile: line("M12 14L4 9.500M12 13L7.500 4M12 13V2.500M12 13l4.500-9M12 14l8-4.500", 2.200) + toe(12, 16.500, 4, 5, 0),
  fish: '<path d="M2 12c3-5 7-6.500 11-5 2.500.9 4 2.500 5 3.800L22 7v10l-4-3.800c-1 1.300-2.500 2.900-5 3.800-4 1.500-8 0-11-5z"/>',
  flower: [0, 72, 144, 216, 288].map((r) => `<ellipse cx="12" cy="6" rx="3.300" ry="4.600" transform="rotate(${r} 12 12)"/>`).join(""),
  // Snakes, butterflies and crabs leave no footprint worth drawing, so the first is its trail and the others are the animal.
  snake: line("M3 19.500c5.500 0 6.500-1.800 6.500-4S6.500 11.600 6.500 9s2.500-4 6-4c3 0 4.500 1.500 4.500 3.500", 2.900) + toe(17.300, 10.600, 2.500, 3.500, -12) + line("M17.900 14l.5 3M18.400 17l-1 1.700M18.400 17l1.600 1.300", 1),
  butterfly: toe(6.700, 8, 5.300, 3.900, 38) + toe(17.300, 8, 5.300, 3.900, -38) + toe(7.600, 16, 3.900, 3, -38) + toe(16.400, 16, 3.900, 3, 38) + line("M12 7.500v10.500", 2) + line("M12 7L9.800 3.400M12 7l2.200-3.600", 1.100),
  crab: toe(12, 14, 6, 4.400, 0) + line("M6.800 11.500L4.300 8.500M17.200 11.500l2.500-3M6.200 15l-4 .8M17.800 15l4 .8M7 17l-2.800 3M17 17l2.800 3", 1.800) + toe(4.300, 6, 2.700, 2.300, -40) + toe(19.700, 6, 2.700, 2.300, 40),
};

/** Reads the park's best-known species in order and stops at the first one it can place. */
export function trackFor(flagship: string[]): Track {
  for (const name of flagship) {
    const s = name.toLowerCase();
    if (/dinosaur/.test(s)) return "bird"; // a three-toed print, like many dinosaurs left
    if (/flower|orchid|poppy|rhododendron|lotus/.test(s)) return "flower";
    if (/crocodile|gharial|mugger|turtle|terrapin|lizard|cobra|python/.test(s)) return "reptile";
    if (/dolphin|dugong|coral|reef|\bfish|whale|manta|octopus|puffer/.test(s)) return "fish";
    if (/elephant/.test(s)) return "elephant";
    if (/rhino/.test(s)) return "rhino";
    if (/\bbear\b/.test(s)) return "bear";
    if (/deer|buck|\bass\b|khur|kiang|tahr|hangul|sangai|gaur|buffalo|barasingha|bharal|blue sheep|ibex|serow|goral|chital|sambar|chinkara|nilgai|antelope|gazelle|\bhog\b|wild boar/.test(s)) return "hoof";
    if (/tiger|lion(?!-)|leopard|cheetah|\bcat\b|caracal|lynx|wolf|dhole|wild dog|\bfox\b|jackal|hyena|red panda|otter/.test(s)) return "paw";
    if (/\bmyna\b|crane|stork|hornbill|heron|egret|ibis|flamingo|duck|goose|geese|bustard|florican|eagle|vulture|harrier|falcon|owl|pheasant|monal|tragopan|kingfisher|tern|skimmer|pelican|spoonbill|darter|liocichla|laughingthrush|bird|warbler|sandpiper|plover|swamphen|jacana|frogmouth|trogon|wood duck|adjutant/.test(s)) return "bird";
  }
  return "paw";
}
