// ============================================================
// AYAAN'S PHOTOS — Edit this file to add/change your photos
// ============================================================
//
// HOW TO ADD A PHOTO:
//   1. Put the image file in: images/  (eg. images/my-lion.jpg)
//   2. Copy one of the entries below and change the values
//   3. Save the file — that's it!
//
// FIELDS:
//   src       → file path (eg. "images/lion-gir.jpg") OR a full URL
//   title     → species name (eg. "Asiatic Lion")
//   park      → must match one of: gir, tadoba, jawai, corbett, pench, kabini, ranthambore
//   species   → must match one of: lions, tigers, leopards, birds, deer, elephants, other
//   featured  → true if you want it on the Home page (pick ~5)
//   caption   → optional short note shown when someone clicks the photo
// ============================================================

const PHOTOS = [
  // ---------- GIR ----------
  {
    src: "https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=1200&q=80",
    title: "Asiatic Lion",
    park: "gir",
    species: "lions",
    featured: true,
    caption: "Male at the waterhole, late evening light"
  },
  {
    src: "https://images.unsplash.com/photo-1564349683136-77e08dba1ef7?w=1200&q=80",
    title: "Lioness Resting",
    park: "gir",
    species: "lions",
    featured: false,
    caption: "Late afternoon in the Gir forest"
  },
  {
    src: "https://images.unsplash.com/photo-1474314243412-cd4a7be0d0b9?w=1200&q=80",
    title: "Cubs at Play",
    park: "gir",
    species: "lions",
    featured: true,
    caption: "Three months old, never far from mother"
  },
  {
    src: "https://images.unsplash.com/photo-1623862666533-b1adc1b9c3a4?w=1200&q=80",
    title: "Spotted Deer",
    park: "gir",
    species: "deer",
    featured: false,
    caption: "Chital herd at first light"
  },

  // ---------- TADOBA ----------
  {
    src: "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?w=1200&q=80",
    title: "Bengal Tiger",
    park: "tadoba",
    species: "tigers",
    featured: true,
    caption: "Maya, the queen of Tadoba"
  },
  {
    src: "https://images.unsplash.com/photo-1599639957043-f3aa5c986398?w=1200&q=80",
    title: "Tiger at the Watering Hole",
    park: "tadoba",
    species: "tigers",
    featured: false,
    caption: "Summer afternoon, peak heat"
  },
  {
    src: "https://images.unsplash.com/photo-1605092676920-8ac5ae40c7c8?w=1200&q=80",
    title: "Tiger Cub",
    park: "tadoba",
    species: "tigers",
    featured: false,
    caption: "First sighting of the year"
  },
  {
    src: "https://images.unsplash.com/photo-1567608198472-a73a7ce69beb?w=1200&q=80",
    title: "Sambar Deer",
    park: "tadoba",
    species: "deer",
    featured: false,
    caption: "Alarm call breaks the morning silence"
  },

  // ---------- JAWAI ----------
  {
    src: "https://images.unsplash.com/photo-1456926631375-92c8ce872def?w=1200&q=80",
    title: "Leopard on the Rocks",
    park: "jawai",
    species: "leopards",
    featured: true,
    caption: "Granite hills at golden hour"
  },
  {
    src: "https://images.unsplash.com/photo-1602491453631-e2a5ad90a131?w=1200&q=80",
    title: "Leopard Portrait",
    park: "jawai",
    species: "leopards",
    featured: true,
    caption: "Eye contact across the boulders"
  },
  {
    src: "https://images.unsplash.com/photo-1456926631375-92c8ce872def?w=1200&q=80",
    title: "Leopard Silhouette",
    park: "jawai",
    species: "leopards",
    featured: false,
    caption: "Sunset on the kopjes"
  },
  {
    src: "https://images.unsplash.com/photo-1551269901-5c5e14c25df7?w=1200&q=80",
    title: "Sloth Bear",
    park: "jawai",
    species: "other",
    featured: false,
    caption: "Rare daytime sighting"
  },

  // ---------- CORBETT ----------
  {
    src: "https://images.unsplash.com/photo-1605092676920-8ac5ae40c7c8?w=1200&q=80",
    title: "Tiger in the Mist",
    park: "corbett",
    species: "tigers",
    featured: false,
    caption: "Dhikala grasslands, dawn"
  },
  {
    src: "https://images.unsplash.com/photo-1564349683136-77e08dba1ef7?w=1200&q=80",
    title: "Asian Elephant",
    park: "corbett",
    species: "elephants",
    featured: false,
    caption: "Tusker crossing the Ramganga"
  },
  {
    src: "https://images.unsplash.com/photo-1564460576197-ff5e76fb24df?w=1200&q=80",
    title: "Elephant Herd",
    park: "corbett",
    species: "elephants",
    featured: false,
    caption: "Matriarch leads the family across the river"
  },
  {
    src: "https://images.unsplash.com/photo-1444464666168-49d633b86797?w=1200&q=80",
    title: "Crested Serpent Eagle",
    park: "corbett",
    species: "birds",
    featured: false,
    caption: "Perched, scanning the grasslands"
  },

  // ---------- PENCH ----------
  {
    src: "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?w=1200&q=80",
    title: "Pench Tiger",
    park: "pench",
    species: "tigers",
    featured: false,
    caption: "Collarwali's lineage"
  },
  {
    src: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=1200&q=80",
    title: "Indian Roller",
    park: "pench",
    species: "birds",
    featured: false,
    caption: "Mid-flight, electric blue"
  },
  {
    src: "https://images.unsplash.com/photo-1444464666168-49d633b86797?w=1200&q=80",
    title: "Crested Hawk-Eagle",
    park: "pench",
    species: "birds",
    featured: false,
    caption: "Perched on a teak branch"
  },
  {
    src: "https://images.unsplash.com/photo-1567608198472-a73a7ce69beb?w=1200&q=80",
    title: "Gaur",
    park: "pench",
    species: "other",
    featured: false,
    caption: "India's largest bovid"
  },

  // ---------- KABINI ----------
  {
    src: "https://images.unsplash.com/photo-1564460576197-ff5e76fb24df?w=1200&q=80",
    title: "Wild Elephants",
    park: "kabini",
    species: "elephants",
    featured: true,
    caption: "Backwaters at dawn"
  },
  {
    src: "https://images.unsplash.com/photo-1456926631375-92c8ce872def?w=1200&q=80",
    title: "Black Panther",
    park: "kabini",
    species: "leopards",
    featured: true,
    caption: "The legendary Saaya — one of a lifetime"
  },
  {
    src: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=1200&q=80",
    title: "Malabar Pied Hornbill",
    park: "kabini",
    species: "birds",
    featured: false,
    caption: "Calls echoing through the canopy"
  },
  {
    src: "https://images.unsplash.com/photo-1623862666533-b1adc1b9c3a4?w=1200&q=80",
    title: "Spotted Deer Herd",
    park: "kabini",
    species: "deer",
    featured: false,
    caption: "Alert, ears forward"
  },

  // ---------- RANTHAMBORE ----------
  {
    src: "https://images.unsplash.com/photo-1599639957043-f3aa5c986398?w=1200&q=80",
    title: "Tigress at the Lake",
    park: "ranthambore",
    species: "tigers",
    featured: false,
    caption: "Padmini, descendant of Machli"
  },
  {
    src: "https://images.unsplash.com/photo-1605092676920-8ac5ae40c7c8?w=1200&q=80",
    title: "Tiger by the Fort",
    park: "ranthambore",
    species: "tigers",
    featured: false,
    caption: "Ancient walls in the background"
  },
  {
    src: "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?w=1200&q=80",
    title: "Tiger Walking the Track",
    park: "ranthambore",
    species: "tigers",
    featured: false,
    caption: "Cool morning patrol"
  },
  {
    src: "https://images.unsplash.com/photo-1444464666168-49d633b86797?w=1200&q=80",
    title: "Painted Stork",
    park: "ranthambore",
    species: "birds",
    featured: false,
    caption: "Wading the lake edge"
  },
  {
    src: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=1200&q=80",
    title: "Indian Peafowl",
    park: "ranthambore",
    species: "birds",
    featured: false,
    caption: "Tail spread, courtship display"
  },
  {
    src: "https://images.unsplash.com/photo-1551269901-5c5e14c25df7?w=1200&q=80",
    title: "Marsh Crocodile",
    park: "ranthambore",
    species: "other",
    featured: false,
    caption: "Sunning at Padam Talao"
  }
];

// Park metadata
const PARKS = {
  gir:         { name: "Gir National Park",         state: "Gujarat",         signature: "Asiatic Lion" },
  tadoba:      { name: "Tadoba Andhari Reserve",    state: "Maharashtra",     signature: "Bengal Tiger" },
  jawai:       { name: "Jawai",                     state: "Rajasthan",       signature: "Leopards" },
  corbett:     { name: "Jim Corbett National Park", state: "Uttarakhand",     signature: "Tigers & Elephants" },
  pench:       { name: "Pench National Park",       state: "Madhya Pradesh",  signature: "Tigers" },
  kabini:      { name: "Kabini (Nagarhole)",        state: "Karnataka",       signature: "Black Panther" },
  ranthambore: { name: "Ranthambore",               state: "Rajasthan",       signature: "Tigers" }
};

// Species metadata
const SPECIES = {
  lions:     "Lions",
  tigers:    "Tigers",
  leopards:  "Leopards",
  birds:     "Birds",
  deer:      "Deer",
  elephants: "Elephants",
  other:     "Other"
};
