# Transport heat map: typed timetable store

Branch: `feat/heatmap-typed-timetable-store`. Written in web-projects, where the app lived in `apps/transport-heat-map`; paths below are relative to that folder, now the repository root.

## Problem

`POST /api/coverage` is fast (25–140 ms) except when the timetable cache misses. A miss costs about 1.2–1.4 s, because `timetable()` (`server/src/routing/routing.ts:169-333`) runs a SQL join over about 460k `stop_times` rows and builds JS objects. The cache key is `date|includeRail|startSeconds|deadline` with one entry (`:176`, `:329-331`), so almost every change of time or journey limit misses. The SQLite file is 514 MB and baked into the image.

## Measured baseline (2026-10-27, Gdańsk origin, real data)

| Item                            | Value                                                |
| ------------------------------- | ---------------------------------------------------- |
| Miss, any window                | 1.2–1.4 s (SQL ~0.9 s, JS ~0.25 s)                   |
| Hit (scan, contours, JSON)      | 25–140 ms                                            |
| Full-day object timetable       | 38 MB heap per day                                   |
| Typed-array store, all 16 days  | 73 MB file, load 18–63 ms, 0.7–0.9 µs per stop query |
| Pre-joined integer SQLite table | 89 MB, SQL 0.2 s (rejected: misses the target)       |

Prototypes: scratchpad `storage-eval/` (`build-typed.mjs`, `load-typed.mjs`, `eq.mjs`, `cmp.mjs`). They are throwaway; the code below is written fresh.

## Goal and success criteria

1. A request that changes `date`, `time`, `journeyLimit` or `includeRail` costs the same as one that changes only the origin. Target: p95 under 250 ms for 90 minutes in a dense area, server side.
2. Output is byte-identical to the current implementation (see Gate P).
3. Runtime image data shrinks from 514 MB to about 80 MB (stage 3).
4. No change to the HTTP API, DTOs or web client.

## Design

One file, `timetable.bin`, built by the importer from the staged SQLite and published with the existing atomic rename (`server/src/routing/import/setup.ts:243-276`). SQLite stays as an import-time tool only.

Layout (little-endian, sections aligned to 8 bytes):

- Header: magic `HMTT`, format version (u32), section table (id, offset, length), SHA-256 of the body.
- Meta JSON section: feeds, per-date active-service flags, availability and coverage bounds (stage 2).
- Trip-major arrays, sorted by trip then `stop_sequence` (numeric): `svc` u16, `stop` u16, `route` u16, `arr` i32, `dep` i32, `pickup` u8, `dropoff` u8, `trip` u32, plus `tripStart` and `tripLen`.
- Stop-major departure index: `stopOff` u32, `stopRow` u32, `stopDep` i32, ordered by departure with ties in trip-major row order (keeps today's stable sort at `routing.ts:325`).
- String tables for stop ids, trip ids, route ids and names, interned and indexed by id.

The builder must throw, not wrap, if a count exceeds its width (service, stop and route ids are u16; trips are u32). Do not use the prototype's `dep * 2^22 + row` packing; it caps at about 4.19M rows. Sort per stop with an explicit comparator on `(dep, row)`.

Active services: for each date in the feed window the meta section stores the set of service ids active on that date and on the previous day (`routing.ts:144-168` today), so the scan can offset by the previous day without SQL.

Runtime: `plugin.ts` loads the file once (read into one `Buffer`, typed-array views, verify header, version and hash), exposes a reader to `calculateCoverage`, and falls back to rebuilding from `gtfs.sqlite` only in dev (`import/ensure-data.ts`).

## Plan A (fallback)

Key `dateCaches` by `date|includeRail`, load the whole day (`startSeconds` 0, deadline 48 h = 172800 s), filter by window per request, use an LRU of 3–4 entries. About 38 MB per entry, 110 MB for three. Verified identical output in 72 of 72 cases and no scan slowdown. Cost: first request per date and rail setting still pays about 1.3 s, and every restart empties it. Files: `server/src/routing/routing.ts` (key at `:176`, remove window pruning at `:226-240`, eviction at `:329-331`) and `routing.test.ts`. Ship plan A if stage 1 slips or fails Gate P.

## Stages

Each stage ships on its own and passes its checks before the next starts. Follow `.agents/skills/agent-delivery-loop/SKILL.md`: one implementer and one fresh tester per step.

### Gate P: golden parity harness (first, before any store code)

- Add a test utility that runs the current SQL-based `calculateCoverage` and records JSON for a matrix: 3 origins (Gdańsk 54.3440,18.6404; sparse 54.2500,18.6404; Gdynia 54.5189,18.5305) × (08:00/20, 08:00/60, 08:00/90, 23:30/60, 00:10/45, 12:00/30) × `includeTransfers` {true,false} × `includeRail` {true,false}, walk 5, minimum transfer 2, date 2026-10-27, plus one previous-day-offset case and one date with `calendar_dates` exceptions.
- Store results as fixtures against the small fixture DB (`server/src/routing/test-fixtures.test-utils.ts`) for CI, and run the full matrix against the real database locally (script, not CI).
- Check: the harness passes on current code (72 cases identical against itself, and deterministic across two runs).

### Stage 1: typed timetable

1. `server/src/routing/timetable-store.ts`: `buildTimetableStore(db): Buffer`, `loadTimetableStore(buffer)`, reader methods for departures at a stop in `[from, to]` with active-service flags, and trip rows by trip index. Unit tests on the fixture DB: round trip, width overflow throws, bad magic, bad version and bad hash are refused.
2. `server/src/routing/import/setup.ts`: after commit and before publish, write `timetable.bin` into the stage and add it to the rename list. Test in `setup.test.ts`: file exists, loads, row count equals `stop_times` row count.
3. `server/src/routing/routing.ts`: replace `timetable()` and its use in `calculateCoverage` (`:433-438`, `:502`, `:516`, `:532`, `:569`, `:593`, `:662`, `:673`, `:713`) and `routePath` (`:334`) with the reader. Keep the previous-day offset logic, the pickup filter, null-time and non-finite-coordinate skips, and the `route_short_name || route_id`, `stop_name || stop_id` fallbacks. Keep SQLite for stops, routes and availability in this stage. Remove `dateCaches`.
4. `server/src/routing/plugin.ts`: load the store at registration next to the database handle; close on `onClose`.
5. `server/src/routing/import/ensure-data.ts`: also require the store file; in dev, build it from an existing `gtfs.sqlite` if only that is missing.

Checks:

- Gate P matrix is byte-identical (fixtures in CI, full real-data matrix locally).
- `pnpm turbo run typecheck test lint --filter=@ksojecki/transport-heat-map-server`.
- Real server: time `POST /api/coverage` for 20 consecutive requests that change one of `time`, `journeyLimit`, `date`, `includeRail`; none above 250 ms server side except the first after start. Compare with the baseline table.
- Memory: resident heap after load, and RSS under 20 concurrent requests, compared with the current build.
- Load time from a cold file read, measured separately from a warm one.
- Changeset for the server package (`minor`).

### Stage 2: remaining reads move to the store

- Stops grid (`routing.ts:443-476`), route and trip names, availability bounds (`:87-143`) and coverage bounds (`:384-414`) read from the store and its meta section. Availability and coverage bounds are computed at import and stored in the meta JSON.
- `plugin.ts:32-36` no longer opens SQLite. `better-sqlite3` is imported only by `import/setup.ts` and `import/ensure-data.ts`.
- Tests: `routing.test.ts`, `routing-transfer-filter.test.ts` keep the SQLite fixture as builder input and run the real builder. `plugin.test.ts` passes the store path.
- Checks: Gate P again; `/api/availability` and `/api/health` unchanged on the real database; `grep` shows no `better-sqlite3` import in runtime modules.

### Stage 3: image and CI

- `Dockerfile` (`:36-37`, `:41`, `:43-44`): copy `timetable.bin` into the transport-heat-map target and the release target, drop the SQLite file from them. Move `better-sqlite3` and its types to `devDependencies` (`server/package.json:20`, `:26`) only after confirming `pnpm deploy --prod` still carries what the importer needs at image build time. Check whether `libstdc++` (`:24`) can go.
- `scripts/create-smoke-db.mjs` and `.github/workflows/ci.yml:341-349`, `:390-397`: the generator emits a store; the CI health and availability check (`start 2026-10-25`, `end 2026-10-26`) must still pass.
- Docs: `docs/operations/container-images.md`, `README.md` and `AGENTS.md` of the app and server.
- Checks: `podman build` of the target (local rule: Podman, not Docker), run the image, hit `/api/health`, `/api/availability` and `/api/coverage`; record the image size before and after.

### Stage 4 (not planned)

Replacing SQLite as the import engine. Out of scope.

## Risks and mitigations

- Parity: Gate P, run before and after every stage.
- Format growth: header version plus rebuild-on-mismatch (the store is fully derived, no migration).
- Id widths and the row cap: builder throws; documented in the module.
- Debug loss: add `server/scripts/inspect-store.ts` (print header, counts, a stop's departures). Keep `gtfs.sqlite` in the data directory outside the image for inspection.
- Daily release job (`release.yml`, 05:00 UTC): the store adds about 1.5 s to the import; verify the job still passes.
- Memory: store is about 73–80 MB resident, against about 39 MB per cached day today.

## Not yet measured

Docker or Podman image size, cold-disk load, `libstdc++` removal, startup hash cost (estimated 50–100 ms), and `getTravelAvailability` timing. Measure these in the stage that touches them.
