# Design

## Context

`transport-heat-map` serves `/api/coverage` from a stateless Cloud Run container with a 256 MB memory limit (`NODE_OPTIONS=--max-old-space-size=96`) and a single-request execution gate. All timetable data comes from a prebuilt binary file (`data/timetable.bin`, ~9.6 MB) produced by `heat-map-data.yml` and baked into `transport-heat-map-data`. See `proposal.md` for motivation.

Live Tricity endpoints verified for Phase 1:

- **GTFS-RT `tripUpdates` (transit):**
  - ZTM Gdańsk: `https://ckan2.multimediagdansk.pl/gtfs-rt?feed=tripUpdates` (protobuf, GTFS-RT 2.0)
  - ZKM Gdynia: `https://api.zdiz.gdynia.pl/pt/gdynia-gtfs-rt-tripUpdates` (protobuf, GTFS-RT 2.0)
- **TRISTAR road data (separate source):**
  - Reference geometry: `https://api.zdiz.gdynia.pl/ri/rest/road_segments`, `https://api.zdiz.gdynia.pl/ri/rest/weather_stations`
  - Measurements: `https://api.zdiz.gdynia.pl/ri/rest/traffic_intensities`, `https://api.zdiz.gdynia.pl/ri/rest/messages`

## Goals / Non-Goals

**Goals:**

- Collect GTFS-RT `tripUpdates` and TRISTAR road data continuously in a standalone worker backed by PostgreSQL, with zero coupling to the Cloud Run web runtime.
- Keep TRISTAR road data isolated as a separate source (own adapter, schedule, and schema tables) so it never blocks or complicates transit ingestion.
- Make heatmap computation usage strictly optional: the collector delivers analytical value on its own, and `transport-heat-map` can opt into historical delay profiles via a compact, immutable `observed-delays.bin` artifact.
- Preserve the 256 MB runtime memory ceiling and static-GTFS fallback for providers without observed profiles (SKM, POLREGIO, and future regional feeds).

**Non-Goals:**

- Fetching live GTFS-RT inside `/api/coverage` requests.
- Map-matching raw `vehiclePositions` GPS coordinates when `tripUpdates` already provides stop-level delays.
- Blending TRISTAR road intensity directly into transit routing before historical correlation analysis justifies it.

## Decisions

### 1. Workspace package layout (`collector/`)

Add a fourth pnpm workspace package `collector/` (`@ksojecki/transport-heat-map-collector`) alongside `server/`, `web/`, and `shared/`.

- Internal layout: `collector/src/sources/gtfs-rt/`, `collector/src/sources/tristar/`, `collector/src/storage/`, `collector/src/export/`, `collector/src/health.ts`, `collector/src/main.ts` (avoiding generic folder names).
- **Alternative considered:** Putting collector scripts inside `server/src/routing/`. Rejected because `server` is deployed to Cloud Run with a strict dependency/memory footprint and does not need `pg` or protobuf decoding at runtime.

### 2. PostgreSQL schema with separate source namespaces

Use PostgreSQL with two independent logical table groups managed by idempotent SQL migrations at startup:

- **Transit (`gtfs_rt_*`):**
  - `gtfs_rt_trip_updates`: keyed by `(provider, service_date, trip_id, stop_id, stop_sequence)` with `route_id`, `arrival_delay_sec`, `departure_delay_sec`, `schedule_relationship`, `first_seen_at`, `last_seen_at`, `observation_count`. Upsert keeps storage bounded (~50–150k rows/day across Gdańsk + Gdynia instead of millions of redundant polling snapshots).
  - `gtfs_rt_poll_runs`: per-provider poll timestamp, HTTP status, entity count, duration, and error summary for health and reliability monitoring.
- **TRISTAR road (`tristar_*`, completely separate):**
  - `tristar_road_segments`, `tristar_weather_stations`: static reference geometry upserted daily.
  - `tristar_traffic_intensities`, `tristar_road_messages`, `tristar_weather_readings`: append-only timestamped snapshots with 90-day retention.
- **Alternative considered:** Single unified observations table or SQLite on disk. Rejected because SQLite complicates concurrent read/export analytics and a unified table couples unrelated schemas.

### 3. Compact derived artifact (`observed-delays.bin`) for optional computation

Rather than letting `server` query PostgreSQL, add a CLI exporter (`collector/src/export/`) that computes percentiles (`PERCENTILE_CONT(0.5)` and `PERCENTILE_CONT(0.85)`) over a configurable lookback window (default 28 days) grouped by `(provider, route_id, stop_id, day_type, time_bucket)` (30-minute buckets; `workday | saturday | sunday`) where `sample_count >= minSamples` (default 10).

- Binary format mirrors `timetable.bin` conventions: little-endian header with magic `'HMOD'`, format version, SHA-256 checksum, string table, and typed-array lookup tables (~1–3 MB).
- `server/src/routing/api/plugin.ts` loads `observed-delays.bin` optionally at startup (just like `access-benchmarks.json`). If absent or invalid, the server starts normally with observed timing disabled.
- **Alternative considered:** Embedding delay profiles inside `timetable.bin` (v5). Rejected because `timetable.bin` rebuilds from public GTFS feeds in GitHub Actions without needing access to the private collector database; keeping `observed-delays.bin` separate preserves clean build boundaries.

### 4. Delay application in coverage search

When `timingMode` is `'typical'` (`p50`) or `'pessimistic'` (`p85`) and profiles are loaded:

- `schedule.ts` wraps `departureAt` and `arrivalAt` with a per-stop delay lookup `(provider, route, stop, dayType, timeBucket)`.
- To prevent non-monotonic stop times along a trip (where a stop has a smaller delay bucket than the preceding stop), effective arrival/departure times are clamped so `adjusted[i] >= adjusted[i - 1]`.
- `CoverageResponseSchema` adds `timing: { mode, available, providers: Array<{ provider, mode: 'observed' | 'scheduled' }> }` so the UI can explain partial coverage transparently.

### 5. Container image and release flow

- Add a `transport-data-collector` stage in `Dockerfile` (Node 26 Alpine, non-root `app` user, no static web files or GTFS data).
- Extend `.github/workflows/release.yml` to build and publish `ghcr.io/ksojecki/transport_map/transport-data-collector:<version>` on the same versioned Changesets release cadence as `transport-heat-map`.

## Risks / Trade-offs

- **GTFS-RT `trip_id` / `route_id` drift vs static GTFS** → Key `observed-delays.bin` by `(provider, route_id, stop_id, day_type, time_bucket)` instead of ephemeral `trip_id`, and log GTFS match rates in Phase 2 before enabling computation.
- **Upstream feed schema or URL changes (Gdańsk/Gdynia/TRISTAR)** → Isolate each upstream behind its own adapter with strict Zod/protobuf validation and per-source circuit breaking so one broken feed never stops the others.
- **Memory overhead in Cloud Run 256 MB container** → Keep `observed-delays.bin` as a typed-array view (<3 MB) with zero per-request allocations for lookup; benchmark peak cgroup RSS before enabling by default.
- **Database growth on homelab PVC** → Deduplicate `gtfs_rt_trip_updates` by `(provider, service_date, trip_id, stop_id, stop_sequence)` and run batched 90-day retention pruning daily.

## Migration Plan

1. **Phase 1 (Collection only):** Ship `collector` package and `transport-data-collector` image; deploy to k3s and collect `tripUpdates` + TRISTAR data for 2–4 weeks. `transport-heat-map` behavior is unchanged.
2. **Phase 2 (Analysis gate):** Inspect match rates, delay distributions, and coverage impact on real data; decide whether to enable `observed-delays.bin` in production.
3. **Phase 3 (Optional computation):** Run exporter, attach `observed-delays.bin` to the data image when ready, and expose the opt-in `timingMode` toggle in the UI. Rollback is immediate by removing `observed-delays.bin` from the data directory.
