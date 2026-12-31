# Czy mam jakiś autobus? (transport-heat-map)

A public-transport coverage map for the Pomeranian Voivodeship (województwo pomorskie): a Leaflet map of how far public transport takes you from an address, computed from GTFS timetables. Live at [autobusyitramwaje.sojecki.pl](https://autobusyitramwaje.sojecki.pl/).

## Project structure

- Server: [`server`](./server), Fastify application
- Web: [`web`](./web), client-only React and Vite SPA
- Shared contracts: [`shared`](./shared)
- Collector: [`collector`](./collector), standalone GTFS-RT and TRISTAR PostgreSQL collector ([`docs/data-collector.md`](./docs/data-collector.md))
- Routing feature: [`server/src/routing`](./server/src/routing) and [`web/src/map`](./web/src/map)
- Timetable store (binary format, builder, runtime flow): [`docs/timetable-store.md`](./docs/timetable-store.md)
- Address index (local OSM-derived search): [`docs/address-index.md`](./docs/address-index.md)
- Basemap (self-hosted Protomaps vector tiles, PMTiles): [`docs/basemap.md`](./docs/basemap.md)
- Observability (OpenTelemetry, Dynatrace, consent): [`docs/observability.md`](./docs/observability.md)
- Agent instructions: [`AGENTS.md`](./AGENTS.md)

## Getting started

Node.js 26 and pnpm through Corepack:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm run dev    # builds, imports GTFS data if missing, serves the API on :3300 and Vite HMR on http://localhost:4500
```

The first run downloads the public GTFS feeds, an OSM extract and a basemap, which takes a few minutes. The API serves HTTPS when `.cert/localhost-key.pem` and `.cert/localhost-cert.pem` exist (or `HTTPS_KEY_PATH` and `HTTPS_CERT_PATH` are set), and plain HTTP otherwise.

## Data

SQLite databases and downloaded feeds live in `data/`, which is git-ignored along with `*.zip` archives. Set `TRANSPORT_HEAT_MAP_DATA_DIR` to use another directory. Container images ship only the derived `timetable.bin`, `address-index.sqlite` and `basemap.pmtiles`; `gtfs.sqlite` and the raw OSM extract stay build artifacts.

## Commands

```sh
pnpm run dev
pnpm exec turbo run typecheck build test
pnpm run lint
pnpm run format
pnpm --filter=@ksojecki/transport-heat-map-server setup                 # download feeds and rebuild data/timetable.bin
pnpm --filter=@ksojecki/transport-heat-map-server setup:address-index   # rebuild data/address-index.sqlite
pnpm --filter=@ksojecki/transport-heat-map-server setup:basemap         # rebuild data/basemap.pmtiles (needs the pmtiles CLI)
pnpm run setup:place-boundaries                                          # regenerate shared/src/placeBoundaries.json from OpenStreetMap
```

Defaults: API port `3300`, web dev port `4500`, Chrome debug port `9555`; `PORT` and `WEB_PORT` override the first two. Env files load from the repository root (`.env`, `.env.local`), then from `server/`; variables set in the shell win. See [`.env.example`](./.env.example). The server hosts `web/dist/client` as a static SPA; `TRANSPORT_HEAT_MAP_WEB_DIR` overrides its location.

## Container images

The [`Dockerfile`](./Dockerfile) has two app targets:

- `transport-heat-map` takes data from a named `gtfs-data` build context that holds `timetable.bin` and, optionally, `basemap.pmtiles` and `access-benchmarks.json`. CI builds it from synthetic data made by [`scripts/create-smoke-db.mjs`](./scripts/create-smoke-db.mjs):

  ```sh
  node scripts/create-smoke-db.mjs data/timetable.bin
  docker build --target transport-heat-map --build-context gtfs-data=./data --tag transport-heat-map:local .
  ```

- `transport-heat-map-release` copies the derived files from the data image `ghcr.io/ksojecki/transport_map/transport-heat-map-data`, which the [Heat Map data](./.github/workflows/heat-map-data.yml) workflow builds (target `transport-heat-map-data`) on Sunday and Wednesday, and only when a feed or the importer changes. The workflow saves the feed archives it hashes into a `gtfs-feeds` context, and the `heat-map-gtfs` stage imports those files, so the image holds the bytes its key was computed from.

Both set `NODE_OPTIONS=--max-old-space-size=96` for a 512 MiB container limit.

## Releases and deployment

Changesets version the three packages together. The [Release](./.github/workflows/release.yml) workflow runs daily: when changesets are pending and CI passed on `main`, it bumps the version, publishes `ghcr.io/ksojecki/transport_map/transport-heat-map:<version>`, tags `@ksojecki/transport-heat-map-server@<version>` and creates a GitHub release. [Deploy to Cloud Run](./.github/workflows/deploy-cloud-run.yml) then copies the image to Artifact Registry and deploys it to the `transport-heat-map` Cloud Run service. Dispatch it with an older version to roll back.

CI runs on GitHub-hosted runners only. Workflows from first-time contributors wait for approval.

## Data sources and licences

| Timetables                                                | Feed from                                                                  | Import   | Terms stated by the publisher (checked 2026-12-30)                                               |
| --------------------------------------------------------- | -------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| [ZTM Gdańsk](https://ckan.multimediagdansk.pl/)           | operator                                                                   | required | not checked                                                                                      |
| [ZKM Gdynia](https://www.zkmgdynia.pl/)                   | operator                                                                   | required | not checked                                                                                      |
| [SKM](https://www.skm.pkp.pl/)                            | operator                                                                   | required | not checked                                                                                      |
| [POLREGIO](https://polregio.pl/)                          | operator                                                                   | required | POLREGIO S.A. is not responsible for how data is used                                            |
| [MZK Wejherowo](https://mzkwejherowo.pl/)                 | [mkuran.pl](https://mkuran.pl/gtfs/)                                       | optional | CC0 1.0                                                                                          |
| ZIM Słupsk (Zarząd Infrastruktury Miejskiej w Słupsku)    | [data.odt.org.pl](https://data.odt.org.pl/gtfs/) mirror                    | optional | [Reuse of public data](https://zimslupsk.pl/otwarte-dane.html), naming the source is recommended |
| [Tczew city transport](https://komunikacja.tczew.pl/)     | Relobus, via the [city open data page](https://komunikacja.tczew.pl/17-2/) | optional | none found                                                                                       |
| [Bytów city transport](https://www.bytow.pl/), unofficial | files.girlc.at                                                             | optional | none found                                                                                       |

A required feed that is unavailable, invalid or expired fails the import, and the previous data stays. An optional one is skipped with a warning that names it, so its town has no local buses until a later build. Only required feeds limit the range of dates. Feed URLs are defined in [`server/src/routing/import/feeds.ts`](./server/src/routing/import/feeds.ts). Most PKS and county buses are missing.

Addresses, basemap and place boundaries: [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), through [Geofabrik](https://download.geofabrik.de/), [Protomaps](https://protomaps.com/) and the Overpass API.

Code: [MIT](./LICENSE).
