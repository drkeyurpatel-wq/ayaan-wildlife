/** The parks most people have heard of, best known first. They keep their track symbol when the map is
    crowded, are named before the others, and lead each group in the list. Our own choice, not a rating. */
export const KNOWN = [
  "gir", "ranthambore", "corbett", "kaziranga", "tadoba", "bandhavgarh", "kanha", "pench", "sundarbans", "periyar",
  "jawai", "keoladeo", "nagarhole", "bandipur", "satpura", "hemis", "valley-of-flowers", "panna", "sariska", "manas",
  "kuno", "little-rann-of-kutch", "desert-national-park", "mudumalai", "wayanad", "rajaji", "dudhwa", "great-himalayan", "namdapha",
  "keibul-lamjao", "khangchendzonga", "mahatma-gandhi-marine", "bhitarkanika", "simlipal", "chilika", "nagarjunsagar-srisailam", "silent-valley",
  "velavadar", "dachigam", "melghat", "sanjay-gandhi", "kali-dandeli", "jaldapara", "coringa",
];
const at = new Map(KNOWN.map((s, i) => [s, i]));
export const knownRank = (slug: string) => at.get(slug) ?? KNOWN.length;
export const isKnown = (slug: string) => at.has(slug);
