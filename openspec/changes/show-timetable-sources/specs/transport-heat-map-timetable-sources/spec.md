# Spec Delta

## Purpose

Defines what the app tells users about each timetable source: where it applies, which dates it covers, how reliable it is and which carriers are missing.

## ADDED Requirements

### Requirement: Source list

The app SHALL provide a page, in English and Polish, that lists every timetable source with its name, a link, the area it serves, whether it is official, the first and last date available in the app, and the number of stops.

#### Scenario: Available source

- **WHEN** a user opens the page and the data contains MZK Wejherowo
- **THEN** its row shows the first and last date and the number of stops from the current data

#### Scenario: Unofficial source

- **WHEN** a user reads the Tczew or Bytów row
- **THEN** the row says that the data is unofficial

### Requirement: Dates match the planner

The dates shown for a source SHALL be the dates for which the planner holds that source's services.

#### Scenario: Source published further ahead

- **WHEN** a carrier publishes a timetable to 31 December and the planner's data ends on 13 January
- **THEN** the page shows 13 January as the last date

### Requirement: Missing source

The page SHALL show a known source that is absent from the current data as temporarily unavailable, without dates.

#### Scenario: Skipped during import

- **WHEN** the last import skipped Bytów
- **THEN** its row says that it is temporarily unavailable

#### Scenario: Source data cannot be loaded

- **WHEN** the request for dates fails
- **THEN** the page still lists the sources and says that the dates could not be loaded

### Requirement: Carriers that are not included

The page SHALL name the known carriers that are missing and say that places served only by them can look unreachable.

#### Scenario: Looking for a county carrier

- **WHEN** a user looks for PKS Gdynia
- **THEN** the page lists it among the carriers that are not included

### Requirement: Page address

The page SHALL be available at `/sources` and linked from the map credits and the landing page.

#### Scenario: Opening from the map

- **WHEN** a user follows the sources link in the map credits
- **THEN** the sources page opens
