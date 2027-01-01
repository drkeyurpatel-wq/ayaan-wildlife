# ADR-0002: Draw the close-up gate maps ourselves, from OpenFreeMap data

**Status:** Accepted
**Date:** 1 January 2027

## Context

The close-up map of gates on each park page used ready-made pictures from OpenStreetMap's own server. Three things made us
change before the Android app:

- That server is run on donations. Its rules let it block an app without notice, and offer no promise of service.
- Its pictures show country borders as OpenStreetMap draws them. Those differ from the Indian view, which is a legal and a
  store risk for an Indian app.
- The pictures are always bright, so the night look had to darken them with a filter.

## Decision

The map data comes from OpenFreeMap: free, no key, and allowed in apps, also for commercial use. `protomaps-leaflet` draws it
on the visitor's device with our own rules in `lib/gateStyle.ts`. We draw forest, water, park edges, roads, railways and
place names, and we leave out every country and state border.

## Options considered

| | OpenFreeMap, drawn here (chosen) | Stay with OpenStreetMap pictures | MapTiler, Stadia and others |
|---|---|---|---|
| Cost | None | None | Free up to a limit, then monthly |
| Allowed in a store app | Yes | At their discretion | Yes |
| Borders | We choose | Theirs | Theirs, some offer an Indian view |
| Night look | Our own colours | A filter | Their dark style |
| Code to download | About 35 KB more, only on park pages | None | None to 250 KB |

## Consequences

- The park's own edge and its name are now on the map.
- OpenFreeMap also gives no promise of service. If it stops, the gates still show, on a plain background, and only the address
  in `GateMap.tsx`, `next.config.mjs` and `sw.js` has to change: several suppliers use the same kind of data.
- The supplier's address changes every week. `sw.js` keeps tiles without the week in the address, so a map someone has seen
  still opens without signal.
