# Wild India

A map-based guide to India's national parks and wildlife sanctuaries, by Ayaan Patel.

Find a park by state, kind of forest, animal or month; see birds and their migration
routes; and get safari timings, prices, the official booking link, the nearest railway
station, airport and highway for each gate, and places to stay.

## Run it

```
npm install
npm run dev        # http://localhost:3000
```

`npm run build` makes the production site. With `npm start` running, `npm test` clicks through it in a
real browser (it needs Playwright installed), including offline use. It deploys to Vercel as a standard Next.js app.

## Where things are

| Path | What it is |
|---|---|
| `data/parks/*.json` | One record per park. This is the content of the site. |
| `data/SCHEMA.md` | The format of a park record. |
| `scripts/check-data.mjs` | `npm run check-data` checks every record and lists what is still missing. |
| `app/` | Pages: map (`/`), park guide (`/parks/<slug>`), animal finder, trip planners, journal, tick lists, about. |
| `components/` | The map, filters and planner. |
| `app/globals.css` | Both looks, dry season and night. Every colour is set at the top. |
| `public/map/` | The India map, drawn from public-domain outlines. See `docs/decisions/0001`. |
| `lib/tracks.ts` | The animal tracks used as map markers, and which park gets which. |
| `data/gallery.json` | Ayaan's gallery: his best photos, grouped by place. |
| `data/photos.json` | Optional: one photo per park, with the credit and licence. |
| `lib/flyways.ts` | Bird migration routes drawn on the map (indicative, hand-drawn). |
| `data/wildlife.json`, `lib/wildlife.ts` | The tick lists: one entry for each real animal, whatever the guides call it. |
| `lib/journal.ts`, `components/journal/` | The journal. It lives in the visitor's own browser; there is no server and no account. |
| `lib/stamp.ts` | The park stamps, worked out from each park's name. |
| `lib/trip.ts`, `components/trip/` | Trips to several parks, with the best order found exactly. |
| `lib/geo.ts`, `components/NearMe.tsx` | Distances, rough driving times and "Near me". |
| `lib/gateStyle.ts`, `components/GateMap.tsx` | The close-up gate maps. See `docs/decisions/0002`. |
| `android/` | How the Android app is built, and everything for its store page. |
| `public/sw.js` | Saves pages on the device so the guide works without signal. |

## Adding or correcting a park

Edit or add a file in `data/parks/`, following `data/SCHEMA.md`, then run
`npm run check-data`. Every timing, price and phone number should have the page it
came from in `sources`. If something cannot be found, leave it `null` and say so in
`confidence_notes`, which visitors see. Longer working notes go in `research_notes`, which they do not.

## State of the data

The guides stand for all 106 national parks and 574 wildlife sanctuaries on the environment ministry's table of
February 2025, each exactly once (`covers` in each record). One guide can stand for several, and a place the public
cannot visit, or where we found no rule either way, says so (`access`).

The records began with web search results. The 224 older parks that had an official page were then compared
with it on 31 December 2026, and the 321 added since were each checked by a second reader. `safari.last_verified` is set
only where a current official page confirmed the timings, prices and booking link together. For the rest,
prices, timings and phone numbers still need a check against the official source.
No guide may link to a site in `data/unsafe-sites.json`: `npm run check-data` refuses it.
Each park page lists what could not be confirmed.

## Adding a photo

Run `node scripts/add-photo.mjs path/to/picture.jpg gir`. It writes a large and a small copy to `public/photos/`
with all embedded data removed, location above all, and prints their size. Then add the park to `data/photos.json`
(create the file if it is not there):

```json
{ "gir": { "file": "gir", "alt": "A lioness on a forest track", "credit": "Ayaan Patel", "width": 1600, "height": 1067 } }
```

Photos by anyone else also need `title`, `license`, `license_url` and `source`. `focus` (such as `"50% 20%"`)
says what to keep in view when the picture is cropped. `npm run check-data` refuses a photo without its credit,
or one that still holds its location.

To add one to Ayaan's gallery, run the same command with a name such as `ayaan-hoopoe`, then list it in
`data/gallery.json` under its place with a caption, a description and its size. The rows arrange themselves.
Name a place or a date only when you are sure of it: the camera's clock was wrong on some trips.

## Planned next

1. Accounts, visitor photo uploads with moderation (exact location removed from photos
   of endangered species), sighting reports, and a "check again now" button that
   re-reads the official site. These need a database.
2. More of the smaller sanctuaries.
3. App Store and Play Store apps.
