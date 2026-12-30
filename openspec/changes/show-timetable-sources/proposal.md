# Proposal

## Why

Users cannot see which carriers the map includes or how long each timetable is valid. This matters more once small towns are added: some sources cover only 14 days, can be missing for a few days, or are unofficial.

## What Changes

- A new page, `/sources`, lists every timetable source with its area, whether it is official, the dates available in the app, and the number of stops.
- A source that is missing from the current data is shown as temporarily unavailable.
- The page lists known carriers that are not included.
- `/sources` stops redirecting to the landing page. The landing page keeps its data credits and links to the new page, and so do the map credits.

Depends on `extend-pomeranian-coverage`, which adds the new sources. The change ships: a changeset with a minor bump for server, web and shared.

## Capabilities

### New Capabilities

- `transport-heat-map-timetable-sources`: what users can learn about each timetable source, its dates and its gaps.

### Modified Capabilities

None.

## Impact

- Shared: a response contract for the source list.
- Server: a new read-only route, `GET /api/sources`.
- Web: a new page, its route and texts in English and Polish, and links from the map credits and the landing page.
- No new dependency and no change to the timetable store format.
