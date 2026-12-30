# Spec Delta

## Purpose

Exports compact historical delay profiles from collected GTFS-RT `tripUpdates` data and optionally applies them during coverage computation so users can compare scheduled timetables against observed typical or pessimistic travel times while keeping the web server stateless.

## ADDED Requirements

### Requirement: Export compact historical delay profiles

The batch exporter SHALL aggregate collected `tripUpdates` observations into a versioned, checksummed binary artifact (`observed-delays.bin`) keyed by `(provider, route_id, stop_id, day_type, time_bucket)` with `sampleCount`, `p50DelaySec`, `p85DelaySec`, and `cancelRate`.

#### Scenario: Sufficient samples exist for a bucket

- **WHEN** the exporter aggregates observations over a lookback window (default 28 days) and a bucket meets the minimum sample threshold
- **THEN** the bucket is written to `observed-delays.bin` with its median (`p50`) and 85th-percentile (`p85`) delay in seconds and cancellation rate

#### Scenario: Sparse bucket below minimum sample count

- **WHEN** a `(provider, route_id, stop_id, day_type, time_bucket)` has fewer observations than the minimum sample threshold
- **THEN** the exporter omits that bucket so runtime computation falls back cleanly to scheduled times

### Requirement: Keep observed delay profiles optional at server startup

The `transport-heat-map` server SHALL start and serve scheduled coverage normally when `observed-delays.bin` is absent, corrupt, or disabled.

#### Scenario: Server starts without observed-delays.bin

- **WHEN** `observed-delays.bin` is not present in the data directory
- **THEN** the server logs that observed timing is unavailable, serves all routes using static GTFS, and reports observed timing as unavailable to clients

### Requirement: Support optional timingMode in coverage requests

`POST /api/coverage` SHALL accept an optional `timingMode` field (`'scheduled' | 'typical' | 'pessimistic'`, defaulting to `'scheduled'`) and return per-provider timing metadata indicating whether observed adjustments were applied.

#### Scenario: Request uses default or scheduled mode

- **WHEN** a client omits `timingMode` or passes `'scheduled'`
- **THEN** the server computes coverage strictly from `timetable.bin` with identical results to static GTFS routing

#### Scenario: Request uses typical or pessimistic mode with profiles loaded

- **WHEN** a client passes `timingMode: 'typical'` (`p50`) or `'pessimistic'` (`p85`) and `observed-delays.bin` is loaded
- **THEN** the server adjusts stop departures and arrivals for covered providers while preserving non-decreasing times along each trip, falls back to scheduled times for providers without profiles, and reports per-provider timing status in the response

#### Scenario: Request asks for observed timing when no profile is loaded

- **WHEN** a client passes `'typical'` or `'pessimistic'` and the server has no `observed-delays.bin` loaded
- **THEN** the server falls back to scheduled computation and marks all providers as `scheduled` in the response metadata

### Requirement: Conditionally expose timing mode in the web UI

The web application SHALL show a timing-mode control (Scheduled / Typical / Pessimistic) only when the server advertises loaded observed profiles, and SHALL clearly indicate which providers use scheduled fallback.

#### Scenario: Observed profiles are not loaded

- **WHEN** the server reports that observed timing profiles are unavailable
- **THEN** the map UI renders without the timing-mode selector
