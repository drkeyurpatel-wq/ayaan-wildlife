# ADR-0001: Draw our own India map instead of using map tiles

**Status:** Accepted
**Date:** 30 December 2026
**Deciders:** Project owner (approved the look from mock-ups)

## Context

The home map used picture tiles from OpenStreetMap. That caused four problems:

- It needs signal, and parks often have none.
- OpenStreetMap draws India's borders differently from the Indian view, which matters for a public Indian site.
- Browsers count each saved tile as several megabytes, so saving a map area could push out the saved guides.
- The public tile server is a shared, volunteer-run service with no promise of availability.

## Decision

The home map is drawn in the browser from one 113 KB file (34 KB compressed), `public/map/india-1.json`. It holds the
outlines of India, its neighbours, the states, the main rivers and lakes. It comes from Natural Earth (public domain),
using the India point-of-view edition. The close-up map of gates on each park page still uses OpenStreetMap, because
roads and villages matter there.

## Options considered

| | Own outlines (chosen) | OpenStreetMap tiles | Paid Indian map service |
|---|---|---|---|
| Works offline | Yes, all of it | Only areas already seen | Usually not allowed |
| Borders | Indian view | OpenStreetMap's own | Indian view |
| Cost | None | None, with fair-use limits | Monthly fee and a key |
| Detail when zoomed in | Low: no roads or towns | High | High |
| Matches day and night looks | Yes | No | Partly |

## Trade-offs

The home map answers "where in India, and is it a good month?", which needs no roads. We gave up street detail there
for a map that is always available.

## Consequences

- Easier: offline use, the night look, and adding hundreds more parks.
- Harder: anything that needs roads or towns on the home map.
- The outlines are simplified. They are for finding parks and are not a legal boundary map. The About page says so.
- To change the map, save it under a new number (`india-2.json`) and update `MAP_DATA` in `components/ParkMap.tsx` and
  the list in `public/sw.js`, because browsers keep the old file for a year.

## Follow-up

1. [x] Look again at the gate maps, which still depend on OpenStreetMap's server. See ADR-0002.
2. [ ] Group pins that overlap once there are more than about 200 parks.
