# @ksojecki/transport-heat-map-web

## 0.10.0

### Minor Changes

- cdfe0fe: Collect road speeds for the whole TRISTAR feed and show Gdynia road speeds on the live traffic page.

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.10.0

## 0.9.1

### Patch Changes

- 138a665: Make the live traffic map readable in the light theme, with the coverage map's colours.
- @ksojecki/transport-heat-map-shared@0.9.1

## 0.9.0

### Minor Changes

- eb4dcd9: Show Gdańsk road speeds on the live traffic page.

### Patch Changes

- Updated dependencies [eb4dcd9]
  - @ksojecki/transport-heat-map-shared@0.9.0

## 0.8.0

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.8.0

## 0.7.0

### Minor Changes

- 32938b5: Add a feature-flagged `GET /api/live-traffic` endpoint that serves current TRISTAR road intensities and transit delays from the collector database, and a `/live` page with a Live traffic menu item that appears only when the flag is on. Both are staging only.
- f8cbab1: Cover the whole Pomeranian voivodeship: add the Wejherowo, Słupsk, Tczew and Bytów timetables, regional trains across the region, and reach listed per town.

### Patch Changes

- 3cb80ad: Public holidays now use the Sunday timetable in the reach benchmarks, the default workday skips them, and observed delays are exported as Sunday.
- Updated dependencies [3cb80ad]
- Updated dependencies [32938b5]
- Updated dependencies [f8cbab1]
  - @ksojecki/transport-heat-map-shared@0.7.0

## 0.6.2

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.6.2

## 0.6.1

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.6.1

## 0.6.0

### Minor Changes

- 3ab5b29: Add standalone GTFS-RT `tripUpdates` and TRISTAR road data collector, `observed-delays.bin` batch exporter, and optional observed timing mode support across shared contracts, coverage engine, and map UI.

### Patch Changes

- 9fe45d4: Upgrade `@ksojecki/purpose-ui` to 0.32.1, wrap the client root in `PurposeUIProvider`, and switch icon imports to `react-icons/tb`.
- 571b67a: Fix walking reach on the map: walk after a ride now extends the full walk time, and the origin walking area is shown even when no transit stop is reachable.
- Updated dependencies [3ab5b29]
- Updated dependencies [571b67a]
  - @ksojecki/transport-heat-map-shared@0.6.0

## 0.5.4

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.5.4

## 0.5.3

### Patch Changes

- 0be182a: Align the Leaflet map container's inset `:focus-visible` ring with `--focus-ring-color` (`3px` inset) and raise selector specificity to `.leaflet-container[tabindex]:focus-visible` so the map's left focus border is not clipped by the `overflow-hidden` wrapper.
- b0f76ec: Serve `basemap.pmtiles` at a content-hashed URL with immutable caching and a strong ETag, inject its URL via `<meta name="basemap-url">` in `index.html`, and set explicit `Cache-Control` headers on static web assets so Safari does not mix cached PMTiles byte ranges across updates.
- Updated dependencies [b0f76ec]
  - @ksojecki/transport-heat-map-shared@0.5.3

## 0.5.2

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.5.2

## 0.5.1

### Patch Changes

- 84aa8fb: Keep the roadsign palette in the app after @ksojecki/purpose-ui 0.23.0 removes it. The theme now lives in `web/src/roadsign-theme.css`, a copy of the 0.21.0 file, so the colours do not change.
- 4c4e758: Use `@ksojecki/purpose-ui` 0.23.0. The release drops the budget, traffic and roadsign palettes and the Back, Close, Print, Refresh, Retry and Share buttons; the app uses none of them, and its roadsign theme stays in `web/src/roadsign-theme.css`.
- a0ed571: Restyle the landing page with plain sections, purpose-ui Hero, Card, DescriptionList and Legend, and an English page title.
- Updated dependencies [84aa8fb]
- Updated dependencies [4c4e758]
- Updated dependencies [a0ed571]
  - @ksojecki/transport-heat-map-shared@0.5.1

## 0.5.0

### Minor Changes

- 24f047c: First release built and deployed from ksojecki/transport_map. Moves to 0.5.0 so the version is above the last web-projects release (0.4.9) and the Cloud Run revision is distinct.

### Patch Changes

- 8461156: Build, release and deploy from ksojecki/transport_map instead of the web-projects monorepo. The server reports `service.version` to Dynatrace and takes the browser agent origins for its Content Security Policy from `DT_RUM_SCRIPT_ORIGIN` and `DT_RUM_BEACON_ORIGIN`. The settings menu uses `ColorSchemeOptions` and `LanguageSwitcher` from `@ksojecki/purpose-ui` 0.17.0.
- 7f0509c: Use @ksojecki/purpose-ui 0.21.0 actions (`purpose` instead of `tone` and `triggerTone`).
- Updated dependencies [24f047c]
- Updated dependencies [8461156]
- Updated dependencies [7f0509c]
  - @ksojecki/transport-heat-map-shared@0.5.0

## 0.4.8

### Patch Changes

- cd04da2: Replace the deprecated `NewButton`, `EditButton` and `DeleteButton` with `IconButton` purposes, and swap `tone` and `variant` on buttons, links and alerts for `purpose` and `emphasis`. Outline buttons, ghost buttons that are not dismissals and the secondary recipe link keep `tone` and `variant` until purpose-ui has a replacement.
- aeb6181: Usability and accessibility fixes: restore a keyboard focus ring on the Leaflet map, keep error and warning toasts visible until dismissed, give keyboard users a path to truncated values, and apply the signed-in user's preferred language in recepturomat and rod-manager.
- 9717ebf: Use `@ksojecki/purpose-ui` 0.4.0. The public shell (navbar and footer) now comes from purpose-ui, and file pickers use its drop-zone `FileInput`.
- 28a999b: <!-- written by pnpm ui:use -->

  Use `@ksojecki/purpose-ui` 0.13.0. The default style changes: Inter, hairline borders and larger corners. Inline alerts are soft by default, and the skip link focuses `<main>` instead of following the fragment. Budget's logo wordmark uses `--font-sans`, since `--font-karla` is gone.

- ec3d4c2: <!-- written by pnpm ui:use -->

  Use `@ksojecki/purpose-ui` 0.6.0.

- 8bd1f4d: Build with Vite 8.4. The SSR build now waits for the client build in the same package, because Vite 8.4 refuses to run two builds of one project at once.
- @ksojecki/transport-heat-map-shared@0.4.8

## 0.4.7

### Patch Changes

- df70876: Use `@ksojecki/purpose-ui` 0.3.2.
- 63a67a9: Switch the shared UI package from `@ksojecki/ui` to the renamed `@ksojecki/purpose-ui`, pinned to its `next` development snapshot from GitHub Packages.
- 4c1f0a3: Update the shared UI. Budget, Recepturomat and Rod Manager get dedicated sign-in pages and editable account profiles.
- @ksojecki/transport-heat-map-shared@0.4.7

## 0.4.6

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.4.6

## 0.4.5

### Patch Changes

- 182d743: Consume `@ksojecki/ui@0.1.1` from GitHub Packages instead of the workspace UI library.
- d16e5d7: Update the shared form resolver and React Query dependencies.
- @ksojecki/transport-heat-map-shared@0.4.5

## 0.4.4

### Patch Changes

- 7b3c83f: Import icons from the shared UI icons subpath.
- 9e9f70a: Upgrade react-i18next and its i18next peer dependency.
- 255692f: Update the shared Zod form resolver to @hookform/resolvers 7.
- @ksojecki/transport-heat-map-shared@0.4.4

## 0.4.3

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.4.3

## 0.4.2

### Patch Changes

- fcb98cb: Import app-specific icons directly from react-icons instead of the shared UI icon list.
- @ksojecki/transport-heat-map-shared@0.4.2

## 0.4.1

### Patch Changes

- a55ec5d: Stop Zod from probing `new Function` in the browser, which the production Content-Security-Policy blocks and logged as an `unsafe-eval` violation.
- @ksojecki/transport-heat-map-shared@0.4.1

## 0.4.0

### Minor Changes

- 946878a: Show the access comparison bars in the mobile search sheet.

### Patch Changes

- b4a5cc1: Add an Author section with a Suppi support link to the landing page.
- f2d6d08: Serve the landing page images as resized WebP and lazy-load the example cards, cutting about 2.3 MB from the first visit.
- 804ea9c: Rework the mobile landing hero: the map sits on top with the title card overlapping it, and the "Sprawdź adres" button stays at the bottom of the first screen.
- @ksojecki/transport-heat-map-shared@0.4.0

## 0.3.2

### Patch Changes

- @ksojecki/transport-heat-map-shared@0.3.2

## 0.3.1

### Patch Changes

- 2d36c46: Send Transport Heat Map server traces to Dynatrace (OpenTelemetry now starts before the app loads, through `node --import`, in every server image) and load the Dynatrace browser agent from the shared web build for each app that sets `VITE_DYNATRACE_JSAGENT_URL`.
- 72e86ab: Show the access metric (reachable area and districts reached) in the result summary, replacing the stop counts, with a comparison against the Tricity average and the best district on workdays and Sundays.
- 109adae: Add cookie consent and a privacy policy to Transport Heat Map: the Dynatrace browser agent records nothing until the visitor accepts, the choice can be changed from the footer, and the shared Content-Security-Policy now allows the agent script and beacon.
- 87f58e6: Refresh the landing page: light and dark screenshots that follow the theme, new example addresses with 60-minute reach figures, and shorter copy.
- 87f58e6: Show the Tricity name as a badge above the landing page title.
- 128053b: Add the vivid European road-sign `roadsign` palette (sign blue, warning yellow, prohibition red, motorway green) and use it in the Transport Heat Map.
- 128053b: Hide route lines when the map is zoomed out, and add an Auto / Show / Hide route-lines setting to the Advanced panel that overrides the zoom rule.
- 128053b: Move the data sources and licence credits into the landing page, redirect `/sources` there, and state that the map covers the Tricity only.
- 87f58e6: Add a shared `Prose` reading column to the UI library that caps line length at about 65 characters, and use it for the Transport Heat Map privacy policy and Rod Manager content pages.
- Updated dependencies [72e86ab]
  - @ksojecki/transport-heat-map-shared@0.3.1

## 0.3.0

### Minor Changes

- 02e2de5: Remove the Photon and Nominatim address fallbacks. Address search answers only from the local index and returns no results on a miss.
- ac35546: Redesign the map screen: journey-time presets (20, 30, 60, 90 minutes; default 30), grouped controls, a legend card with licence credits, an empty state, a result summary, a phone layout with a bottom sheet, and a separate "The idea" page.
- d557b19: Split the shared UI theme into budget, traffic and generic palettes, each with a dark variant. The transport heat map is renamed to "Czy mam jakiś autobus?", uses the traffic palette and gets a Settings menu with language and theme options. The other apps follow the system colour scheme. Buttons no longer blend into the page canvas, and button icons size themselves.

### Patch Changes

- 06e4a54: Run the web dev server (HMR) together with the API in `dev:transport-heat-map`.
- 1040b8b: Restyle the landing page as a tram line: stop-sign hero, sections as stops, example cards with outcome badges, a reading legend and icon-marked limits.
- 1040b8b: Rewrite the landing page around the flat-hunting use case with two example addresses, and fold the separate "The idea" page into it.
- d557b19: Let the navbar span the full width in the Transport Heat Map while page content keeps its width, adding a `full` width to `PageContainer` and a `navbarWidth` prop to `PublicLayout`.
- d557b19: Add right padding to the desktop navbar and make the Transport Heat Map edge to edge on mobile.
- Updated dependencies [02e2de5]
- Updated dependencies [ac35546]
  - @ksojecki/transport-heat-map-shared@0.3.0

## 0.2.0

### Minor Changes

- f38bb9a: Serve address autocomplete and search from a local OpenStreetMap-derived SQLite FTS5 index (`setup:address-index`), fall back to the cached Photon and Nominatim path with a warning when it has no match, and credit the ODbL address data on the Sources page.
- 5ed8c42: Replace the OpenStreetMap raster tiles with a self-hosted Protomaps PMTiles basemap (`setup:basemap`), served with HTTP Range support and drawn by protomaps-leaflet.
- d72626a: Cut third-party address API usage: cache, coalesce and throttle Photon and Nominatim calls, send a configurable User-Agent, answer 429 when the provider limits us, widen the region to about 100 km around Gdańsk, suggest from four characters after 500 ms, and bound the map to that region.

### Patch Changes

- aeff03c: Group the heat-map web code under `map/` and use the shared `DatePicker` and `TimePicker` from `platform-ui`.
- c78a6ee: Slim the self-hosted basemap by dropping buildings, footpaths, minor locality labels, labels of places no stop serves, and landuse the map style does not paint, so clients download fewer bytes per tile. Limit panning and address search to the area between Pelplin, Lębork and Elbląg. The basemap holds data for zoom 9 to 13 only (the map overzooms to 15), drops the unpainted `pois` layer and keeps less landuse in the overview.
- 13e3bb8: Align file layout and naming with the other apps: flatten the banned `utils` folder, rename `.test` files to `.spec`, and use the shared `projectConfig` and `test-utils` names.
- Updated dependencies [d72626a]
- Updated dependencies [13e3bb8]
  - @ksojecki/transport-heat-map-shared@0.2.0

## 0.1.1

### Patch Changes

- 6ff06a8: Full-screen map page without footer, burger menu on small screens and a compact language dropdown.
- 1deff6e: Make the heat map options panel more compact: drop the address caption, enlarge the search icon, show date and time on one line, and replace the transfers checkbox with an animated toggle.
- 1deff6e: Pad the map so it no longer touches the page edges.
- d06d6c0: Group Budget navigation into mega menu panels and move language and account controls into separate dropdowns.
- 1ef8b5c: Render `Navbar` entries once as a daisyUI `menu` shared by the inline nav and the burger; `end` now takes `<li>` entries and `menuEnd` is removed. `AccountControls` and `LanguageSwitcher` render flat entries (language codes, account link, log out) and lose their `variant` props.
- 1deff6e: Give dropdown and megamenu panels a soft gradient and a layered paper shadow, list the account entries in the same navbar menu as the page links, and add a gradient and elevation to the Overview charts.
- 74bd2ce: ui changes
- 4bd6d5c: Remove inline lint suppressions by splitting oversized modules and sequencing async work through a shared helper.
- b0cb5ae: Move the shared ledger theme and navbar styles into the platform UI library so every app can use the same look.
- 643f85a: Share one `Navbar` (active route, daisyUI menu burger) between `PublicLayout` and the renamed `AccountLayout`, which fills it with account controls.
- 3a88508: Move the remaining hand-written UI onto shared platform-ui components and fail verify on new hand-written UI.
- f7b654e: Import shared UI from grouped subpaths (`@ksojecki/ui/forms`, …), rename `MegaMenu` to `NavMenu`, and render Budget tables from data with `DataTable`.
- Updated dependencies [4bd6d5c]
  - @ksojecki/transport-heat-map-shared@0.1.1

## 0.1.0

### Patch Changes

- a8e0edf: Apply slider changes on release, keep sliders enabled while loading, order the transfer controls, and add an address search button.
- Updated dependencies [ae04dda]
  - @ksojecki/transport-heat-map-shared@0.1.0
