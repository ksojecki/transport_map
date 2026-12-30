# Spec Delta

## Purpose

Defines the geographic area in which users can search for an address, start a journey and see reachable places, and how the app states the limits of that area.

## ADDED Requirements

### Requirement: Whole voivodeship is available

The app SHALL let users pan to, search for and start from any place in the Pomeranian voivodeship, and SHALL draw the base map there.

#### Scenario: Address in the west of the region

- **WHEN** a user searches for an existing street address in Słupsk, Ustka or Miastko
- **THEN** the address is suggested and can be used as the starting point

#### Scenario: Address in the south of the region

- **WHEN** a user searches for an existing street address in Chojnice, Człuchów or Kwidzyn
- **THEN** the map moves to that address and shows the base map around it

### Requirement: Regional trains cover the whole region

The planner SHALL include POLREGIO stops across the whole coverage region.

#### Scenario: Station more than 100 km from Gdańsk

- **WHEN** a user starts next to the Chojnice station on a day with POLREGIO service and trains are enabled
- **THEN** POLREGIO departures from that station are used

### Requirement: Limits are stated

The app SHALL state, in English and Polish, that it covers the Pomeranian voivodeship and that most PKS and county buses are missing.

#### Scenario: Reading the limits

- **WHEN** a user reads the limits section of the landing page
- **THEN** it names the covered region and says that a place served only by missing carriers can look unreachable

#### Scenario: Address not found

- **WHEN** an address search has no result
- **THEN** the message refers to the Pomeranian voivodeship
