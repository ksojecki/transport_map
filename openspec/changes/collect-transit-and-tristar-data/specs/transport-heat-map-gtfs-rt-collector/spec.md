# Spec Delta

## Purpose

Continuously collects, deduplicates, and retains GTFS-RT `tripUpdates` delay observations from Tricity transit feeds into PostgreSQL so historical punctuality can be analyzed and optionally used in coverage computation.

## ADDED Requirements

### Requirement: Poll GTFS-RT tripUpdates feeds on a schedule

The collector SHALL poll each configured GTFS-RT `tripUpdates` feed on a configurable interval (default 60 seconds) without coupling to the web server process.

#### Scenario: Successful poll of Gdańsk and Gdynia feeds

- **WHEN** a polling tick runs for ZTM Gdańsk and ZKM Gdynia `tripUpdates`
- **THEN** the collector fetches each protobuf feed with an HTTP timeout, parses every `TripUpdate` entity, and writes valid stop-time delay observations to PostgreSQL

#### Scenario: Single feed fails during a tick

- **WHEN** one configured feed returns an HTTP error, times out, or produces invalid protobuf bytes
- **THEN** the collector logs the error, records a failed poll metric for that provider, and continues polling all other configured feeds

### Requirement: Deduplicate stop-level delay observations

The collector SHALL upsert observations by `(provider, service_date, trip_id, stop_id, stop_sequence)` so repeated polls of the same trip stop update the latest observed delay instead of storing duplicate rows.

#### Scenario: Repeated polls for an active trip

- **WHEN** two consecutive polls report updated arrival or departure delays for the same `(provider, service_date, trip_id, stop_id, stop_sequence)`
- **THEN** PostgreSQL stores one row per stop visit with the latest observed delay, `first_seen_at`, `last_seen_at`, and observation count

#### Scenario: Cancelled or skipped stop update

- **WHEN** a `TripUpdate` marks a trip as `CANCELED` or a stop-time update as `SKIPPED`
- **THEN** the collector records the schedule relationship alongside the observation so cancellation rates can be measured

### Requirement: Enforce raw observation retention

The collector SHALL periodically prune raw `tripUpdates` observations older than a configurable retention window (default 90 days) while preserving aggregated summary tables.

#### Scenario: Retention cleanup runs

- **WHEN** the scheduled retention job executes
- **THEN** rows in the raw `trip_updates` table older than the configured retention period are deleted in bounded batches without locking active writes

### Requirement: Expose collector health and ingestion metrics

The collector SHALL expose a lightweight HTTP health endpoint and emit structured logs and OpenTelemetry metrics for poll status, parsed entities, and storage latency per provider.

#### Scenario: Collector is healthy

- **WHEN** a probe requests `GET /health` and the database connection is reachable
- **THEN** the collector responds with HTTP 200 and per-source last-success timestamps
