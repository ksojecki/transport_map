# Basemap

The map draws a self-hosted vector basemap instead of OpenStreetMap raster tiles. This page covers how the file is built, served and refreshed, and its licence. Paths are relative to `apps/transport-heat-map/` unless noted.

## Build

`data/basemap.pmtiles` is a cut of the [Protomaps basemap](https://docs.protomaps.com/basemaps/downloads) daily build, made with the [`pmtiles` CLI](https://docs.protomaps.com/pmtiles/cli) (go-pmtiles 1.31.2; `brew install pmtiles`, or a release binary from GitHub):

```sh
pnpm --filter=@ksojecki/transport-heat-map-server setup:basemap
# pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles basemap.pmtiles \
#   --bbox=17.1,53.45,20.2,55.25 --maxzoom=14
```

- The bbox is `TARGET_REGION_BOUNDS` (`west,south,east,north`). The script probes today and the previous seven days for the newest build (the bucket keeps a week) and logs the build date. Set `BASEMAP_BUILD_DATE=YYYYMMDD` to pin one; `PMTILES_BIN` overrides the binary.
- `--maxzoom=14` (`BASEMAP_MAX_DATA_ZOOM`). The map goes to zoom 15, so the client overzooms one level (`maxDataZoom` in protomaps-leaflet). Each extra zoom level roughly doubles the file.
- `setup:ensure` (run by `dev`) builds the file only when it is missing. A failure logs a warning and leaves the map without a base layer.
- The extract is then slimmed (see [Slimming](#slimming)) and verified with `pmtiles verify`. Everything is written to temporary names and renamed, so a failed run never leaves a half-written file.

Measured on 2026-11-02 with build `20261102` (the raw extract, before slimming) (planetiler 0.10.2, over a home connection; the CLI reads only the needed byte ranges of the 139 GB planet file):

| `--maxzoom` | File size | Extract time |
| ----------- | --------- | ------------ |
| 13          | 63 MB     | 13 s         |
| **14**      | 114 MB    | 15 s         |
| 15          | 220 MB    | 20 s         |

Zoom 14 is the shipped extract zoom: half the size of zoom 15, and overzoomed vector tiles stay sharp.

## Slimming

The `landuse` layer is the bulk of low-zoom tiles (81% of a zoom-10 tile) and buildings plus footpaths dominate at city zoom (about half of a zoom-13 tile). The map is a transit-reach map and the walking estimate is a straight line, so `mvt-slim.ts` rewrites each tile and leaves the other layers byte for byte:

- drops the whole `buildings` layer;
- drops every `roads` feature with `kind=path` (trails, footways, tracks, steps, sidewalks); other roads, including service roads, and rail stay;
- drops `places` labels with `kind=locality` and `kind_detail` `locality` or `isolated_dwelling` (generic spots such as meadows, hollows and single farms; towns, villages, hamlets and city districts stay);
- drops settlement labels (`locality`, `neighbourhood`, `macrohood`) with no served stop within 2 km, using the stops in `data/timetable.bin` (without that file the labels stay and the build logs a warning), so the map names only places the network reaches;
- drops `landuse` features whose `kind` the grayscale style never paints, the faint `grass`, `grassland` and `scrub` kinds, and polygons smaller than about 3 screen pixels.

`basemap-slim.ts` copies every tile of the extract through MBTiles (`better-sqlite3`), slimming each one, and `pmtiles convert` turns the result back into PMTiles. `PAINTED_LANDUSE_KINDS` mirrors the landuse rules of protomaps-leaflet's default style; add a kind there if a style change starts painting it, and remove a layer from `DROPPED_LAYERS` if buildings are wanted again.

Measured on build `20261102` in headless Chrome with a cold cache (same requests, fewer bytes):

| Scenario                | Unslimmed | Landuse only | Final  | Change vs unslimmed |
| ----------------------- | --------- | ------------ | ------ | ------------------- |
| Initial load (zoom ~10) | 345 KB    | 207 KB       | 174 KB | -49%                |
| +3 zoom-ins (city)      | 1.23 MB   | 885 KB       | 566 KB | -54%                |
| Max zoom (15)           | 1.61 MB   | 1.23 MB      | 697 KB | -57%                |

The file shrinks from 114 MB to 51 MB and the whole build takes about 22 s. The map stays legible: roads, rail, water, labels and large land-use blocks remain; building outlines and the thin footpath network are gone, so zoom 13 and 15 look cleaner and emptier. Only the Gdańsk-Gdynia centre was inspected.

## Serving

`basemapPlugin` (`server/src/basemap/basemap-plugin.ts`) registers `@fastify/static` on the data directory, restricted to `basemap.pmtiles`, at `/api/basemap/basemap.pmtiles` (`BASEMAP_URL`). The file is streamed from disk and Range requests return `206`; it is never loaded into memory. `Cache-Control: public, max-age=86400` plus an ETag let clients revalidate daily. The `/api` prefix keeps the Vite dev proxy and the JSON 404 behaviour working. The same-origin request needs no CSP change beyond dropping the old `*.tile.openstreetmap.org` entry from `img-src`.

## Client

`web/src/routing/basemapLayer.ts` creates a `protomaps-leaflet` layer with the `grayscale` flavor, which matches the former grayscale raster look. `CoverageMap` adds it inside the existing Leaflet map, so `maxBounds`, zoom 9-15 and the coverage drawing are unchanged. At the minimum zoom (10) the map is a fixed overview of the network: dragging and keyboard panning are off and it returns to the default centre (while a result is shown, it keeps the centre where the result was fitted). `LockAtMinZoom` in `CoverageMap.tsx` does this. protomaps-leaflet renders to canvas and is in maintenance mode upstream; MapLibre GL is the upstream recommendation if Leaflet is ever replaced.

## Refresh

Planet builds are daily, but streets and land use in a fixed region change slowly. Refresh every three months (or when a mapped area visibly lags): run `setup:basemap`, then rebuild the release image, which rebuilds the file. Extraction takes under half a minute, so cadence is limited only by image churn.

## Licence

The Protomaps basemap is an [Open Database Licence](https://opendatacommons.org/licenses/odbl/) Produced Work derived from OpenStreetMap; OpenStreetMap attribution is required. The map attribution and the Sources page (English and Polish) credit "© OpenStreetMap contributors" linking to <https://www.openstreetmap.org/copyright>, and add a Protomaps credit. The Protomaps code (protomaps-leaflet, BSD-3-Clause) needs no UI credit. `data/` is git-ignored; the file ships only inside the container image.
