# Czy mam jakiś autobus? (transport-heat-map) server

- Keep startup in `src/main.ts` and configuration in `src/projectConfig.ts`. Under `src/routing`: `api/` (Fastify plugin, request gate, geocoding), `coverage/` (the coverage engine), `timetable-store/` (binary timetable store), `address-index/` (local address index and provider) and `import/` (GTFS import).
- Depend only on same-project server and shared packages. Do not import from the web app.
- The application serves the client-only web build from `apps/transport-heat-map/web/dist/client` through a configured filesystem path, not a source import.
- SQLite data lives in the untracked `apps/transport-heat-map/data/` directory.
