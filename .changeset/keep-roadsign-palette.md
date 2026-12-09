---
'@ksojecki/transport-heat-map-server': patch
'@ksojecki/transport-heat-map-web': patch
'@ksojecki/transport-heat-map-shared': patch
---

Keep the roadsign palette in the app after @ksojecki/purpose-ui 0.23.0 removes it. The theme now lives in `web/src/roadsign-theme.css`, a copy of the 0.21.0 file, so the colours do not change.
