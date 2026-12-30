# Tasks

## 1. Release Setup and Collector Package Scaffold

- [x] 1.1 Add a minor changeset (`pnpm changeset`) for `server`, `web`, `shared`, and `@ksojecki/transport-heat-map-collector`; verify the `.changeset/*.md` file lists all affected packages.
- [x] 1.2 Add `collector/` (`@ksojecki/transport-heat-map-collector`) to `pnpm-workspace.yaml` with TypeScript, Vitest, PostgreSQL (`pg`), and GTFS-RT protobuf dependencies; verify `pnpm install --frozen-lockfile` and `pnpm --filter=@ksojecki/transport-heat-map-collector run typecheck` succeed.
- [x] 1.3 Add startup SQL migrations and PostgreSQL connection setup in `collector/src/storage/` creating the `gtfs_rt_*` and separate `tristar_*` tables; verify idempotent migration tests pass against a test database or pg-mem/mocked runner.

## 2. GTFS-RT `tripUpdates` Collector (Phase 1 — Primary Source)

- [x] 2.1 Implement the GTFS-RT `tripUpdates` source adapter in `collector/src/sources/gtfs-rt/` for ZTM Gdańsk and ZKM Gdynia with per-feed timeouts, protobuf parsing, and `(provider, service_date, trip_id, stop_id, stop_sequence)` upsert deduplication; verify unit tests cover valid updates, duplicate polls, `CANCELED`/`SKIPPED` relationships, and single-feed failure isolation.
- [x] 2.2 Implement the scheduled polling loop, 90-day raw retention pruning, `GET /health` endpoint, and OpenTelemetry poll/storage metrics in `collector/src/main.ts` and `collector/src/health.ts`; verify unit tests cover health status and retention SQL batches.

## 3. TRISTAR Road Collector (Phase 1 — Separate Source)

- [x] 3.1 Implement the independent TRISTAR road source adapter in `collector/src/sources/tristar/` for `road_segments`, `weather_stations` (daily reference sync), `traffic_intensities`, and `messages` (5-minute snapshots) writing exclusively to `tristar_*` tables; verify unit tests cover reference upserts, snapshot inserts, and disable/failure isolation from GTFS-RT polling.
- [x] 3.2 Add 90-day retention pruning for `tristar_*` measurement tables while keeping reference tables intact; verify retention unit tests pass.
- [x] 3.3 Document collector configuration, database tables, and local run commands in `docs/data-collector.md` and `README.md`; verify documented env vars match `collector/src/` config parsing.

## 4. Container Image and Release Pipeline

- [x] 4.1 Add the `transport-data-collector` target to `Dockerfile` and publish `ghcr.io/ksojecki/transport_map/transport-data-collector:<version>` in `.github/workflows/release.yml`; verify `docker build --target transport-data-collector .` succeeds locally or in CI.

## 5. Observed Delay Profile Exporter (Phase 2/3 — Optional Computation Input)

- [x] 5.1 Implement the batch exporter in `collector/src/export/` to aggregate `gtfs_rt_trip_updates` into `observed-delays.bin` (`'HMOD'` header, SHA-256 checksum, `(provider, route_id, stop_id, day_type, time_bucket)` lookup with `p50`, `p85`, `cancelRate`, `sampleCount`) skipping sparse buckets; verify round-trip serialization/deserialization unit tests pass.

## 6. Optional Computation and UI Integration (`shared`, `server`, `web`)

- [x] 6.1 Extend `CoverageRequestSchema` and `CoverageResponseSchema` in `shared/src/coverage.dto.ts` with optional `timingMode` (`'scheduled' | 'typical' | 'pessimistic'`, default `'scheduled'`) and per-provider `timing` metadata; verify `shared` schema tests pass.
- [x] 6.2 Load optional `observed-delays.bin` in `server/src/routing/api/plugin.ts` (graceful no-op when absent or invalid) and apply monotonic delay adjustments in `server/src/routing/coverage/schedule.ts` and `search.ts` with static fallback for uncovered providers; verify coverage unit tests cover absent profiles, `scheduled` identity, `typical`/`pessimistic` adjustments, monotonicity, and mixed-provider fallback.
- [x] 6.3 Add an optional timing-mode selector and provider fallback note in `web/src/map/` using `@ksojecki/purpose-ui` components, rendered only when the server advertises observed timing support, with Polish and English translations; verify component tests pass and capture a UI screenshot using synthetic data showing both the hidden state and the enabled timing-mode state.

## 7. Final Verification

- [x] 7.1 Run `pnpm run format:check`, `pnpm run lint`, and `pnpm exec turbo run build test typecheck` and confirm all checks pass with zero errors.
