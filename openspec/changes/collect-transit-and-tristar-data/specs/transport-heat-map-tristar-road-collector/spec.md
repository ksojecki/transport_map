# Spec Delta

## Purpose

Collects TRISTAR road traffic, road messages, and weather station observations as a standalone dataset separate from GTFS-RT transit feeds so road conditions can be analyzed independently or correlated later without coupling to transit ingestion.

## ADDED Requirements

### Requirement: Collect TRISTAR road data as an independent source

The collector SHALL run TRISTAR road ingestion through its own source adapter and schedule, writing into dedicated TRISTAR tables that have no foreign-key dependency on GTFS-RT tables.

#### Scenario: TRISTAR road poll succeeds

- **WHEN** the TRISTAR polling interval fires (default 5 minutes)
- **THEN** the collector fetches traffic intensities, active road messages, and weather station readings from the TRISTAR REST endpoints and stores timestamped snapshots in TRISTAR-specific tables

#### Scenario: TRISTAR source is disabled or unreachable

- **WHEN** the TRISTAR source is disabled by configuration or its upstream API fails
- **THEN** GTFS-RT `tripUpdates` collection continues unaffected and the failure is recorded only under the TRISTAR source status

### Requirement: Refresh TRISTAR static reference geometry periodically

The collector SHALL refresh TRISTAR reference metadata (road segments and weather station coordinates) on startup and on a daily schedule, upserting by upstream segment or station ID.

#### Scenario: Startup reference sync

- **WHEN** the collector starts with the TRISTAR source enabled
- **THEN** it downloads and upserts `road_segments` and `weather_stations` metadata before or alongside the first measurement poll

### Requirement: Retain TRISTAR observations within a bounded window

The collector SHALL prune raw TRISTAR measurement snapshots older than a configurable retention window (default 90 days).

#### Scenario: TRISTAR retention job runs

- **WHEN** the scheduled retention job runs
- **THEN** raw TRISTAR traffic intensity, message, and weather rows older than the retention window are deleted while reference metadata remains intact
