# Address index

`/api/addresses/suggest` and `/api/addresses/search` answer from one prebuilt SQLite file, `data/address-index.sqlite`. Photon and Nominatim are only a fallback. Paths are relative to `apps/transport-heat-map/` unless noted.

## Why

PR #346 cached, coalesced and throttled the third-party geocoders, but every new query still left the server. The region is fixed (`TARGET_REGION_BOUNDS`, about 100 km around Gdańsk), so one OpenStreetMap extract covers every address a user can type.

## Build

```sh
pnpm --filter=@ksojecki/transport-heat-map-server build
pnpm --filter=@ksojecki/transport-heat-map-server setup:address-index          # download, then build
pnpm --filter=@ksojecki/transport-heat-map-server setup:address-index -- file.osm.pbf   # use a local extract
```

The builder (`server/src/routing/address-index/`) works in three stages:

1. **Download** `https://download.geofabrik.de/europe/poland/pomorskie-latest.osm.pbf`, streamed to `data/address-source/`. The raw `.pbf` is deleted when the build ends, whether it succeeds or not. A `.pbf` you pass on the command line is never deleted.
2. **Parse** (`osm-extract.ts`) with `@osmix/pbf`, which decodes one blob at a time. Pass one collects address nodes and ways (`addr:housenumber` plus `addr:street` or `addr:place`), named streets (`highway` in motorway to living street, plus pedestrian) and `place` nodes (city, town, village, suburb). A way keeps only the id of its middle node. Pass two reads the node blocks again and resolves those ids, so the build never holds every node. Everything outside `TARGET_REGION_BOUNDS` is dropped.
3. **Write** (`address-index-write.ts`) an FTS5 table to `address-index.sqlite.building`, then rename it into place. A failed build leaves the previous index untouched.

An address without `addr:city` takes the nearest city, town or village. A street takes the same. Suburbs are searchable places but never name a city, so "Długa Gdańsk" keeps matching streets in Wrzeszcz.

`pnpm run dev:transport-heat-map` runs `setup:ensure`, which builds the index only when the file is missing or unreadable. A failed download is logged and ignored: the server starts and uses the fallback.

The release image (`transport-heat-map-release`) builds the index in the `gtfs-import` stage and ships only `address-index.sqlite`. The `transport-heat-map` target takes a prebuilt `gtfs-data` context and does not include an index, so it uses the fallback until that context gains one.

## Runtime flow

1. The plugin opens `address-index.sqlite` read-only next to `timetable.bin`. A missing file or another `PRAGMA user_version` logs a warning and disables the local path.
2. The route normalizes the query (`normalizeQuery`), folds it (`address-fold.ts`) and matches every token exactly except the last, which matches as a prefix. Folding strips diacritics and maps `ł` to `l`, so "Dluga" finds "Długa". The index stores the same folded text.
3. The 40 best FTS5 candidates are re-ranked: exact house-number matches first, then explicit-locality matches (`rankExplicitLocality`), then addresses before streets before places. Duplicates collapse, five results remain. The shape is `{ address, latitude, longitude }`, unchanged.
4. No local result: the route logs `Address lookup fell back to a third-party provider` at **warn** level with `query` (normalized) and `provider` (`photon` for suggest, `nominatim` for search), then takes the cached, throttled path from PR #346. Local hits log nothing extra. Count the warnings to see how often the fallback runs; a cached provider answer still logs, because the log marks the decision to leave the index.

## Refresh

OpenStreetMap changes daily and Geofabrik rebuilds the extract every day. Street names and house numbers in an existing region change slowly, so the index does not need to follow the extract closely.

### Measurements

| Stage                      | Result       |
| -------------------------- | ------------ |
| Download                   | not measured |
| Parse                      | not measured |
| Write                      | not measured |
| `pomorskie-latest.osm.pbf` | not measured |
| `address-index.sqlite`     | not measured |
| Rows                       | not measured |

The session that wrote this page had no route to `download.geofabrik.de` (the egress proxy refused the connection), so no real build ran. Run `setup:address-index` on a machine with network access and replace the table with the `Address index built` log line (`downloadMs`, `parseMs`, `writeMs`, `pbfBytes`, `indexBytes`, `rows`). Until then, treat the cadence below as a default, not a result.

### Recommended cadence

Rebuild with every release image, which already happens because the `gtfs-import` stage runs on each image build. For a long-lived deployment, rebuild monthly. Revisit once the measured build time is known: if a full build takes a few minutes and the file is small, a weekly scheduled rebuild costs little.

## Licence

The index contains OpenStreetMap data, available under the [Open Database Licence (ODbL)](https://opendatacommons.org/licenses/odbl/). The Sources page credits "OpenStreetMap contributors" and links to <https://www.openstreetmap.org/copyright>. Keep that credit wherever results from the index are shown. The raw extract is not committed or shipped; `data/` is git-ignored.

## Changing the index

- Bump `ADDRESS_INDEX_VERSION` in `address-index-write.ts` when the table layout changes. The reader rejects other versions and `setup:ensure` rebuilds.
- Tests use a synthetic PBF (`synthetic-pbf.test-utils.ts`) and a tiny entry list, never the real extract.
