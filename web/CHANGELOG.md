# @ksojecki/transport-heat-map-web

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
- f7b654e: Import shared UI from grouped subpaths (`@ksojecki/platform-ui/forms`, …), rename `MegaMenu` to `NavMenu`, and render Budget tables from data with `DataTable`.
- Updated dependencies [4bd6d5c]
  - @ksojecki/transport-heat-map-shared@0.1.1

## 0.1.0

### Patch Changes

- a8e0edf: Apply slider changes on release, keep sliders enabled while loading, order the transfer controls, and add an address search button.
- Updated dependencies [ae04dda]
  - @ksojecki/transport-heat-map-shared@0.1.0
