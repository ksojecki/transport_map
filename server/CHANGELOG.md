# @ksojecki/transport-heat-map-server

## 0.10.0

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.10.0

## 0.9.1

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.9.1

## 0.9.0

### Minor Changes

- eb4dcd9: Show Gdańsk road speeds on the live traffic page.

### Patch Changes

- Updated dependencies [eb4dcd9]
  - @ksojecki/transport-heat-map-shared@0.9.0

## 0.8.0

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.8.0

## 0.7.0

### Minor Changes

- 32938b5: Add a feature-flagged `GET /api/live-traffic` endpoint that serves current TRISTAR road intensities and transit delays from the collector database, and a `/live` page with a Live traffic menu item that appears only when the flag is on. Both are staging only.
- f8cbab1: Cover the whole Pomeranian voivodeship: add the Wejherowo, Słupsk, Tczew and Bytów timetables, regional trains across the region, and reach listed per town.

### Patch Changes

- 295392b: Refresh the timetable data.
- f42e0f7: Refresh the timetable data.
- 3cb80ad: Public holidays now use the Sunday timetable in the reach benchmarks, the default workday skips them, and observed delays are exported as Sunday.
- Updated dependencies [3cb80ad]
- Updated dependencies [32938b5]
- Updated dependencies [f8cbab1]
  - @ksojecki/transport-heat-map-shared@0.7.0

## 0.6.2

### Patch Changes

- d33b828: Read the route and the Gdańsk service date from GTFS-RT trip ids when the feeds omit them, and repair the rows already stored.
- @ksojecki/transport-heat-map-shared@0.6.2

## 0.6.1

### Patch Changes

- 4d2df86: Fix TRISTAR collector parsing to match the live payloads: read weather readings from `weather_stations_data`, accept empty `messages` bodies, and take station names and coordinates from the real response shape.
- @ksojecki/transport-heat-map-shared@0.6.1

## 0.6.0

### Minor Changes

- 3ab5b29: Add standalone GTFS-RT `tripUpdates` and TRISTAR road data collector, `observed-delays.bin` batch exporter, and optional observed timing mode support across shared contracts, coverage engine, and map UI.

### Patch Changes

- 571b67a: Fix walking reach on the map: walk after a ride now extends the full walk time, and the origin walking area is shown even when no transit stop is reachable.
- Updated dependencies [3ab5b29]
- Updated dependencies [571b67a]
  - @ksojecki/transport-heat-map-shared@0.6.0

## 0.5.4

### Patch Changes

- 2b10fef: Refresh the timetable data.
- @ksojecki/transport-heat-map-shared@0.5.4

## 0.5.3

### Patch Changes

- 9b05ef5: Refresh the timetable data.
- b0f76ec: Serve `basemap.pmtiles` at a content-hashed URL with immutable caching and a strong ETag, inject its URL via `<meta name="basemap-url">` in `index.html`, and set explicit `Cache-Control` headers on static web assets so Safari does not mix cached PMTiles byte ranges across updates.
- Updated dependencies [b0f76ec]
  - @ksojecki/transport-heat-map-shared@0.5.3

## 0.5.2

### Patch Changes

- 95eb798: Refresh the timetable data.
- @ksojecki/transport-heat-map-shared@0.5.2

## 0.5.1

### Patch Changes

- 84aa8fb: Keep the roadsign palette in the app after @ksojecki/purpose-ui 0.23.0 removes it. The theme now lives in `web/src/roadsign-theme.css`, a copy of the 0.21.0 file, so the colours do not change.
- 4c4e758: Use `@ksojecki/purpose-ui` 0.23.0. The release drops the budget, traffic and roadsign palettes and the Back, Close, Print, Refresh, Retry and Share buttons; the app uses none of them, and its roadsign theme stays in `web/src/roadsign-theme.css`.
- a0ed571: Restyle the landing page with plain sections, purpose-ui Hero, Card, DescriptionList and Legend, and an English page title.
- Updated dependencies [84aa8fb]
- Updated dependencies [4c4e758]
- Updated dependencies [a0ed571]
  - @ksojecki/transport-heat-map-shared@0.5.1

## 0.5.0

### Minor Changes

- 24f047c: First release built and deployed from ksojecki/transport_map. Moves to 0.5.0 so the version is above the last web-projects release (0.4.9) and the Cloud Run revision is distinct.

### Patch Changes

- 793a333: Refresh the timetable data.
- 8461156: Build, release and deploy from ksojecki/transport_map instead of the web-projects monorepo. The server reports `service.version` to Dynatrace and takes the browser agent origins for its Content Security Policy from `DT_RUM_SCRIPT_ORIGIN` and `DT_RUM_BEACON_ORIGIN`. The settings menu uses `ColorSchemeOptions` and `LanguageSwitcher` from `@ksojecki/purpose-ui` 0.17.0.
- 7f0509c: Use @ksojecki/purpose-ui 0.21.0 actions (`purpose` instead of `tone` and `triggerTone`).
- Updated dependencies [24f047c]
- Updated dependencies [8461156]
- Updated dependencies [7f0509c]
  - @ksojecki/transport-heat-map-shared@0.5.0

## 0.4.8

### Patch Changes

- db3773d: Update @fastify/middie to 9.4.0, which fixes a path-scoped middleware bypass, and @fastify/static to 11.0.0, which no longer serves dotfiles.
- @ksojecki/transport-heat-map-shared@0.4.8

## 0.4.7

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.4.7

## 0.4.6

### Patch Changes

- a55a089: Refresh the timetable data.
- @ksojecki/transport-heat-map-shared@0.4.6

## 0.4.5

### Patch Changes

- 911b877: Upgrade Fastify middleware and rate limiting dependencies.
- e6c1a9d: Update the Pino OpenTelemetry log transport to v5 and align it with OpenTelemetry SDK 3.
- @ksojecki/transport-heat-map-shared@0.4.5

## 0.4.4

### Patch Changes

- 36c76f6: Cap the coverage queue at 4 waiting requests (503 with Retry-After beyond that) and rate-limit `/api/coverage` per client (429).
- 26b259c: Refresh the timetable data.
- @ksojecki/transport-heat-map-shared@0.4.4

## 0.4.3

### Patch Changes

- 077933a: Refresh the timetable data.
- @ksojecki/transport-heat-map-shared@0.4.3

## 0.4.2

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.4.2

## 0.4.1

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.4.1

## 0.4.0

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.4.0

## 0.3.2

### Patch Changes

- a43ee37: Refresh the timetable data.
- fd8255e: Build the timetable, address index and basemap in a separate data image, so releases no longer regenerate them.
- @ksojecki/transport-heat-map-shared@0.3.2

## 0.3.1

### Patch Changes

- 2d36c46: Send Transport Heat Map server traces to Dynatrace (OpenTelemetry now starts before the app loads, through `node --import`, in every server image) and load the Dynatrace browser agent from the shared web build for each app that sets `VITE_DYNATRACE_JSAGENT_URL`.
- 72e86ab: Add an access metric (reachable km² and districts reached) and a generator that benchmarks every Tricity district for a workday and a Sunday. The benchmarks are regenerated with every timetable build and shipped beside the store.
- 109adae: Add cookie consent and a privacy policy to Transport Heat Map: the Dynatrace browser agent records nothing until the visitor accepts, the choice can be changed from the footer, and the shared Content-Security-Policy now allows the agent script and beacon.
- Updated dependencies [72e86ab]
  - @ksojecki/transport-heat-map-shared@0.3.1

## 0.3.0

### Minor Changes

- 02e2de5: Remove the Photon and Nominatim address fallbacks. Address search answers only from the local index and returns no results on a miss.
- ac35546: Redesign the map screen: journey-time presets (20, 30, 60, 90 minutes; default 30), grouped controls, a legend card with licence credits, an empty state, a result summary, a phone layout with a bottom sheet, and a separate "The idea" page.

### Patch Changes

- 5f316f5: Fix address search for streets whose house number is missing from OpenStreetMap. A query such as "Złotowska 33, Gdańsk" now returns the street, and streets take their city from the addresses beside them instead of the nearest village node.
- 06e4a54: Add a database-free `startServer` to the server platform (local HTTPS, graceful SIGINT/SIGTERM shutdown) and use it in the Transport Heat Map server; the heat map dev command now also starts Vite for HMR.
- Updated dependencies [02e2de5]
- Updated dependencies [ac35546]
  - @ksojecki/transport-heat-map-shared@0.3.0

## 0.2.0

### Minor Changes

- f38bb9a: Serve address autocomplete and search from a local OpenStreetMap-derived SQLite FTS5 index (`setup:address-index`), fall back to the cached Photon and Nominatim path with a warning when it has no match, and credit the ODbL address data on the Sources page.
- 5ed8c42: Replace the OpenStreetMap raster tiles with a self-hosted Protomaps PMTiles basemap (`setup:basemap`), served with HTTP Range support and drawn by protomaps-leaflet.
- c78a6ee: Slim the self-hosted basemap by dropping buildings, footpaths, minor locality labels, labels of places no stop serves, and landuse the map style does not paint, so clients download fewer bytes per tile. Limit panning and address search to the area between Pelplin, Lębork and Elbląg. The basemap holds data for zoom 9 to 13 only (the map overzooms to 15), drops the unpainted `pois` layer and keeps less landuse in the overview.
- d72626a: Cut third-party address API usage: cache, coalesce and throttle Photon and Nominatim calls, send a configurable User-Agent, answer 429 when the provider limits us, widen the region to about 100 km around Gdańsk, suggest from four characters after 500 ms, and bound the map to that region.

### Patch Changes

- 13e3bb8: Align file layout and naming with the other apps: flatten the banned `utils` folder, rename `.test` files to `.spec`, and use the shared `projectConfig` and `test-utils` names.
- 15a8bd7: Group the heat-map server routing code into `api/`, `coverage/` and `timetable-store/` folders and drop the unused golden snapshot tests.
- Updated dependencies [d72626a]
- Updated dependencies [13e3bb8]
  - @ksojecki/transport-heat-map-shared@0.2.0

## 0.1.1

### Patch Changes

- cd0cfa7: Send standard security headers (helmet) from the server platform and the Transport Heat Map server, and enforce a Content-Security-Policy in production.
- 817871e: Stop excluding every `data/` folder from the container build context so `libs/ui/src/data` is available to the image build.
- 4bd6d5c: Remove inline lint suppressions by splitting oversized modules and sequencing async work through a shared helper.
- Updated dependencies [4bd6d5c]
  - @ksojecki/transport-heat-map-shared@0.1.1

## 0.1.0

### Minor Changes

- a7da8dc: Publish the first container image.
- d587d2c: Add a typed timetable store. The container images ship only `timetable.bin`, never `gtfs.sqlite`, and cap the Node heap at 96 MB. The importer publishes `timetable.bin` next to `gtfs.sqlite`, and the server reads only that file: it no longer opens SQLite at runtime and fails at startup, with a build hint, when the store is missing or unreadable. The store (format v4) also carries calendars, coverage bounds, availability and stop order. The plugin option `databasePath` is replaced by `storePath`.

### Patch Changes

- a8e0edf: Compress API responses.
- ae04dda: Cut per-request allocation in coverage: skip contour cells without a crossing and build departure lists as typed arrays, filter trips inside the store and key journey maps by stop index.
- Updated dependencies [ae04dda]
  - @ksojecki/transport-heat-map-shared@0.1.0
