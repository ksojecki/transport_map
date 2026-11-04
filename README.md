# Czy mam jakiś autobus? (transport-heat-map)

A public-transport coverage map: a Leaflet map of travel times computed from timetable (GTFS) data stored in SQLite. The backend and routing contracts are ported from the standalone `mapa` app.

## Project Structure

- Server: [`server`](./server) - Fastify application
- Web: [`web`](./web) - client-only React and Vite SPA
- Shared contracts: [`shared`](./shared)
- Routing feature: [`server/src/routing`](./server/src/routing) and [`web/src/map`](./web/src/map)
- Timetable store (binary format, builder, runtime flow): [`docs/timetable-store.md`](./docs/timetable-store.md)
- Address index (local OSM-derived search): [`docs/address-index.md`](./docs/address-index.md)
- Basemap (self-hosted Protomaps vector tiles, PMTiles): [`docs/basemap.md`](./docs/basemap.md)
- Agent instructions: [`AGENTS.md`](./AGENTS.md)

The layout follows the [project structure plan](../../docs/architecture/project-structure-plan.md). Use the root [`README.md`](../../README.md) and [`AGENTS.md`](../../AGENTS.md) for shared workspace rules.

## Data

SQLite databases and downloaded feeds live in `apps/transport-heat-map/data/`, which is git-ignored along with `*.zip` archives. Set `TRANSPORT_HEAT_MAP_DATA_DIR` to use another directory. Container images ship only the derived `timetable.bin`, `address-index.sqlite` and `basemap.pmtiles`; `gtfs.sqlite` and the raw OSM extract stay build artifacts.

## Commands

```sh
pnpm run dev:transport-heat-map   # builds, imports GTFS data if missing, then serves the API on https://localhost:3300 and Vite HMR on http://localhost:4500
pnpm exec turbo run typecheck build test --filter=@ksojecki/transport-heat-map-*
pnpm --filter=@ksojecki/transport-heat-map-server dev
pnpm --filter=@ksojecki/transport-heat-map-web dev
pnpm --filter=@ksojecki/transport-heat-map-server setup
pnpm --filter=@ksojecki/transport-heat-map-server setup:address-index   # rebuild data/address-index.sqlite
pnpm --filter=@ksojecki/transport-heat-map-server setup:basemap          # rebuild data/basemap.pmtiles (needs the pmtiles CLI)
```

Defaults: API port `3300`, web dev port `4500`, Chrome debug port `9555`. The server hosts `web/dist/client` as a static SPA; `TRANSPORT_HEAT_MAP_WEB_DIR` overrides its location.
