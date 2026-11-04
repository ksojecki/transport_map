# Czy mam jakiś autobus? (transport-heat-map)

- Packages: `server` (`@ksojecki/transport-heat-map-server`), `web` (`@ksojecki/transport-heat-map-web`), and `shared` (`@ksojecki/transport-heat-map-shared`). Routing code lives in `server/src/routing` and `web/src/map`. Layout follows [the project structure plan](../../docs/architecture/project-structure-plan.md).
- Status: ported from the standalone `mapa` app (React SPA, Polish and English). The server reads only the prebuilt `data/timetable.bin` at runtime; SQLite (`gtfs.sqlite`) is used by the importer and `setup:ensure`. Container images ship `timetable.bin` and, when present, `access-benchmarks.json`; a missing or stale store fails at startup. The server serves the matching benchmark through `/api/access-benchmarks`.
- Dev command: `pnpm run dev:transport-heat-map` (Turbo `dev` builds web and packages, runs `setup:ensure` to import GTFS only when `gtfs.sqlite` is missing, then serves the API over local HTTPS and starts Vite). Open `http://localhost:4500/` for HMR; `https://localhost:3300/` serves the last build. The server runs under `node --watch` and restarts on code changes; Ctrl+C shuts it down gracefully. Copy `.env.example` to `.env`, otherwise the root `.env` `PORT` wins over the 3300 default.
- Local URL: `https://localhost:3300/` (API and static client)
- Web dev port: `4500` (proxies `/api` to `3300`)
- Chrome debug port: `9555`
- The web app is a client-only SPA with no SSR. The server hosts `web/dist/client`.
- Data (SQLite databases, downloaded timetable feeds, `*.zip` archives) lives in the untracked `apps/transport-heat-map/data/`. Never commit it.
- Port defaults are registered in `libs/shared/src/lib/workspaceConfig.ts`; override them in `apps/transport-heat-map/.env.local`.
- Timetable store format, builder and change checklist: [`docs/timetable-store.md`](docs/timetable-store.md). Read it before touching `timetable-store*.ts`.
- Address search: `/api/addresses/suggest` and `/api/addresses/search` answer from `data/address-index.sqlite` (OSM-derived FTS5, built by `setup:address-index`, imported by `setup:ensure` when missing). A miss returns no results; nothing leaves the server. Build, runtime flow, refresh and ODbL notes: [`docs/address-index.md`](docs/address-index.md).
- Access benchmarks (km² and districts reached, workday vs Sunday): [`docs/access-metrics.md`](docs/access-metrics.md).
- Basemap: Leaflet draws a self-hosted Protomaps vector basemap (`data/basemap.pmtiles`, served at `/api/basemap/basemap.pmtiles` with Range support, built by `setup:basemap`, imported by `setup:ensure` when missing). No third-party tile host is used. Build, serving, refresh and licence: [`docs/basemap.md`](docs/basemap.md).
