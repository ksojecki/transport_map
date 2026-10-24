# @ksojecki/transport-heat-map-routing-ui

React components for the routing feature: the Leaflet map (react-leaflet), the API client, and pages. The web app composes them.

Layout: `src/api.ts` (Zod-validated API client), `src/pages/MapPage.tsx`, `src/components/` (address, travel options, results, map, legend, stats), `src/hooks/` (address picker, travel options, coverage), `src/utils/` (address history, Leaflet drawing, journey helpers) and `src/i18n/` (`en`/`pl` resources in the `routing` namespace, exported as `routingResources`).
