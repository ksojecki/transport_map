# @ksojecki/transport-heat-map-server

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
