# Transport Data Collector

`@ksojecki/transport-heat-map-collector` (`collector/`) is a standalone worker that continuously collects Tricity GTFS-RT `tripUpdates` and TRISTAR road observations into PostgreSQL, completely decoupled from the stateless `transport-heat-map` Cloud Run server.

## Data Sources

1. **GTFS-RT `tripUpdates` (primary transit source)**
   - ZTM Gdańsk (`gdansk`): `https://ckan2.multimediagdansk.pl/gtfs-rt?feed=tripUpdates`
   - ZKM Gdynia (`gdynia`): `https://api.zdiz.gdynia.pl/pt/gdynia-gtfs-rt-tripUpdates`
   - Polled every 60 seconds by default. Observations are deduplicated via upsert on `(provider, service_date, trip_id, stop_id, stop_sequence)`.
   - The feeds omit `routeId` and (Gdańsk) `startDate`, so the route and the Gdańsk service date are read from the trip id (`<route><YYYYMMDD><HHMM>_…` for Gdańsk, `<routeId>_…` for Gdynia); night-line trips may carry the next calendar day in their id.

2. **TRISTAR road data (independent source)**
   - Reference geometry (`road_segments`, `weather_stations`): synced on startup and daily.
   - Measurements (`traffic_intensities`, `messages`, `weather_stations_data` readings): appended every 5 minutes.
   - Average road speeds (`traffic_speeds`): collected in the same 5-minute poll for every segment in the feed (Gdynia, Sopot and Gdańsk; the feed has no city field). A row is written only when a segment's speed differs from its latest stored speed. A missing row therefore means "unchanged", or that the collector was down (check that `tristar_traffic_intensities` has rows for that time). After retention prunes a segment's last row, the next poll writes that segment again. Some segments always report the same constant value, apparently a default rather than a measurement. On 2027-01-01 every Sopot segment did so, and the server leaves such segments out. Gdańsk publishes no traffic flow.
   - Stored in isolated `tristar_*` tables with no foreign-key dependency on `gtfs_rt_*`. Can be disabled with `TRISTAR_ENABLED=false`.

## PostgreSQL Tables

Migrations run automatically and idempotently on startup (`collector/src/storage/migrations.ts`):

- `gtfs_rt_trip_updates`: deduplicated stop-level delay observations (`provider`, `service_date`, `trip_id`, `stop_id`, `stop_sequence`, `route_id`, `arrival_delay_sec`, `departure_delay_sec`, `schedule_relationship`, `first_seen_at`, `last_seen_at`, `observation_count`).
- `gtfs_rt_poll_runs`: per-provider poll audit log (`provider`, `polled_at`, `http_status`, `entity_count`, `observation_count`, `duration_ms`, `status`, `error_message`).
- `tristar_road_segments`, `tristar_weather_stations`: static reference metadata (never pruned by retention).
- `tristar_traffic_intensities`, `tristar_road_messages`, `tristar_weather_readings`: timestamped measurement snapshots (pruned by retention).
- `tristar_traffic_speeds`: change-only average speeds (`observed_at`, `segment_id`, `speed` rounded to one decimal; pruned by retention).

Raw observations in `gtfs_rt_trip_updates`, `gtfs_rt_poll_runs`, and `tristar_*` measurement tables are pruned in bounded batches after `RETENTION_DAYS` (default `90`). Trip updates are pruned by `service_date`; `last_seen_at` is deliberately not indexed, because every poll updates it and the index grew to twice the size of the table.

## Environment Variables

| Variable                        | Default                              | Description                                                                   |
| ------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------- |
| `DATABASE_URL`                  | _(required)_                         | PostgreSQL connection URI                                                     |
| `COLLECTOR_HOST`                | `0.0.0.0`                            | Health HTTP server bind host                                                  |
| `COLLECTOR_PORT`                | `3400`                               | Health HTTP server port (`GET /health`)                                       |
| `LOG_LEVEL`                     | `info`                               | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`) |
| `GTFS_RT_POLL_INTERVAL_MS`      | `60000`                              | GTFS-RT polling interval in milliseconds                                      |
| `GTFS_RT_TIMEOUT_MS`            | `15000`                              | Per-feed HTTP fetch timeout in milliseconds                                   |
| `GTFS_RT_GDANSK_URL`            | ZTM Gdańsk feed URL                  | Override ZTM Gdańsk `tripUpdates` protobuf URL                                |
| `GTFS_RT_GDYNIA_URL`            | ZKM Gdynia feed URL                  | Override ZKM Gdynia `tripUpdates` protobuf URL                                |
| `TRISTAR_ENABLED`               | `true`                               | Set `false` to disable TRISTAR road collection                                |
| `TRISTAR_BASE_URL`              | `https://api.zdiz.gdynia.pl/ri/rest` | TRISTAR REST base URL                                                         |
| `TRISTAR_POLL_INTERVAL_MS`      | `300000`                             | TRISTAR measurement poll interval (5 min)                                     |
| `TRISTAR_REFERENCE_INTERVAL_MS` | `86400000`                           | TRISTAR reference sync interval (24 h)                                        |
| `TRISTAR_TIMEOUT_MS`            | `15000`                              | TRISTAR HTTP fetch timeout in milliseconds                                    |
| `RETENTION_DAYS`                | `90`                                 | Days to keep raw observations and measurement snapshots                       |
| `RETENTION_INTERVAL_MS`         | `86400000`                           | Retention job interval (24 h)                                                 |
| `RETENTION_BATCH_SIZE`          | `5000`                               | Maximum rows deleted per retention SQL batch                                  |
| `OTEL_EXPORTER_OTLP_ENDPOINT`   | _(unset)_                            | Optional OTLP HTTP endpoint for OpenTelemetry metrics                         |
| `OTEL_SERVICE_NAME`             | `transport-data-collector`           | OpenTelemetry service name                                                    |

## Local Commands

```sh
DATABASE_URL="postgres://user:pass@localhost:5432/transport_data" \
  pnpm --filter=@ksojecki/transport-heat-map-collector run dev

# Export historical delay profiles to data/observed-delays.bin
DATABASE_URL="postgres://user:pass@localhost:5432/transport_data" \
  pnpm --filter=@ksojecki/transport-heat-map-collector run export:delays -- --output ../data/observed-delays.bin
```

The export files Polish public holidays under `sunday`, the same as Sundays; Saturdays stay `saturday`.

## Enabling Observed Timing on the Server

Observed timing is hidden behind the `OBSERVED_TIMING_ENABLED` feature flag (disabled by default). Once `data/observed-delays.bin` is exported and ready, set `OBSERVED_TIMING_ENABLED=true` on the `transport-heat-map` server to load the profile and show the timing-mode selector in the UI.

## Enabling Live Traffic on the Server (staging only)

`GET /api/live-traffic` serves current TRISTAR road intensities, road speeds and transit delays read from this database. A speed's usual value is the 85th percentile of the last 14 days; segments with a constant speed, or one that only switches between preset values, are left out, and so are roads whose speed has not changed for 2 hours (no longer in the feed, or a frozen sensor). When a road has both a usable intensity and a speed, the map colours it by intensity and lists the speed in the tooltip. It is behind the `LIVE_TRAFFIC_ENABLED` flag (disabled by default; with the flag off the route returns 404 and no database pool is created). Set `LIVE_TRAFFIC_ENABLED=true` together with `DATABASE_URL` on the staging `transport-heat-map` server only; startup fails if the flag is on without `DATABASE_URL`. The public Cloud Run service never sets it. The database user only needs read access: the server opens its connections read only.

## Health Endpoint

`GET /health` returns HTTP `200` when PostgreSQL responds to `SELECT 1` (HTTP `503` otherwise) with per-source `lastSuccessAt`, `lastErrorAt`, and `lastError` timestamps.
