---
'@ksojecki/transport-heat-map-server': minor
'@ksojecki/transport-heat-map-web': minor
'@ksojecki/transport-heat-map-shared': minor
---

Add a feature-flagged `GET /api/live-traffic` endpoint that serves current TRISTAR road intensities and transit delays from the collector database, and a `/live` page with a Live traffic menu item that appears only when the flag is on. Both are staging only.
