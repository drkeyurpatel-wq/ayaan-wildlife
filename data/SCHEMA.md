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
      "note": "Any catch a visitor should know, e.g. ID needed at the gate.",
      "confirmed_official": true
    },
    "sources": ["https://..."],
    "collected_on": "2026-12-30",
    "last_verified": null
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
  "confidence_notes": "Shown to visitors. At most 80 words: only doubts that change their plans, and what to do about them.",
  "research_notes": "Not shown. Everything unsure, conflicting between sources, or not found, for whoever checks this record next."
}
```

`forest_types` uses these values only: `tropical_wet_evergreen`, `semi_evergreen`,
`moist_deciduous`, `dry_deciduous`, `thorn_scrub`, `grassland`, `terai_sal`,
`mangrove`, `wetland`, `desert`, `montane_temperate`, `alpine`, `shola_grassland`,
`subtropical_pine`, `coastal_marine`, `salt_marsh`.

## Dates and trust

- `collected_on` is the day the details were gathered, from any source.
- `compared_on` is the date some details were compared with an official page, when not all of them could be
  confirmed. Visitors then see "Partly checked". Leave it out once `last_verified` is set.
- `last_verified` stays `null` until someone has opened the official page itself and
  compared timings and prices with it. A search-result excerpt does not count.
- `booking.online` is `false` when the linked site is official but visits cannot be booked on it.
- `season.no_official_closure` is `true` when people seldom go outside `open_months` but no official
  closing date was found. Those months read "Off season", not "Closed".
- `season.partly_open` is `{ months, what, until? }`, for months when the park is shut apart from one part of
  it. `what` completes the sentence "Only … can be visited". `until` (YYYY-MM-DD) is for an exception that ends.
- `season.closed_dates` lists the exact days the main visit is shut every year, as `[["06-16", "10-15"]]`: month and
  day, first and last day shut, both included. A pair may run over New Year (`["12-25", "01-05"]`). `open_months`
  cannot say that a park shuts on 15 June, so every park whose season note names days needs this. Use only dates that
  a source states. If the dates move each year, use the latest official ones. Where sources disagree, use the longer
  closure. Where a part stays open, `partly_open` names it. An empty list, `[]`, means the note was read and its days
  are not a yearly closure of the whole visit (one trail, one past event, or only rough dates).
- `safari.first_step` replaces the planner's first step where "Book the safari first" would be wrong, for
  example when the site sells the entry permit but not the jeep.
- `alert` is for something that could spoil the trip, such as safaris that have stopped. It is shown at the
  top of the guide and the plan. Use it rarely, and take it out once it no longer holds.
  Put the most important sentence first, because short cards show only the start. Write dates in full ("on
  28 December 2026", not "last week" or "this winter"), so that it stays true as the days pass.
- `alert_stop` is `true` when the alert means "do not go for now": a ban, a closure in force, violence or a disaster.
  The park then reads "Do not go for now", sorts last and is never suggested, in every month. Leave it out for
  ordinary care, such as an animal, ticks, low water or a booking rule. Leave it out too when the season already
  shows the closure and it ends by itself, such as a lake under snow. If a whole state is unsafe, every park in it
  needs the alert and the stop: see `STOPPED_STATES` in `scripts/check-data.mjs`. Take it out when the danger is over.
- `alert_check_by` is the day by which to look again at a warning that will not last, such as snow. Every alert that
  names this year or last year needs one. `npm run check-data` names the ones that are due, and `review/recheck.md`
  lists them all by date. For snow, look again within a week.
- A park that shuts for a few days (a count, a festival, a race) needs an alert with the exact dates, and
  `alert_check_by` on the day after. Do not put these days in `closed_dates`, which is for every year.
- Journals remember a park by its slug. Every slug is listed in `data/kept-parks.json` and must stay for good.
- `high_m` is how high visitors go or sleep, in metres, and not the highest peak. Give it only to places near 3,000 m
  and above, where thin air can make people ill.
- `last_part` tells how you do the last stretch where your own car cannot go: on foot, by boat or by forest jeep. One
  to three short sentences with the distance: "The road ends at Pulna. You walk about 10 km to Ghangaria." Leave it
  out for an ordinary jeep safari from a gate.
- `wet_kit` lists what to pack for the water, in place of "Sandals that can get wet".
- `slots[].in_months` lists month numbers for parks whose times change with the season. Give it to every
  slot when two share a name. `months` stays the wording visitors read.
- `confirmed_official` is `true` only when a government or park source names that booking
  site. If unsure, use `false`; if it looks like a travel agent, use `null` for the link.
- `confidence_notes` and every `note` are shown to visitors. Write them for a visitor
  planning a trip: what is uncertain and what to do about it. Never mention tools,
  sessions, searches, extracts or how the research was done.
- Never give nest, den, roost or breeding-site locations for threatened species.
- `flyway` is one of: `Central Asian Flyway`, `East Asian–Australasian Flyway`,
  `Asian–East African Flyway`, `Himalayan altitudinal`, or `null`.

## Places that are closed, unmarked or little known

The guide covers every national park and wildlife sanctuary on the national list, so some records are for
places a family cannot simply turn up at. Those records say so first and stay short.

- `covers` lists the officially declared places the guide stands for, with the name on the national list:
  `[{ "kind": "national_park | wildlife_sanctuary", "name": "Gir Wildlife Sanctuary" }]`. One guide can cover
  several, such as a national park and the sanctuary around it. A conservation reserve or a lake that is
  neither has no `covers`. Together the guides cover the 106 national parks and 574 sanctuaries on the
  environment ministry's table of February 2025, each exactly once; `npm run check-data` counts them. Add
  `"beyond": true` to a real place that table does not count, such as a sanctuary declared later.
- `access` is left out when visitors can go in on ordinary tickets or freely. Otherwise:
  `{ "status": "permission | no_visits | unclear", "note": "One or two short sentences for a visitor." }`
  - `permission`: the public can visit, but only with a permit or the forest office's leave. Say who gives it.
  - `no_visits`: the public is not let in, or may not land. Say so, and name a nearby place that is open if there is one.
  - `unclear`: nothing found says whether or how the public gets in. Say whom to ask before travelling.
- With `no_visits` or `unclear`, leave `open_months`, `best_months`, `slots`, `prices`, `stays` and
  `booking.official_url` empty unless a source states them. An empty list is the right answer, not a gap.

## Tick lists: `data/wildlife.json`

The records call one animal by several names ("Leopard", "Indian Leopard"). This file says which names are the same
kind of animal, so a life list never counts it twice. `/checklist.json` is made from it. `npm run check-data` fails
when a record names an animal this file does not know, and says what to add.

- `kinds`: one line per kind, by id. `name` is what visitors see. `sci` is the scientific name shown, `sci_too` the
  other ones the records use, and `names` the other common names they use. `group` is `mammal`, `bird`, `reptile`
  (frogs, toads and newts are here too) or `other` (fish, crabs, butterflies, spiders). `track` is from `lib/tracks.ts`:
  `snake` for snakes, `crab` for crabs, `butterfly` for butterflies, moths and other insects with wings.
  `photo` is a file in `public/photos`, only where the animal is clear to see. `hindi` is the everyday Hindi name in
  English letters (Bagh, Mor). Give it only when a field guide, dictionary or Wikipedia has it, and it is not in `name`.
  The search also turns Hindi letters into English ones and compares them with `hindi`, so spell it the way it sounds.
- `ids`: every id ever used. Only add to it. **An id never changes**, because journals on people's phones point at it.
  To rename an animal, change its `name` and leave the id alone.
- `texts`: what each line of `reptiles_and_others` means, as a list of ids. `[]` means no kind: too vague ("Frogs"),
  a plant or fossil, or an animal kept behind a fence. Names from `mammals` and `birds` go here too when they are not
  exactly one wild kind, such as "Bengal Tiger (in enclosures)".
- `captive_at`: animals that live behind a fence in one park though the record does not say so in the name.
- `first`: the animals most people hope to see. They lead their group; the rest follow by how many parks have them.

The chance of seeing an animal comes from `sighting_chance` in the park's record. Without one, a headline species says
"Known for it". That is a promise, so give shy or nearly lost ones `"rare"`: a Snow Leopard, a tragopan, a Great Indian
Bustard. A bird in `birds` may have a `sighting_chance` too (`high`, `medium`, `low` or `rare`). Only headline birds need it.

A subspecies counts as its species, except where visitors see two different animals: Indian Wolf and Himalayan Wolf,
Red Fox and Desert Fox. A few kinds stand for a group that visitors know by one name, such as Mudskipper or
Fan-throated Lizard, and have no scientific name. Dragonfly, Honey Bee and House Bat are such groups: a family cannot tell the species apart. Do
not do this where the list also has a species from that group.

## Names in Hindi and Gujarati letters: `data/spoken.json`

What people type in the search boxes. `states` by state name, `parks` by slug, `kinds` by the id in `data/wildlife.json`.
Write only the name, without "राष्ट्रीय उद्यान". Leave out a word that means something else as well: काली is also "black".
`npm run check-data` says when a name belongs to nothing, or mixes the two scripts.
