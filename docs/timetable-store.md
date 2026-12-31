# Timetable store

The heat-map server answers every request from one prebuilt binary file, `data/timetable.bin`. This page explains why the file exists, how it is built and read, and how to change its format. Paths are relative to the repository root unless noted.

## Why

The production container has a 512 MiB memory limit (256 MB when the store was designed). The first design read GTFS data from SQLite (`gtfs.sqlite`, about 514 MB) and rebuilt JS objects from a SQL join on cache misses. The follow-up plan is in [`docs/architecture/heatmap-typed-timetable-store-plan.md`](heatmap-typed-timetable-store-plan.md).

Problems the store removes:

- SQLite reads on the request path, and a 514 MB database baked into the image.
- A first typed-array store (format v2) of 67.5 MB, with one row per stop time.
- About 520 MB of allocation for one 90-minute request.

Measured in this work:

| Item                                                | Before       | After                  |
| --------------------------------------------------- | ------------ | ---------------------- |
| Store file                                          | 67.5 MB (v2) | about 9.6 MB (v4)      |
| Allocation per 90-minute request                    | about 520 MB | about 90 MB            |
| Dense-centre request                                | 420-480 ms   | 330-360 ms             |
| Container cgroup peak                               | 223.5 MiB    | about 159 MiB          |
| `--max-old-space-size` (lowest value that survived) | n/a          | 96 (80 and 64 crashed) |

The cgroup rows compare the image that still shipped `gtfs.sqlite` with the image that ships only `timetable.bin`. The heap limit is set in the [`Dockerfile`](../Dockerfile) (`ENV NODE_OPTIONS=--max-old-space-size=96`) for both heat-map targets. The `timetable.bin` in a local `data/` directory was 9.05 MB when this page was written; the exact size depends on the feed snapshot.

Measured on 2026-12-31 with eight feeds (`timetable.bin` 10.5 MB) at a 512 MiB limit without swap, using the release image on podman (arm64) with telemetry off. Load: 90-minute requests from Gdańsk and Słupsk, 180 s one at a time and then 180 s with five clients; one run added address search and basemap range requests, one was coverage only. The cgroup peak was 306 MiB in the mixed run and 297 MiB in the coverage-only run, with no OOM and no failed requests. Anonymous memory peaked at 165 MiB; page cache, which the kernel can reclaim, was about 119 MiB at the highest sample. At the former 256 MB limit the container filled the limit without being killed (peak 256.0 MiB, anonymous peak 165 MiB; an earlier data build with a different Tczew feed).

## End-to-end flow

### Build and deploy

```mermaid
flowchart TD
  feeds["GTFS feeds (import/feeds.ts)"] --> setup["import/setup.ts: download, parse, stage"]
  setup --> sqlite["stage/gtfs.sqlite"]
  sqlite --> build["buildTimetableStore (timetable-store-build.ts)"]
  build --> tmp["timetable.bin.tmp-pid"]
  tmp -->|rename| stagebin["stage/timetable.bin"]
  stagebin --> publish["publish(): rename both files into data/"]
  publish --> data["data/gtfs.sqlite + timetable.bin + access-benchmarks.json"]
  data -->|copy timetable.bin and access-benchmarks.json| image["container image"]
  image --> server["server loads timetable.bin at startup"]
```

- `import/setup.ts` stages the import, trims the calendar window, then calls `writeTimetableStore(stagedDb, stage/timetable.bin)` (`timetable-store-file.ts`). A build failure throws before `publish`, so the previous files stay in place. `generateAccessBenchmarks` then writes `stage/access-benchmarks.json` from that store, and `publish` swaps all three files and rolls back on error.
- `writeTimetableStore` opens SQLite read-only, writes to `<out>.tmp-<pid>`, and renames, so a reader never sees a half-written store.
- The `Dockerfile` target `transport-heat-map` copies `timetable.bin` from the named `gtfs-data` build context. Target `transport-heat-map-release` copies `timetable.bin`, `access-benchmarks.json` and the other derived files from the `transport-heat-map-data` image, which the `Heat Map data` workflow builds (target `transport-heat-map-data`, stage `heat-map-gtfs` runs `setup.js` on the feed archives of the `gtfs-feeds` context) only when a feed or the importer changes. See [Container images](../README.md#container-images).
- CI (`.github/workflows/ci.yml`) runs `scripts/create-smoke-db.mjs`. It builds a small in-memory SQLite feed (`node:sqlite`) with the real `buildTimetableStore` and writes `data/timetable.bin`. The image build uses that directory as `gtfs-data`, and the smoke test calls `/api/health`.

`import/ensure-data.ts` (script `setup:ensure`) calls `ensureData` from `import/ensure.ts`:

| State                                                                         | Action                                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `gtfs.sqlite` missing                                                         | Run the full import (`setup.ts`), which also writes the store |
| `gtfs.sqlite` present, store missing                                          | Build the store from SQLite                                   |
| Store present but fails `loadTimetableStore` (corrupt, old version, bad hash) | Log the reason and rebuild from SQLite                        |
| Both present and the store loads                                              | Skip                                                          |

`ensureData` treats the store as derived data: it never repairs a file, it rebuilds it.

### Runtime request

```mermaid
flowchart TD
  start["server start: plugin.ts openStore"] --> read["readTimetableStore: read file, validate, typed-array views"]
  read --> store(("TimetableStore"))
  req["POST /api/coverage"] --> limit{"client under rate limit?"}
  limit -->|no| slow["429 with Retry-After"]
  limit -->|yes| valid{"CoverageRequestSchema valid?"}
  valid -->|no| bad["400 Invalid coverage request"]
  valid -->|yes| gate["request gate: one in flight, FIFO queue"]
  gate -->|4 already queued| busy["503 with Retry-After"]
  gate -->|client left while queued| gone["499, no work"]
  gate --> calc["calculateCoverage(store, input)"]
  store --> calc
  calc --> cov["coverageBounds + activeServiceIndices for date and previous day"]
  cov --> origins["origins: stop grid buckets within walk radius"]
  origins --> dep["departuresAt(stop, window): pattern-based departures"]
  dep --> journeys["direct and one-transfer journeys"]
  journeys --> pick["best journey per stop, filter, destinations"]
  pick --> cont["buildContours (shared/src/contours.ts)"]
  cont --> resp["JSON response"]
  avail["GET /api/availability"] --> a2["store.availability(includeRail)"]
  health["GET /api/health"] --> h2["static ok / ready"]
```

- `plugin.ts` loads the store once at plugin registration. A missing or unreadable file throws and the server does not start. `/api/health` returns a constant `{ status: 'ok', database: 'ready' }`; it proves the process started, which implies the store loaded.
- `request-gate.ts` allows one `/api/coverage` calculation at a time. Waiting requests queue first-in first-out, at most 4; the next one gets `503` with `Retry-After: 5`. The ticket is released on response, abort, error, timeout and raw socket close. A request that disconnects while queued gets `499` and computes nothing. The reason is memory: the work is synchronous, so concurrency only multiplies response, JSON and compression buffers.
- `/api/coverage` allows 20 requests per minute per client (`@fastify/rate-limit`, `coverageRateLimit` plugin option); over the limit it answers `429`. The client key is the last `X-Forwarded-For` entry, which Cloud Run's front end appends, or the socket address without the header. Counters are per process.
- `calculateCoverage` (`routing.ts`) turns the date into per-service flags (bit 0 runs today, bit 1 runs on the previous day, which handles trips past midnight with a -86400 s offset). Origins come from `stopIndexFor`, which buckets `store.stopGridOrder()` into 0.001-degree cells. Departures come from `store.departuresAt`, which filters trips by the service flags inside the store.
- `buildContours` is in `shared/src/contours.ts`. It takes the destination circles and returns sampled 10-minute isolines.

## Binary layout

All integers are little-endian. The loader refuses big-endian hosts (`assertLittleEndian`). Definitions live in `server/src/routing/timetable-store-format.ts`.

```mermaid
flowchart LR
  subgraph header["Header, 48 bytes"]
    h0["0: magic 'HMTT'"]
    h4["4: version u32"]
    h8["8: section count u32"]
    h12["12: total length u32"]
    h16["16-47: SHA-256 of bytes 48.."]
  end
  subgraph table["Section table, 12 bytes x count"]
    t0["id u32, offset u32, length u32"]
  end
  subgraph body["Sections, each 8-byte aligned"]
    s0["0 meta (JSON)"]
    s1["1 svcFlags"]
    s2["..."]
    s41["41 cdType"]
  end
  header --> table --> body
```

- The table starts at byte 48. The first section starts at `align8(48 + 12 * count)`; each section starts at the next multiple of 8 after the previous one.
- The hash covers everything from byte 48 on, so it protects the section table and all data.
- The loader builds typed-array views over the file `Buffer` without copying. A pooled `Buffer` with an unaligned offset is copied once (`aligned()` in `timetable-store-load.ts`).
- Offsets and the total length are u32, so the file must stay under 4 GiB (`serialize` throws past it).

### Sections

`SECTIONS` has 42 entries. The index in the array is the section id. "Trip" means a store trip; "row" means one stop time, addressed as `tripRowStart[trip] + position`. Rows are virtual: no per-row arrays exist for trips, only per-pattern rows.

| Group      | Section         | Type       | Meaning and indexing                                                                      |
| ---------- | --------------- | ---------- | ----------------------------------------------------------------------------------------- |
| Meta       | `meta`          | UTF-8 JSON | `{ providers, coverage, availability }`; see below                                        |
| Services   | `svcFlags`      | u8         | Per service: bit 0 = has joined rows, bit 1 = has non-rail rows                           |
|            | `svcProvider`   | u16        | Per service: index into `meta.providers`                                                  |
|            | `svcStr`        | u32        | Per service: string-table index of the GTFS `service_id`                                  |
| Strings    | `strOff`        | u32        | Entry i of the string table is `strBlob[strOff[i] .. strOff[i+1])`; length is entries + 1 |
|            | `strBlob`       | u8         | UTF-8 text of service ids, stop ids and names, route ids and names                        |
|            | `tripIdOff`     | u32        | Offsets into `tripIdBlob`, indexed by trip; length is trips + 1                           |
|            | `tripIdBlob`    | u8         | UTF-8 trip ids (separate table, one entry per trip)                                       |
| Stops      | `stopProvider`  | u16        | Per stop: provider index                                                                  |
|            | `stopStrId`     | u32        | Per stop: string index of `stop_id`                                                       |
|            | `stopStrName`   | u32        | Per stop: string index of the name (`stop_name`, else `stop_id`)                          |
|            | `stopLat`       | f64        | Per stop latitude                                                                         |
|            | `stopLon`       | f64        | Per stop longitude                                                                        |
| Routes     | `routeProvider` | u16        | Per route: provider index                                                                 |
|            | `routeStrId`    | u32        | Per route: string index of `route_id`                                                     |
|            | `routeStrName`  | u32        | Per route: string index of `route_short_name`, else `route_id`                            |
|            | `routeType`     | i32        | GTFS route type; `-2^31` (`NO_ROUTE_TYPE`) means unknown                                  |
| Patterns   | `patRoute`      | u16        | Per pattern: route index                                                                  |
|            | `patNonRail`    | u8         | Per pattern: 1 when the route is not rail                                                 |
|            | `patStart`      | u32        | Per pattern: first pattern row; length is patterns + 1                                    |
|            | `patRowStop`    | u16        | Per pattern row: stop index                                                               |
|            | `patRowArr`     | i32        | Per pattern row: arrival seconds relative to the trip's first departure                   |
|            | `patRowDep`     | i32        | Per pattern row: departure seconds relative to the trip's first departure                 |
|            | `patRowPickup`  | u8         | Per pattern row: `pickup_type`; 255 when unparsable                                       |
|            | `patRowDrop`    | u8         | Per pattern row: `drop_off_type`; 255 when unparsable                                     |
| Trips      | `patTripOff`    | u32        | Per pattern: start in `patTrips`; length is patterns + 1                                  |
|            | `patTrips`      | u32        | Trip indexes grouped by pattern, ordered by (first departure, trip index)                 |
|            | `tripPattern`   | u32        | Per trip: pattern index                                                                   |
|            | `tripFirstDep`  | i32        | Per trip: first departure in seconds since service-day midnight (can exceed 86400)        |
|            | `tripSvc`       | u16        | Per trip: service index                                                                   |
|            | `tripRowStart`  | u32        | Per trip: first virtual row; length is trips + 1, last entry is the total row count       |
| Visits     | `visitOff`      | u32        | Per stop: start in the visit arrays; length is stops + 1                                  |
|            | `visitPattern`  | u32        | Visit: pattern that stops here                                                            |
|            | `visitPos`      | u32        | Visit: position of the stop inside that pattern                                           |
| Grid       | `stopGrid`      | u32        | Store stop indexes in `stops` table row order, minus rows with non-finite coordinates     |
| Calendar   | `calService`    | u16        | `calendar` rows (feed providers only): service index                                      |
|            | `calStart`      | u32        | Start date as number `YYYYMMDD`                                                           |
|            | `calEnd`        | u32        | End date as number `YYYYMMDD`                                                             |
|            | `calDays`       | u8         | Weekday bits, bit 0 = Sunday ... bit 6 = Saturday                                         |
| Exceptions | `cdService`     | u16        | `calendar_dates` rows in table order: service index                                       |
|            | `cdDate`        | u32        | Exception date as `YYYYMMDD`                                                              |
|            | `cdType`        | u8         | 1 = service added, 2 = service removed                                                    |

Meta JSON (`Meta` in `timetable-store-format.ts`), keyed by `String(includeRail)` (`"true"` or `"false"`):

- `providers`: provider names in first-seen order. Every `*Provider` column indexes into it.
- `coverage`: per feed provider, raw `YYYYMMDD` `{ provider, start, end }` from `queryCoverageBounds`.
- `availability`: overall `{ start, end }` in ISO format from `queryAvailability`. Both come from SQL in `calendar-bounds.ts` and run only at build time.

### Entity relationships

```mermaid
erDiagram
  PROVIDER ||--o{ SERVICE : owns
  PROVIDER ||--o{ STOP : owns
  PROVIDER ||--o{ ROUTE : owns
  ROUTE ||--o{ PATTERN : "patRoute"
  PATTERN ||--|{ PATTERN_ROW : "patStart"
  STOP ||--o{ PATTERN_ROW : "patRowStop"
  PATTERN ||--o{ TRIP : "tripPattern, patTrips"
  SERVICE ||--o{ TRIP : "tripSvc"
  SERVICE ||--o{ CALENDAR_ROW : "calService"
  SERVICE ||--o{ EXCEPTION_ROW : "cdService"
  STOP ||--o{ VISIT : "visitOff"
  PATTERN ||--o{ VISIT : "visitPattern, visitPos"
```

A trip has no rows of its own. Row `r` of trip `t` at position `p` reads pattern row `patStart[tripPattern[t]] + p`, and its times are `tripFirstDep[t] + patRowArr/patRowDep`. `rowAccess` in `timetable-store-access.ts` caches the last resolved trip and finds a trip from a row with a 64-row bucket table plus binary search.

### Versioning and validation

- `FORMAT_VERSION` is currently 4 (`timetable-store-format.ts`).
- `SECTIONS` is append-only: the array position is the section id. Bump `FORMAT_VERSION` on any change to a section, its type, its order, or its meaning. There is no migration. Old files fail to load and `ensure.ts` rebuilds them.
- `loadTimetableStore` (`timetable-store-load.ts`) throws these errors:

| Error                               | Cause                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| `bad magic`                         | Shorter than 48 bytes, or first four bytes are not `HMTT`                                      |
| `unsupported version N, expected 4` | File written by another format version                                                         |
| `truncated`                         | Buffer shorter than the stored length or than the section table                                |
| `hash mismatch`                     | SHA-256 of bytes 48.. differs from the header                                                  |
| `expected 42 sections, found N`     | Section count differs from `SECTIONS.length`                                                   |
| `invalid section <name>`            | Wrong id, unaligned offset, length not a multiple of element size, or section past end of file |
| `requires a little-endian platform` | Big-endian host                                                                                |

`readTimetableStore` (`timetable-store-read.ts`) wraps these. A missing file reports `not found; build it with the setup:ensure command`. Any load error reports `is unreadable (...); rebuild it with the setup:ensure command`.

## How the builder works

`buildTimetableStore(db)` in `timetable-store-build.ts` makes one ordered pass over this join:

```text
trips t CROSS JOIN stop_times s (same provider, trip_id)
  JOIN stops p
  LEFT JOIN routes r
ORDER BY t.provider, s.trip_id, CAST(s.stop_sequence AS INTEGER)
```

Rows arrive trip by trip in stop order. The builder keeps one open trip. When the trip id changes, `closeTrip` folds the finished trip into a pattern.

### Patterns

A pattern is a distinct shape of a trip: route, non-rail flag, stop sequence, per-stop arrival and departure offsets from the first departure, and per-stop pickup and drop-off types. Two trips with the same shape share one pattern. The pattern key is the Int32 word sequence `[route, nonRail, then (stop, arr, dep, type) per stop]`, compared as a latin1 string (`patternOf`). A trip then stores only:

- `tripPattern`: which pattern it follows,
- `tripFirstDep`: its first departure (absolute seconds),
- `tripSvc`: its service,
- its id in the trip-id table.

Why this is smaller: a bus line runs the same stop sequence with the same relative times dozens of times a day, on several service calendars. The v2 store kept absolute `arr`, `dep`, `stop`, `pickup`, `drop-off` and a string id for every row. In v4 those per-row values exist once per pattern, and every extra trip costs about 18 bytes (`tripPattern` 4, `tripFirstDep` 4, `tripSvc` 2, `tripRowStart` 4, `patTrips` 4 = 18, plus the trip id text). That is where most of the 67.5 -> 9.6 MB drop comes from; narrower types (u16 ids, u8 flags) and the string tables do the rest.

### Columns and tables

- Entities (services, stops, routes, providers) are interned with `intern()` on a key `JSON.stringify([provider, id])`, so ids are dense and assigned in first-seen order.
- Text is stored once in `strBlob` with `strOff` offsets. The reader decodes strings on demand with a bounded cache (32768 entries, cleared when full), so no string objects exist until a request touches them.
- Trip ids use their own table because there is one per trip.
- Everything is filled into plain arrays during the pass, then copied once into typed arrays in `toColumns`.

### Precomputed indexes

- `indexPatternTrips`: groups trips by pattern and stable-sorts by first departure. `departuresAt` binary-searches this order.
- `indexVisits`: a counting sort of every (pattern, position) pair by stop. `departuresAt(stop, from, to)` walks only the patterns that visit the stop, binary-searches each pattern's trips for `from - relativeDeparture .. to - relativeDeparture`, then sorts by (departure, row).
- `calendarColumns` (`timetable-store-calendar.ts`): reads `calendar` and `calendar_dates` for feed providers, stores dates as numbers, and computes the stop grid in `stops` table order. `activeServiceIndices(date)` replays the SQL logic: weekday rows with `start <= date <= end`, then exceptions in table order.
- `meta`: coverage and availability are computed by SQL at build time (`calendar-bounds.ts`) and stored as JSON.

### Byte-identical output

The store replaces an older SQL implementation, and the response must match it exactly. The code keeps the old ordering and edge cases on purpose:

- Departures sort by (departure, trip, offset 0 first, row), which equals the old insertion order plus a stable sort.
- The stop grid keeps the `stops` table order, so origin ordering and ties do not change.
- Unparsable pickup and drop-off values become 255, which no filter treats as a restriction, as the raw strings were before.
- `svcFlags` is recorded before null-time and bad-coordinate rows are skipped, like the old `active` set.

Golden tests guard this (`server/src/routing/`):

| Test                          | Data                                                     | Notes                                                      |
| ----------------------------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| `routing-golden.spec.ts`      | Fixture feed, `golden/fixture-matrix.json` committed     | Runs in normal `test`. Fails on any diff.                  |
| `routing-golden.real.spec.ts` | Local `data/gtfs.sqlite`, report `data/golden-real.json` | Runs only with `GOLDEN_REAL=1`. Local file, not committed. |

Never regenerate a golden to make a test pass. A diff means output changed. `UPDATE_GOLDEN=1` rewrites the fixture golden and exists only for an intended behavior change that the owner approves. For the real data, run with `GOLDEN_REAL=1 GOLDEN_REAL_COMPARE=1` to compare against the saved `golden-real.json`. Without `GOLDEN_REAL_COMPARE=1` the test overwrites that report with the current output, so a plain `GOLDEN_REAL=1` run destroys the baseline.

## Changing the format

1. Edit `Columns` and `SECTIONS` in `timetable-store-format.ts`. Append new sections at the end; do not reorder or remove.
2. Bump `FORMAT_VERSION`.
3. Update the builder (`timetable-store-build.ts`, `-index.ts`, `-calendar.ts`) and the reader (`-load.ts`, `-access.ts`).
4. Keep a width check for every new id column (`assertFits` in `checkLimits`).
5. Run `timetable-store.spec.ts`, `timetable-store-calendar.spec.ts` and the fixture golden. They must pass with an unchanged `fixture-matrix.json`.
6. With a local `gtfs.sqlite`, rebuild and run `GOLDEN_REAL=1 GOLDEN_REAL_COMPARE=1` (see below). Compare size and request time against the table above.
7. Update the version and size numbers in this page, `docs/operations/container-images.md`, and `AGENTS.md` if they changed.
8. Add a changeset (`pnpm changeset`).
9. Rebuild the CI smoke store (`create-smoke-db.mjs` runs the new builder) and confirm `/api/health` in the container.

## Rebuild locally

Run from the repository root.

```sh
# Build the server, then build the store from an existing gtfs.sqlite (import only if it is missing)
pnpm --filter=@ksojecki/transport-heat-map-server build
pnpm --filter=@ksojecki/transport-heat-map-server setup:ensure

# Full re-import from the public feeds (downloads feeds, rewrites both files)
pnpm --filter=@ksojecki/transport-heat-map-server setup

# Tests
pnpm exec turbo run typecheck test --filter=@ksojecki/transport-heat-map-server
GOLDEN_REAL=1 GOLDEN_REAL_COMPARE=1 pnpm --filter=@ksojecki/transport-heat-map-server exec vitest run --config vitest.config.mts routing-golden.real

# Synthetic store, as CI builds it
node scripts/create-smoke-db.mjs <output-path>/timetable.bin
```

`TRANSPORT_HEAT_MAP_DATA_DIR` moves the data directory. `pnpm run dev` runs `setup:ensure` before serving.

## Failure modes

| Symptom                                                  | Cause                                                                     | Fix                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Startup error `Timetable store ... not found`            | Image or data directory has no `timetable.bin`                            | Run `setup:ensure` (needs `gtfs.sqlite`) or rebuild the image with the store |
| Startup error `is unreadable (unsupported version N...)` | Store from an older or newer format                                       | Rebuild with `setup:ensure`, or redeploy an image built from the same code   |
| Startup error `hash mismatch` or `truncated`             | Partial copy or corrupt file                                              | Rebuild or recopy the file                                                   |
| Build error `N services exceed the limit of 65536`       | A u16 id column overflowed (services, routes, stops, patterns, providers) | Widen the column and bump the format version                                 |

The server never rebuilds the store at runtime and the image has no SQLite, so a missing or stale store fails fast at startup.

## Known limits

- Stops without any `stop_times` row never enter the store, so they are absent from the stop grid and cannot be origins.
- Calendar and exception dates must be exactly 8 digits (`parseDate` in `timetable-store-calendar.ts`). Other values are dropped; the old SQL compared raw strings. GTFS forbids other forms.
- Width limits: services, routes, stops, patterns and providers up to 65536; trips and rows up to 2^32; file under 4 GiB.
- Rows with unparsable times or non-finite coordinates are skipped (but they still mark their service as having rows).
- `departuresAt` sorts with packed (departure, row) keys when the span allows it, and falls back to a comparator sort otherwise.
- Memory budget: the 96 MB heap is tight. The store is read into one `Buffer`; the per-request allocation (about 90 MB for 90 minutes) is the main pressure. Changes that add per-request allocation or per-row object caches need a cgroup measurement in a 512 MiB container before merging.
