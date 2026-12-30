# Proposal

## Why

`transport-heat-map` currently computes public-transport reach purely from static GTFS timetables, which assume every bus, tram, and train departs and arrives on time. Collecting real-world transit delays (GTFS-RT `tripUpdates`) and Tricity road conditions (TRISTAR) as independent datasets lets us measure actual reliability first and optionally feed historical delay profiles into heatmap computation without breaking the stateless 256 MB Cloud Run runtime.

## What Changes

- Add a standalone `collector` package (`@ksojecki/transport-heat-map-collector`) and container image target (`transport-data-collector`) that runs outside the web server and writes observations to PostgreSQL.
- Implement a GTFS-RT `tripUpdates` source adapter starting with ZTM Gdańsk (`ckan2.multimediagdansk.pl/gtfs-rt?feed=tripUpdates`) and ZKM Gdynia (`api.zdiz.gdynia.pl/pt/gdynia-gtfs-rt-tripUpdates`), deduplicating stop-level delay observations per `(provider, service_date, trip_id, stop_id)` and tracking feed health and GTFS match rates.
- Implement a separate TRISTAR road-data source adapter collecting road segments, traffic intensities, road messages, and weather station readings (`api.zdiz.gdynia.pl/ri/rest/...`) into isolated tables, completely independent of transit `tripUpdates`.
- Add a batch exporter that summarizes collected `tripUpdates` history into an optional, compact binary profile artifact (`observed-delays.bin`) keyed by `(provider, route_id, stop_id, day_type, time_bucket)` with `p50` and `p85` delay seconds, cancellation rate, and sample count.
- Add optional computation support in `shared`, `server`, and `web`: `CoverageRequestSchema` accepts an optional `timingMode` (`'scheduled' | 'typical' | 'pessimistic'`, defaulting to `'scheduled'`). When `observed-delays.bin` is absent, the server runs identically on static GTFS and the UI hides the timing-mode selector. Providers without observed data fall back to scheduled times.
- Publish the `transport-data-collector` container image from the release workflow alongside `transport-heat-map`, and allow `heat-map-data.yml` to include `observed-delays.bin` when supplied.

Not included: live per-request GTFS-RT fetching in the web server, map-matching raw GPS positions, or merging TRISTAR road congestion directly into transit routing before historical analysis proves predictive value.

The change ships: a changeset with a minor bump for `server`, `web`, `shared`, and the new `collector` package.

## Capabilities

### New Capabilities

- `transport-heat-map-gtfs-rt-collector`: continuous polling, deduplication, storage, retention, and health reporting for GTFS-RT `tripUpdates` feeds.
- `transport-heat-map-tristar-road-collector`: independent collection, storage, and retention of TRISTAR road traffic, messages, and weather observations as a separate source.
- `transport-heat-map-observed-timing`: exporting historical delay profiles into a compact artifact and optionally applying them in coverage calculation and the map UI.

### Modified Capabilities

None.

## Impact

- Workspace: new package `collector/` (`@ksojecki/transport-heat-map-collector`) in `pnpm-workspace.yaml`, `Dockerfile` target `transport-data-collector`, and `.github/workflows/release.yml` image publish step.
- Shared: optional `timingMode` on `CoverageRequestSchema` and provider timing metadata on `CoverageResponseSchema` (`shared/src/coverage.dto.ts`).
- Server: optional loader for `observed-delays.bin` in `server/src/routing/api/plugin.ts`, optional delay adjustment in `server/src/routing/coverage/schedule.ts` and `search.ts`.
- Web: optional timing-mode selector shown only when the server advertises observed timing support, plus per-provider data mode note.
- Runtime budget: `transport-heat-map` stays stateless and within its 256 MB memory limit (`--max-old-space-size=96`); all continuous polling and PostgreSQL storage run in the separate collector deployment.
