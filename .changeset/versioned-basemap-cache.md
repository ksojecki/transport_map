---
'@ksojecki/transport-heat-map-server': patch
'@ksojecki/transport-heat-map-web': patch
'@ksojecki/transport-heat-map-shared': patch
---

Serve `basemap.pmtiles` at a content-hashed URL with immutable caching and a strong ETag, inject its URL via `<meta name="basemap-url">` in `index.html`, and set explicit `Cache-Control` headers on static web assets so Safari does not mix cached PMTiles byte ranges across updates.
