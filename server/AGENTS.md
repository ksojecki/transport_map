# Transport Heat Map server

- Keep production source limited to startup (`src/main.ts`) and configuration (`src/projectConfig.ts`). Put routes, stores, and importers in `plugins/routing/server`.
- Depend only on same-project server and shared packages. Do not import from the web app.
- The application serves the client-only web build from `projects/transport-heat-map/web/dist/client` through a configured filesystem path, not a source import.
- SQLite data lives in the untracked `projects/transport-heat-map/data/` directory.
