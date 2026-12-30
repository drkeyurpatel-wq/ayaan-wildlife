/** Indicative routes, drawn by hand from published flyway descriptions. Not survey-accurate. */
export interface Flyway { key: string; name: string; colour: string; months: number[]; about: string; lines: [number, number][][] }

export const FLYWAYS: Flyway[] = [
  {
    key: "caf", name: "Central Asian Flyway", colour: "#1b7a99", months: [9, 10, 11, 12, 1, 2, 3, 4],
    about: "The main road for India's winter visitors: ducks, geese, cranes and waders that breed in Siberia, Mongolia and Central Asia and winter across the subcontinent.",
    lines: [
      [[56, 68], [47, 66], [39, 67], [33, 71], [28, 74], [24.5, 72], [22.3, 70.5]],
      [[54, 88], [44, 85], [36, 80], [30.5, 79.5], [27.2, 77.5], [22.5, 79], [16.5, 78], [10.5, 78]],
      [[52, 104], [40, 98], [30, 93], [26.6, 93.3], [22, 89], [19.8, 85.4], [14, 80.2], [10.3, 79.8]],
    ],
  },
  {
    key: "eaaf", name: "East Asian–Australasian Flyway", colour: "#6a4c93", months: [9, 10, 11, 12, 1, 2, 3, 4],
    about: "Shorebirds from the Russian Far East and Alaska follow the Pacific coast south. Its western edge brushes the north-east, the Sundarbans and the Andaman Islands.",
    lines: [
      [[55, 135], [40, 123], [30, 121], [21, 108], [16, 97], [11.7, 92.7], [3, 98]],
      [[21, 108], [23, 98], [21.9, 89.2]],
    ],
  },
  {
    key: "amur", name: "Amur falcon", colour: "#a8432d", months: [10, 11, 4, 5],
    about: "A small falcon that flies from north-east China to southern Africa. Hundreds of thousands roost in Nagaland and Manipur in October and November before crossing India and the Arabian Sea.",
    lines: [[[49, 128], [38, 113], [29, 101], [26.2, 94.2], [21.5, 82], [16, 74], [9, 58], [-2, 44], [-22, 30]]],
  },
  {
    key: "goose", name: "Bar-headed goose", colour: "#3f7d4f", months: [10, 11, 12, 1, 2, 3],
    about: "Breeds on the lakes of Tibet and Mongolia and crosses the Himalaya, among the highest bird migrations known, to winter on Indian wetlands.",
    lines: [[[47, 100], [36, 92], [31, 88], [27.5, 85], [26, 80.5], [22, 78], [16.2, 76.5], [12.4, 76.6]]],
  },
  {
    key: "crane", name: "Demoiselle crane", colour: "#c2731d", months: [9, 10, 11, 12, 1, 2, 3],
    about: "Flocks leave the steppes of Kazakhstan and Mongolia, cross the Hindu Kush and Himalaya, and winter in Rajasthan and Gujarat. Khichan village feeds thousands every morning.",
    lines: [[[49, 74], [41, 70], [35, 70.5], [30, 72], [27.1, 72.4], [23.5, 70.8]], [[47, 98], [38, 88], [32, 79], [27.1, 72.4]]],
  },
];
