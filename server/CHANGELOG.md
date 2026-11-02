# @ksojecki/transport-heat-map-server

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
