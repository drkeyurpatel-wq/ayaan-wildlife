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

`npm run build` makes the production site. It deploys to Vercel as a standard Next.js app.

## Where things are

| Path | What it is |
|---|---|
| `data/parks/*.json` | One record per park. This is the content of the site. |
| `data/SCHEMA.md` | The format of a park record. |
| `scripts/check-data.mjs` | `npm run check-data` checks every record and lists what is still missing. |
| `app/` | Pages: map (`/`), park guide (`/parks/<slug>`), animal finder, trip planner, about. |
| `components/` | The map, filters and planner. |
| `lib/flyways.ts` | Bird migration routes drawn on the map (indicative, hand-drawn). |
| `public/sw.js` | Saves pages on the device so the guide works without signal. |

## Adding or correcting a park

Edit or add a file in `data/parks/`, following `data/SCHEMA.md`, then run
`npm run check-data`. Every timing, price and phone number should have the page it
came from in `sources`. If something cannot be found, leave it `null` and say so in
`confidence_notes`; the park page shows that note to visitors.

## State of the data

The first set of parks was researched from web search results, not from a full read of
each official page, so prices, timings and phone numbers still need one check against
the official source. Each park page lists what could not be confirmed.

## Planned next

1. Accounts, visitor photo uploads with moderation (exact location removed from photos
   of endangered species), sighting reports, and a "check again now" button that
   re-reads the official site. These need a database.
2. The next 150 parks, then the rest.
3. App Store and Play Store apps.
