# Proposal

## Why

The map stops at the Tricity surroundings: Słupsk, Ustka, Bytów, Chojnice, Człuchów and Kwidzyn cannot be picked, and local buses outside Gdańsk and Gdynia are missing. Free GTFS feeds exist for Wejherowo (the last MZKZG organiser without data here), Słupsk, Tczew and Bytów, and SKM and POLREGIO already publish trains for the whole voivodeship.

## What Changes

- Users can pan to, search for and start from any address in the Pomeranian voivodeship.
- POLREGIO stops are kept for the whole region instead of a 100 km circle around Gdańsk.
- Four local bus feeds are added: MZK Wejherowo, ZIM Słupsk, Tczew and Bytów.
- These four feeds are optional: when one is unavailable, invalid or expired, the import logs a warning and continues without it. Gdańsk, Gdynia, SKM and POLREGIO stay required.
- Optional feeds do not shorten the date range the app offers.
- The result card lists reach per place instead of one Tricity figure: the place where the user starts comes first, then every other town they can reach, sorted by reachable km².
- The comparison with the Tricity average and best district stays, for starts in Gdańsk, Gdynia and Sopot only.
- Texts name the voivodeship, credit the new sources and say which buses are missing.
- The data build runs twice a week instead of once, because the Bytów feed covers only 14 days.

Not included: FlixBus, PKP Intercity, Arriva, Elbląg city transport, PKS and other county carriers without an open feed, access benchmarks for other cities, and the page with the period of each source (change `show-timetable-sources`).

The change ships: a changeset with a minor bump for server, web and shared.

## Capabilities

### New Capabilities

- `transport-heat-map-coverage-region`: the area where users can search, start and see results, and how the app describes its limits.
- `transport-heat-map-place-coverage`: how reach is measured per town, and which places are listed in what order.
- `transport-heat-map-timetable-feeds`: which timetable sources feed the planner and how the import treats a missing or expired source.

### Modified Capabilities

None.

## Impact

- Shared: `region.ts`, `accessMetric.ts`, and a new file with place boundaries derived from OpenStreetMap.
- Server: `routing/import/` (`feeds.ts`, `feeds-fingerprint.ts`, `polregio.ts`, `rows.ts`, `services.ts`, `setup.ts`), and rebuilt timetable, address index and basemap files.
- Web: result summary, map credits, landing page, English and Polish texts.
- CI: `heat-map-data.yml` schedule.
- Docs: `README.md`, `AGENTS.md`, `docs/address-index.md`, `docs/access-metrics.md`, `docs/basemap.md`.
- The image and memory use grow; the container limit stays 512 MiB, as deployed; the docs that say 256 MB are corrected.
