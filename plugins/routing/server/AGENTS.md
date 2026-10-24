# Routing server

- Own routes, authorization, business rules, SQL, importers, and migrations here. Keep SQL row types and store interfaces server-only.
- Depend on `routing/shared` for contracts. Do not import the application packages or `routing/ui`.
- Data lives in the untracked `projects/transport-heat-map/data/` directory. Never commit downloaded feeds, `*.zip` archives, or databases.
- `better-sqlite3` is a native module; its build script is approved through `allowBuilds` in `pnpm-workspace.yaml`.
