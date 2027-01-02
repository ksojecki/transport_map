# @ksojecki/transport-heat-map-shared

## 0.10.0

No changes in this release.

## 0.9.1

No changes in this release.

## 0.9.0

### Minor Changes

- eb4dcd9: Show Gdańsk road speeds on the live traffic page.

## 0.8.0

No changes in this release.

## 0.7.0

### Minor Changes

- 32938b5: Add a feature-flagged `GET /api/live-traffic` endpoint that serves current TRISTAR road intensities and transit delays from the collector database, and a `/live` page with a Live traffic menu item that appears only when the flag is on. Both are staging only.
- f8cbab1: Cover the whole Pomeranian voivodeship: add the Wejherowo, Słupsk, Tczew and Bytów timetables, regional trains across the region, and reach listed per town.

### Patch Changes

- 3cb80ad: Public holidays now use the Sunday timetable in the reach benchmarks, the default workday skips them, and observed delays are exported as Sunday.

## 0.6.2

No changes in this release.

## 0.6.1

No changes in this release.

## 0.6.0

### Minor Changes

- 3ab5b29: Add standalone GTFS-RT `tripUpdates` and TRISTAR road data collector, `observed-delays.bin` batch exporter, and optional observed timing mode support across shared contracts, coverage engine, and map UI.

### Patch Changes

- 571b67a: Fix walking reach on the map: walk after a ride now extends the full walk time, and the origin walking area is shown even when no transit stop is reachable.

## 0.5.4

No changes in this release.

## 0.5.3

### Patch Changes

- b0f76ec: Serve `basemap.pmtiles` at a content-hashed URL with immutable caching and a strong ETag, inject its URL via `<meta name="basemap-url">` in `index.html`, and set explicit `Cache-Control` headers on static web assets so Safari does not mix cached PMTiles byte ranges across updates.

## 0.5.2

No changes in this release.

## 0.5.1

### Patch Changes

- 84aa8fb: Keep the roadsign palette in the app after @ksojecki/purpose-ui 0.23.0 removes it. The theme now lives in `web/src/roadsign-theme.css`, a copy of the 0.21.0 file, so the colours do not change.
- 4c4e758: Use `@ksojecki/purpose-ui` 0.23.0. The release drops the budget, traffic and roadsign palettes and the Back, Close, Print, Refresh, Retry and Share buttons; the app uses none of them, and its roadsign theme stays in `web/src/roadsign-theme.css`.
- a0ed571: Restyle the landing page with plain sections, purpose-ui Hero, Card, DescriptionList and Legend, and an English page title.

## 0.5.0

### Minor Changes

- 24f047c: First release built and deployed from ksojecki/transport_map. Moves to 0.5.0 so the version is above the last web-projects release (0.4.9) and the Cloud Run revision is distinct.

### Patch Changes

- 8461156: Build, release and deploy from ksojecki/transport_map instead of the web-projects monorepo. The server reports `service.version` to Dynatrace and takes the browser agent origins for its Content Security Policy from `DT_RUM_SCRIPT_ORIGIN` and `DT_RUM_BEACON_ORIGIN`. The settings menu uses `ColorSchemeOptions` and `LanguageSwitcher` from `@ksojecki/purpose-ui` 0.17.0.
- 7f0509c: Use @ksojecki/purpose-ui 0.21.0 actions (`purpose` instead of `tone` and `triggerTone`).

## 0.4.8

No changes in this release.

## 0.4.7

No changes in this release.

## 0.4.6

No changes in this release.

## 0.4.5

No changes in this release.

## 0.4.4

No changes in this release.

## 0.4.3

No changes in this release.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.2

No changes in this release.

## 0.3.1

### Patch Changes

- 72e86ab: Add an access metric (reachable km² and districts reached) and a generator that benchmarks every Tricity district for a workday and a Sunday. The benchmarks are regenerated with every timetable build and shipped beside the store.

## 0.3.0

### Minor Changes

- 02e2de5: Remove the Photon and Nominatim address fallbacks. Address search answers only from the local index and returns no results on a miss.
- ac35546: Redesign the map screen: journey-time presets (20, 30, 60, 90 minutes; default 30), grouped controls, a legend card with licence credits, an empty state, a result summary, a phone layout with a bottom sheet, and a separate "The idea" page.

## 0.2.0

### Minor Changes

- d72626a: Cut third-party address API usage: cache, coalesce and throttle Photon and Nominatim calls, send a configurable User-Agent, answer 429 when the provider limits us, widen the region to about 100 km around Gdańsk, suggest from four characters after 500 ms, and bound the map to that region.

### Patch Changes

- 13e3bb8: Align file layout and naming with the other apps: flatten the banned `utils` folder, rename `.test` files to `.spec`, and use the shared `projectConfig` and `test-utils` names.

## 0.1.1

### Patch Changes

- 4bd6d5c: Remove inline lint suppressions by splitting oversized modules and sequencing async work through a shared helper.

## 0.1.0

### Patch Changes

- ae04dda: Cut per-request allocation in coverage: skip contour cells without a crossing and build departure lists as typed arrays, filter trips inside the store and key journey maps by stop index.
