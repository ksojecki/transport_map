# @ksojecki/transport-heat-map-server

Fastify application for Czy mam jakiś autobus?. It registers the routing plugin and serves the client-only build from `../web/dist/client` without importing web source. Set `TRANSPORT_HEAT_MAP_WEB_DIR` to override the static directory.

The API defaults to `0.0.0.0:3300`; `HOST` and `PORT` override these values. The routing plugin reads SQLite data from `TRANSPORT_HEAT_MAP_DATA_DIR` or `apps/transport-heat-map/data`.

## Commands

```sh
pnpm --filter=@ksojecki/transport-heat-map-server dev
pnpm --filter=@ksojecki/transport-heat-map-server build
pnpm --filter=@ksojecki/transport-heat-map-server typecheck
pnpm --filter=@ksojecki/transport-heat-map-server test
pnpm --filter=@ksojecki/transport-heat-map-server setup
```
