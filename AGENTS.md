# Czy mam jakiś autobus? (transport-heat-map)

- Packages: `server` (`@ksojecki/transport-heat-map-server`), `web` (`@ksojecki/transport-heat-map-web`), and `shared` (`@ksojecki/transport-heat-map-shared`). Routing code lives in `server/src/routing` and `web/src/map`. Root config (pnpm, Turbo, TypeScript, oxlint, oxfmt, changesets) applies to all three.
- Status: ported from the standalone `mapa` app (React SPA, Polish and English). The server reads only the prebuilt `data/timetable.bin` at runtime; SQLite (`gtfs.sqlite`) is used by the importer and `setup:ensure`. Container images ship `timetable.bin` and, when present, `access-benchmarks.json`; a missing or stale store fails at startup. The server serves the matching benchmark through `/api/access-benchmarks`.
- Dev command: `pnpm run dev` (Turbo `dev` builds web and packages, runs `setup:ensure` to import GTFS only when `gtfs.sqlite` is missing, then serves the API and starts Vite). Open `http://localhost:4500/` for HMR; port `3300` serves the API and the last build, over HTTPS when `.cert/` holds local certificates. The server runs under `node --watch` with type stripping, so server code must avoid TypeScript-only runtime syntax such as parameter properties and enums. Ctrl+C shuts it down gracefully.
- Local URL: `localhost:3300` (API and static client)
- Web dev port: `4500` (proxies `/api` to `3300`)
- Chrome debug port: `9555`
- The web app is a client-only SPA with no SSR. The server hosts `web/dist/client`.
- Data (SQLite databases, downloaded timetable feeds, `*.zip` archives) lives in the untracked `data/` at the repository root. Never commit it.
- Port defaults live in `shared/src/devPorts.ts`; override them in `.env.local`. Env files load from the repository root, then `server/`; the shell wins (`server/src/platform/env.ts`).
- Timetable store format, builder and change checklist: [`docs/timetable-store.md`](docs/timetable-store.md). Read it before touching `timetable-store*.ts`.
- Address search: `/api/addresses/suggest` and `/api/addresses/search` answer from `data/address-index.sqlite` (OSM-derived FTS5, built by `setup:address-index`, imported by `setup:ensure` when missing). A miss returns no results; nothing leaves the server. Build, runtime flow, refresh and ODbL notes: [`docs/address-index.md`](docs/address-index.md).
- Access benchmarks (km² and districts reached, workday vs Sunday): [`docs/access-metrics.md`](docs/access-metrics.md).
- Basemap: Leaflet draws a self-hosted Protomaps vector basemap (`data/basemap.pmtiles`, served at `/api/basemap/basemap.pmtiles` with Range support, built by `setup:basemap`, imported by `setup:ensure` when missing). No third-party tile host is used. Build, serving, refresh and licence: [`docs/basemap.md`](docs/basemap.md).

## Working in this repository

- Branch from `main` and open pull requests against it. Add a changeset (`pnpm changeset`) to every pull request; use `pnpm changeset --empty` when nothing ships. CI fails without one.
- `server/src/platform/` holds the runtime that used to come from the web-projects platform libraries: server start, logger, telemetry, CSP and env loading. Keep it free of app routes.
- Dynatrace settings come only from env variables and repository variables; never write an environment host, ID or token in code, workflows or docs. See [`docs/observability.md`](docs/observability.md).
- Use `@ksojecki/purpose-ui` for any UI it covers. A missing generic component goes to [ksojecki/purpose-ui](https://github.com/ksojecki/purpose-ui) first.
- Never add `oxlint-disable` or `eslint-disable` comments, and never create files or folders named `utils`, `common`, `helpers` or `misc`.
- Before handoff run `pnpm run format:check`, `pnpm run lint` and `pnpm exec turbo run build test typecheck`. UI pull requests include a screenshot of the changed state, made with synthetic data.
- Cross-repository changes are planned in the [`ksojecki` OpenSpec store](https://github.com/ksojecki/openspec) with `--store ksojecki`; changes to this repository alone go in `openspec/`.
