# Basemap

The map draws a self-hosted vector basemap instead of OpenStreetMap raster tiles. This page covers how the file is built, served and refreshed, and its licence. Paths are relative to the repository root unless noted.

## Build

`data/basemap.pmtiles` is a cut of the [Protomaps basemap](https://docs.protomaps.com/basemaps/downloads) daily build, made with the [`pmtiles` CLI](https://docs.protomaps.com/pmtiles/cli) (go-pmtiles 1.31.2; `brew install pmtiles`, or a release binary from GitHub):

```sh
pnpm --filter=@ksojecki/transport-heat-map-server setup:basemap
# pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles basemap.pmtiles \
#   --bbox=16.65,53.45,19.7,54.9 --maxzoom=13
```

- The bbox is `MAP_BOUNDS` (`west,south,east,north`). The script probes today and the previous seven days for the newest build (the bucket keeps a week) and logs the build date. Set `BASEMAP_BUILD_DATE=YYYYMMDD` to pin one; `PMTILES_BIN` overrides the binary.
- `--maxzoom=13` (`BASEMAP_MAX_DATA_ZOOM`). The map goes to zoom 15, so the client overzooms two levels (`maxDataZoom` in protomaps-leaflet). Each extra zoom level roughly doubles the file; zoom 14 alone was 54% of it. The slimmed file holds only data zoom 9 to 13 (`BASEMAP_MIN_DATA_ZOOM`). protomaps-leaflet draws 512 px tiles (`levelDiff` 1), so display zoom N reads data zoom N - 1; the map's minimum zoom is 10 (`MAP_MIN_ZOOM`), so data zoom 0-8 is never read and is not copied. Dropping data zoom 9 as well leaves a blank map at the minimum zoom.
- `setup:ensure` (run by `dev`) builds the file only when it is missing. A failure logs a warning and leaves the map without a base layer.
- The extract is then slimmed (see [Slimming](#slimming)) and verified with `pmtiles verify`. Everything is written to temporary names and renamed, so a failed run never leaves a half-written file.

Measured on 2026-11-02 with build `20261102` (the raw extract, before slimming) (planetiler 0.10.2, over a home connection; the CLI reads only the needed byte ranges of the 139 GB planet file):

| `--maxzoom` | File size | Extract time |
| ----------- | --------- | ------------ |
| 13          | 63 MB     | 13 s         |
| **14**      | 114 MB    | 15 s         |
| 15          | 220 MB    | 20 s         |

Zoom 13 is the shipped extract zoom (the table is the raw extract over the original region): overzoomed vector tiles stay sharp, and at zoom 14-15 one zoom-13 tile covers more screen tiles, so the client downloads fewer bytes. Only the smallest roads and details of zoom 14 are lost.

## Slimming

The `landuse` layer is the bulk of low-zoom tiles (81% of a zoom-10 tile) and buildings plus footpaths dominate at city zoom (about half of a zoom-13 tile). The map is a transit-reach map and the walking estimate is a straight line, so `mvt-slim.ts` rewrites each tile and leaves the other layers byte for byte:

- drops the whole `buildings` layer and the `pois` layer (the style paints nothing from it);
- at data zoom 9-11 (the overview) keeps only large landuse (polygons of at least 96 tile units, ~12 px) of the kinds readable at that scale: forest, wood, park, national park, protected area, nature reserve, industrial, military, airfield, aerodrome, beach and sand;
- drops every `roads` feature with `kind=path` (trails, footways, tracks, steps, sidewalks); other roads, including service roads, and rail stay;
- drops `places` labels with `kind=locality` and `kind_detail` `locality` or `isolated_dwelling` (generic spots such as meadows, hollows and single farms; towns, villages, hamlets and city districts stay);
- drops settlement labels (`locality`, `neighbourhood`, `macrohood`) with no served stop within 2 km, using the stops in `data/timetable.bin` (without that file the labels stay and the build logs a warning), so the map names only places the network reaches;
- drops `landuse` features whose `kind` the grayscale style never paints, the faint `grass`, `grassland` and `scrub` kinds, and polygons smaller than about 3 screen pixels.

`basemap-slim.ts` copies every tile of the extract through MBTiles (`better-sqlite3`), slimming each one, and `pmtiles convert` turns the result back into PMTiles. `PAINTED_LANDUSE_KINDS` mirrors the landuse rules of protomaps-leaflet's default style; add a kind there if a style change starts painting it, and remove a layer from `DROPPED_LAYERS` if buildings are wanted again.

Measured on build `20261102` in headless Chrome with a cold cache (same requests, fewer bytes). "Final" is the shipped zoom 10-13 file; zoom 14-15 reuse the zoom-13 tiles already loaded, so they cost nothing extra. Whole page with the app JS and CSS: 471 KB initial, 844 KB at city zoom.

| Scenario           | Unslimmed | Landuse only | Final  | Change vs unslimmed |
| ------------------ | --------- | ------------ | ------ | ------------------- |
| Initial load       | 345 KB    | 207 KB       | 132 KB | -62%                |
| +3 zoom-ins (city) | 1.23 MB   | 885 KB       | 506 KB | -59%                |
| Max zoom (15)      | 1.61 MB   | 1.23 MB      | 506 KB | -69%                |

The extract at zoom 14 over the full region was 114 MB (15 s); slimming brought it to 51 MB. The shipped file covers the current `MAP_BOUNDS` (the Pomeranian voivodeship with a margin) at data zoom 9-13: 25.9 MB, built 2026-12-30 (build `20261230`) in about 18 s on the development machine, with `pmtiles verify` passing and the header bounds equal to `MAP_BOUNDS`. The earlier 10 MB and 21 MB figures were for the former, smaller bounds. The map stays legible: roads, rail, water, labels and large land-use blocks remain; building outlines and the thin footpath network are gone, so zoom 13 and 15 look cleaner and emptier. Only the Gdańsk-Gdynia centre was inspected.

## Serving

`basemapPlugin` (`server/src/basemap/basemap-plugin.ts`) hashes `data/basemap.pmtiles` at startup (12-char SHA-256 prefix) and serves it via `@fastify/static` with HTTP Range (`206`) support and a strong ETag (`"<hash>"`). The file is streamed from disk and never loaded into memory:

- `/api/basemap/basemap.<hash>.pmtiles` — served with `Cache-Control: public, max-age=31536000, immutable`. `registerWebStatic` (`server/src/web-static-plugin.ts`) injects `<meta name="basemap-url" content="...">` into `index.html` (`Cache-Control: no-cache`) so browsers switch to the new URL immediately after a rebuild instead of mixing cached byte ranges from an older file (notably in Safari).
- `/api/basemap/basemap.pmtiles` (`BASEMAP_URL`) — kept as the unversioned dev/fallback URL with `Cache-Control: no-cache`. The strong ETag ensures `pmtiles` detects mismatches instead of ignoring weak `W/` tags.

The `/api` prefix keeps the Vite dev proxy and the JSON 404 behaviour working. The same-origin request needs no CSP change beyond dropping the old `*.tile.openstreetmap.org` entry from `img-src`.

## Client

`web/src/map/draw/basemapLayer.ts` creates a `protomaps-leaflet` layer with the `grayscale` flavor, which matches the former grayscale raster look. `CoverageMap` adds it inside the existing Leaflet map, so zoom and the coverage drawing are unchanged. `maxBounds` and the address search use `MAP_BOUNDS` (shared `region.ts`): the Pomeranian voivodeship with a small margin. protomaps-leaflet renders to canvas and is in maintenance mode upstream; MapLibre GL is the upstream recommendation if Leaflet is ever replaced.

## Refresh

Planet builds are daily, but streets and land use in a fixed region change slowly. Refresh every three months (or when a mapped area visibly lags): run `setup:basemap`, then rebuild the release image, which rebuilds the file. Extraction takes under half a minute, so cadence is limited only by image churn.

## Licence

The Protomaps basemap is an [Open Database Licence](https://opendatacommons.org/licenses/odbl/) Produced Work derived from OpenStreetMap; OpenStreetMap attribution is required. The map attribution and the landing page data section (English and Polish) credit "© OpenStreetMap contributors" linking to <https://www.openstreetmap.org/copyright>, and add a Protomaps credit. The Protomaps code (protomaps-leaflet, BSD-3-Clause) needs no UI credit. `data/` is git-ignored; the file ships only inside the container image.
