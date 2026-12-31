ARG HEAT_MAP_DATA_IMAGE=ghcr.io/ksojecki/transport_map/transport-heat-map-data:latest
ARG NODE_IMAGE=node:26.10.0-alpine3.24@sha256:0b36e8c136b94cd4fcf02188228e76c31ad5872eef3fec8cbd2eee500cfd9e80

FROM ${NODE_IMAGE} AS deps
WORKDIR /workspace
RUN apk add --no-cache python3 make g++ \
 && npm install --global pnpm@12.16.1
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

FROM deps AS build
ARG VITE_DYNATRACE_JSAGENT_URL
COPY . .
RUN pnpm install --frozen-lockfile --offline --no-runtime
RUN pnpm exec turbo run build --concurrency=1
RUN pnpm --filter=@ksojecki/transport-heat-map-server deploy --prod --legacy /deploy/server
RUN pnpm --filter=@ksojecki/transport-heat-map-collector deploy --prod --legacy /deploy/collector

FROM ${NODE_IMAGE} AS runtime-base
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
# 512 MiB container limit. Under the former 256 MB limit, 96 MB was the lowest heap that survived worst-case load; 80 MB crashed.
ENV NODE_OPTIONS=--max-old-space-size=96
WORKDIR /app
RUN apk add --no-cache libstdc++ \
 && addgroup -S app && adduser -S -G app app
COPY --from=build --chown=app:app /deploy/server/package.json /app/server/package.json
COPY --from=build --chown=app:app /deploy/server/node_modules /app/server/node_modules
COPY --from=build --chown=app:app /workspace/server/dist /app/server/dist
COPY --from=build --chown=app:app /workspace/web/dist/client /app/web/dist/client
USER app
EXPOSE 3000
WORKDIR /app/server
# --import starts OpenTelemetry before the app loads `http`; otherwise the HTTP instrumentation never attaches.
CMD ["node", "--import", "./dist/platform/registerTelemetry.js", "dist/main.js"]

# Local and CI image: data from the named `gtfs-data` build context.
FROM runtime-base AS transport-heat-map
# The server reads only timetable.bin; gtfs.sqlite stays out of the image.
# basemap.pmtiles, access-benchmarks.json and observed-delays.bin are optional (the wildcards may match nothing); without the basemap the map has no base layer.
COPY --from=gtfs-data --chown=app:app timetable.bin basemap.pmtiles* access-benchmarks.json* observed-delays.bin* /app/data/

# Standalone GTFS-RT and TRISTAR PostgreSQL collector (no static web files or GTFS data).
FROM ${NODE_IMAGE} AS transport-data-collector
ENV NODE_ENV=production COLLECTOR_HOST=0.0.0.0 COLLECTOR_PORT=3400
WORKDIR /app
RUN addgroup -S app && adduser -S -G app app
COPY --from=build --chown=app:app /deploy/collector/package.json /app/collector/package.json
COPY --from=build --chown=app:app /deploy/collector/node_modules /app/collector/node_modules
COPY --from=build --chown=app:app /workspace/collector/dist /app/collector/dist
USER app
EXPOSE 3400
WORKDIR /app/collector
CMD ["node", "dist/main.js"]

# Data stages run only in the Heat Map data workflow. FEEDS_KEY changes when a feed or the importer changes and busts the layer.
# Builds gtfs.sqlite, timetable.bin and access-benchmarks.json from the feed archives in the named `gtfs-feeds` context,
# which the workflow saves while it computes FEEDS_KEY. Importing those bytes keeps the image in step with its key.
FROM build AS heat-map-gtfs
ARG FEEDS_KEY
RUN --mount=type=bind,from=gtfs-feeds,target=/feeds TRANSPORT_HEAT_MAP_FEEDS_DIR=/feeds TRANSPORT_HEAT_MAP_DATA_DIR=/gtfs node server/dist/routing/import/setup.js

# Downloads the Geofabrik extract, derives address-index.sqlite and deletes the raw .pbf. Cached until ADDRESS_REFRESH changes.
FROM build AS heat-map-address-index
ARG ADDRESS_REFRESH=1
RUN TRANSPORT_HEAT_MAP_DATA_DIR=/gtfs node server/dist/routing/address-index/build-address-index.js

# Cuts the target region out of the latest Protomaps daily build with the pinned go-pmtiles CLI.
# Starts from heat-map-gtfs because place labels are filtered by the stops in timetable.bin.
FROM heat-map-gtfs AS heat-map-basemap
ARG PMTILES_VERSION=1.31.2
RUN arch="$(uname -m)" \
 && wget -qO- "https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/go-pmtiles_${PMTILES_VERSION}_Linux_${arch}.tar.gz" | tar -xz -C /usr/local/bin pmtiles \
 && TRANSPORT_HEAT_MAP_DATA_DIR=/gtfs node server/dist/basemap/build-basemap.js

# Data-only image pushed to GHCR; the release target copies from it instead of regenerating.
FROM scratch AS transport-heat-map-data
COPY --from=heat-map-gtfs /gtfs/timetable.bin /gtfs/access-benchmarks.json /
COPY --from=heat-map-address-index /gtfs/address-index.sqlite /
COPY --from=heat-map-basemap /gtfs/basemap.pmtiles /

FROM ${HEAT_MAP_DATA_IMAGE} AS heat-map-data

FROM runtime-base AS transport-heat-map-release
COPY --from=heat-map-data --chown=app:app /timetable.bin /address-index.sqlite /basemap.pmtiles /access-benchmarks.json /app/data/
