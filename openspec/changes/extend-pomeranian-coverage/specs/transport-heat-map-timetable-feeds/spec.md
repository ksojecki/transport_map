# Spec Delta

## Purpose

Defines which timetable sources the planner uses, which of them are required, and what happens to the published data when a source is missing or out of date.

## ADDED Requirements

### Requirement: Timetable sources

The planner SHALL use the timetables of ZTM Gdańsk, ZKM Gdynia, SKM, POLREGIO, MZK Wejherowo, ZIM Słupsk, Tczew city transport and Bytów city transport, and SHALL credit each of them.

#### Scenario: Local bus in a newly added town

- **WHEN** a user starts next to a served bus stop in Wejherowo, Słupsk, Tczew or Bytów on a day covered by that town's feed
- **THEN** the town's local buses are used in the result

#### Scenario: Unofficial source

- **WHEN** a user reads the source credits
- **THEN** the credits show that the Bytów data is unofficial

### Requirement: Required sources protect the published data

The import SHALL fail and keep the previously published data when ZTM Gdańsk, ZKM Gdynia, SKM or POLREGIO is unavailable, invalid or expired.

#### Scenario: Required source is expired

- **WHEN** the last service date of the SKM feed is before today
- **THEN** the import fails and the previous data stays in place

### Requirement: Optional sources do not block the import

The import SHALL continue without MZK Wejherowo, ZIM Słupsk, Tczew or Bytów when that source is unavailable, invalid or expired, and SHALL log a warning that names the source and the reason. No partial data of a skipped source SHALL be published.

#### Scenario: Download fails

- **WHEN** the Tczew feed cannot be downloaded and all required feeds are valid
- **THEN** the import succeeds without Tczew and logs a warning that names it

#### Scenario: Feed is expired

- **WHEN** the last service date of the Bytów feed is before today
- **THEN** the import succeeds and contains no Bytów stops or trips

#### Scenario: Feed is malformed

- **WHEN** an optional feed lacks a required table or column
- **THEN** the import succeeds and contains no data from that feed

### Requirement: Optional sources do not shorten the date range

The available date range SHALL end at the earliest end date of the required sources only.

#### Scenario: Short optional feed

- **WHEN** the required feeds end on 13 January and the Bytów feed ends on 9 January
- **THEN** users can pick dates up to 13 January

### Requirement: Missing-data warnings are relevant to the start

When a source has no timetable data for the chosen day, the map SHALL name it in a warning. For MZK Wejherowo, ZIM Słupsk, Tczew and Bytów it SHALL do so only when the start is within 15 km of that source's town.

#### Scenario: Start near the local source

- **WHEN** MZK Wejherowo has no data for the chosen day and the start is in Wejherowo
- **THEN** a warning names MZK Wejherowo

#### Scenario: Start far from the local source

- **WHEN** MZK Wejherowo has no data for the chosen day and the start is in Gdańsk
- **THEN** no warning names MZK Wejherowo

#### Scenario: Required source

- **WHEN** ZKM Gdynia has no data for the chosen day and the start is in Słupsk
- **THEN** a warning names ZKM Gdynia
