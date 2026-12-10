# transport-heat-map-landing Specification

## Purpose

TBD - created by archiving change unslop-transport-heat-map-landing. Update Purpose after archive.

## Requirements

### Requirement: Landing page uses purpose-ui components

The landing page SHALL build its hero, example, data credits and legend from `@ksojecki/purpose-ui` components. It SHALL NOT use hand-written daisyUI classes or a local component that repeats a shared pattern.

#### Scenario: Hero block

- **WHEN** the landing page renders its hero
- **THEN** the hero is rendered by the `Hero` component

#### Scenario: Example and credits

- **WHEN** the landing page renders the example and the data credits
- **THEN** the example is a `Card` with `as="article"` and the credits are a `DescriptionList`

#### Scenario: Legend replaces the decorative bar

- **WHEN** the landing page shows the heat-map colors
- **THEN** a `Legend` explains them and no decorative gradient bar is rendered

### Requirement: Plain visual style

The landing page SHALL use font weights 400 and 500 only, sentence case headings, plain sections separated by spacing and dividers, and no gradients, glows, colored shadows, looping motion, thick callout borders or boxed audience items.

#### Scenario: Heading weight

- **WHEN** a heading on the landing page is rendered
- **THEN** its font weight is 400 or 500

#### Scenario: No looping motion

- **WHEN** the landing page is rendered
- **THEN** no element animates in a loop, including the former pulsing marker

#### Scenario: No glow or colored shadow

- **WHEN** a card or section is rendered
- **THEN** it has no shadow class and no gradient background

#### Scenario: Audience list

- **WHEN** the audience items are rendered
- **THEN** they form a plain list with dividers and no boxed containers

### Requirement: Grid spacing

The landing page SHALL use spacing, sizes and offsets from the 4px grid and SHALL NOT use arbitrary pixel or percentage values for them.

#### Scenario: Arbitrary value removed

- **WHEN** the landing page styles are checked
- **THEN** no `border-[6px]`, `w-2.5` or `top-[58%]` value remains

### Requirement: Single location signature

The landing page SHALL mark each location with the same stop-marker and route-line detail, using one size and one color.

#### Scenario: Location marker

- **WHEN** the landing page marks a location
- **THEN** it uses the stop-marker detail with the same size and color as every other location on the page

### Requirement: English copy without hype or trailing periods

The English landing copy SHALL be written in English, SHALL NOT include the line "Do not become a slave to your car.", and SHALL NOT end labels, buttons or headings with a period.

#### Scenario: English title

- **WHEN** the English locale is shown
- **THEN** the page title is in English

#### Scenario: Hype line removed

- **WHEN** the landing copy is read
- **THEN** the line "Do not become a slave to your car." is absent

#### Scenario: No trailing period

- **WHEN** an audience item, label, button or heading is rendered
- **THEN** its text does not end with a period

### Requirement: Content and section order preserved

The redesign SHALL keep every feature, content block and section of the current landing page, in the same order, except for the statements removed by the open-question decisions recorded in the change tasks.

#### Scenario: Section order

- **WHEN** the redesigned page is compared with the current page
- **THEN** the sections appear in the same order and each section's features and content are still present
