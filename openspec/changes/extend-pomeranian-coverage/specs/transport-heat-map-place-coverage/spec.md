# Spec Delta

## Purpose

Defines how the app summarises reach per place, so that users see how much of their own town and of other towns they can get to within the chosen time.

## ADDED Requirements

### Requirement: Own place comes first

The result summary SHALL show the place where the user starts as its first row, with the reachable area in km² and its share of that place's area. The place is the town that contains the starting point, or the gmina without its towns when the point is outside every town.

#### Scenario: Start in a town

- **WHEN** a result is shown for an address in Słupsk
- **THEN** the first row is Słupsk, also when another town has a larger reachable area

#### Scenario: Start in a village

- **WHEN** a result is shown for an address in a village in gmina Bytów
- **THEN** the first row is gmina Bytów, and the town of Bytów is a separate row if it is reached

#### Scenario: No stops nearby

- **WHEN** no stop is within walking time of the starting point
- **THEN** the summary shows only the own place, with 0 km²

### Requirement: Reached towns are listed

The summary SHALL list every other town in the voivodeship that contains at least one stop reachable within the chosen time and settings. Rows SHALL be sorted by reachable km², largest first.

#### Scenario: Two of four towns are reachable

- **WHEN** a user starts in one town and can reach stops in two of the other towns within the chosen time
- **THEN** the summary shows the own town first and then those two towns by reachable km², and does not list the others

#### Scenario: No other town is reachable

- **WHEN** no stop in another town can be reached
- **THEN** the summary shows only the own place

#### Scenario: Neighbouring town touched by a walking circle

- **WHEN** a walking circle crosses the boundary of a town in which no stop is reachable
- **THEN** that town is not listed

#### Scenario: Journey limit changes

- **WHEN** the user changes the maximum travel time
- **THEN** the listed towns and their figures follow the new limit

### Requirement: Area is counted inside each place

The reachable area of a place SHALL count each point once and only within that place's boundary. The sea SHALL NOT count, neither in the reachable area nor in the place's total area.

#### Scenario: Walking circle over the sea

- **WHEN** a walking circle at a stop near the beach in Gdynia covers part of the Gulf
- **THEN** only the land part counts, and the share is a share of the town's land area

#### Scenario: Reach crosses a boundary

- **WHEN** a walking circle covers land in both Gdańsk and Sopot and both are listed
- **THEN** each town's figure includes only the part inside that town

### Requirement: Tricity comparison

The summary SHALL compare the result with the Tricity average and best district only when the starting point is in Gdańsk, Gdynia or Sopot and a benchmark exists for the chosen settings.

#### Scenario: Start outside the Tricity

- **WHEN** a result is shown for an address in Tczew
- **THEN** no comparison with the Tricity is shown
