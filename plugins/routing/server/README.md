# @ksojecki/transport-heat-map-routing-server

Fastify plugin for the routing API, SQLite timetable calculations, geocoding, GTFS parsers, and feed importer. The plugin opens `gtfs.sqlite` read-only and closes it with the Fastify server.

Data is resolved from `TRANSPORT_HEAT_MAP_DATA_DIR` or the project `data/` directory. Run `pnpm --filter=@ksojecki/transport-heat-map-routing-server setup` to download all GTFS feeds, select services through the shared provider coverage limit, and atomically publish a fresh database. The import keeps the previous day for overnight trips and removes extracted feeds after staging.
