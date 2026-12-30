# @ksojecki/transport-heat-map-collector

## 0.6.1

### Patch Changes

- 4d2df86: Fix TRISTAR collector parsing to match the live payloads: read weather readings from `weather_stations_data`, accept empty `messages` bodies, and take station names and coordinates from the real response shape.
- @ksojecki/transport-heat-map-shared@0.6.1

## 0.6.0

### Minor Changes

- 3ab5b29: Add standalone GTFS-RT `tripUpdates` and TRISTAR road data collector, `observed-delays.bin` batch exporter, and optional observed timing mode support across shared contracts, coverage engine, and map UI.

### Patch Changes

- Updated dependencies [3ab5b29]
- Updated dependencies [571b67a]
  - @ksojecki/transport-heat-map-shared@0.6.0
