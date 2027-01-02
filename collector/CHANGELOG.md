# @ksojecki/transport-heat-map-collector

## 0.10.0

### Minor Changes

- cdfe0fe: Collect road speeds for the whole TRISTAR feed and show Gdynia road speeds on the live traffic page.

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.10.0

## 0.9.1

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [eb4dcd9]
  - @ksojecki/transport-heat-map-shared@0.9.0

## 0.8.0

### Minor Changes

- 293554b: The collector now records average road speeds for Gdańsk segments, writing a row only when a segment's speed changes.

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.8.0

## 0.7.0

### Patch Changes

- 639d283: The collector database grows about 40% slower: an index that every poll bloated is gone, and the daily cleanup now keeps up with workday traffic.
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

- Updated dependencies [3ab5b29]
- Updated dependencies [571b67a]
  - @ksojecki/transport-heat-map-shared@0.6.0
