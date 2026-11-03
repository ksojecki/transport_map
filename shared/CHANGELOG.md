# @ksojecki/transport-heat-map-shared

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
