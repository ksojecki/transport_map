# Transport Heat Map server

- Keep startup in `src/main.ts` and configuration in `src/projectConfig.ts`. Routes, stores, and importers live in `src/routing`.
- Depend only on same-project server and shared packages. Do not import from the web app.
- The application serves the client-only web build from `apps/transport-heat-map/web/dist/client` through a configured filesystem path, not a source import.
- SQLite data lives in the untracked `apps/transport-heat-map/data/` directory.
