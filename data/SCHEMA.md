# Park record format

One file per park: `data/parks/<slug>.json`. Every fact that changes over time
(timings, prices, booking links, phone numbers) carries the page it came from.
If a fact could not be found on the web, the value is `null` — never a guess.

```json
{
  "slug": "gir",
  "name": "Gir National Park & Wildlife Sanctuary",
  "type": "national_park | wildlife_sanctuary | tiger_reserve | bird_sanctuary | conservation_reserve | marine_national_park | biosphere_reserve",
  "designations": ["Tiger Reserve", "UNESCO World Heritage Site", "Ramsar Site"],
  "state": "Gujarat",
  "districts": ["Junagadh", "Gir Somnath", "Amreli"],
  "center": { "lat": 21.1243, "lng": 70.8242 },
  "area_sq_km": 1412,
  "established": 1965,
  "summary": "Two or three plain sentences on what makes this park special.",

  "forest_types": ["dry_deciduous"],
  "forest_notes": "One line, e.g. teak-dominated dry deciduous forest with thorn scrub.",

  "flagship_species": ["Asiatic Lion"],
  "mammals": [
    { "name": "Asiatic Lion", "scientific": "Panthera leo persica", "iucn": "EN", "sighting_chance": "high | medium | low | rare" }
  ],
  "reptiles_and_others": ["Mugger Crocodile"],

  "birds": {
    "species_count": 300,
    "resident": [{ "name": "Crested Serpent Eagle", "scientific": "Spilornis cheela" }],
    "migratory": [
      {
        "name": "Demoiselle Crane",
        "scientific": "Grus virgo",
        "kind": "winter_visitor | summer_visitor | passage_migrant",
        "months_present": [11, 12, 1, 2],
        "comes_from": "Central Asia / Mongolia",
        "flyway": "Central Asian Flyway"
      }
    ],
    "best_birding_months": [11, 12, 1, 2],
    "sources": ["https://..."]
  },

  "season": {
    "open_months": [10, 11, 12, 1, 2, 3, 4, 5, 6],
    "closed_period": "16 June – 15 October (monsoon)",
    "best_months": [12, 1, 2, 3],
    "weekly_closure": "e.g. Wednesday afternoon, or null",
    "sources": ["https://..."]
  },

  "gates": [
    {
      "name": "Sasan Gir (Sinh Sadan)",
      "lat": 21.1697, "lng": 70.5967,
      "zones": ["Gir Jungle Trail"],
      "nearest_railway": { "name": "Sasan Gir", "code": "SASG", "distance_km": 1 },
      "major_railway": { "name": "Junagadh Junction", "code": "JND", "distance_km": 55 },
      "nearest_airport": { "name": "Rajkot International (Hirasar)", "iata": "HSR", "distance_km": 160 },
      "highway": "NH 151 / SH 26",
      "nearest_town": "Talala (15 km)"
    }
  ],

  "safari": {
    "types": ["jeep", "canter", "boat", "elephant", "walking"],
    "slots": [
      { "name": "Morning", "time": "06:00–09:00", "months": "Oct–Feb", "note": null }
    ],
    "prices": [
      {
        "item": "Jeep safari permit (up to 6 people), weekday",
        "indian_inr": 800,
        "foreigner_inr": 5600,
        "note": "Guide and vehicle hire extra",
        "as_of": "2026-27 season, or the year the source states"
      }
    ],
    "extra_costs": "Guide ₹400, vehicle hire ₹2,000 approx., camera fee ...",
    "advance_booking_window": "e.g. opens 90 days ahead",
    "booking": {
      "official_url": "https://girlion.gujarat.gov.in/",
      "authority": "Gujarat Forest Department",
      "note": "Any catch a visitor should know, e.g. ID needed at the gate."
    },
    "sources": ["https://..."],
    "last_verified": "2026-12-30"
  },

  "stays": {
    "premium": [
      { "name": "...", "address": "...", "phone": "+91 ...", "website": "https://... or null", "note": "one line" }
    ],
    "budget": [],
    "homestay_or_government": [],
    "sources": ["https://..."]
  },

  "rules": ["No plastic", "No getting down from the vehicle"],
  "confidence_notes": "Anything unsure, conflicting between sources, or not found."
}
```

`forest_types` uses these values only: `tropical_wet_evergreen`, `semi_evergreen`,
`moist_deciduous`, `dry_deciduous`, `thorn_scrub`, `grassland`, `terai_sal`,
`mangrove`, `wetland`, `desert`, `montane_temperate`, `alpine`, `shola_grassland`,
`subtropical_pine`, `coastal_marine`, `salt_marsh`.
