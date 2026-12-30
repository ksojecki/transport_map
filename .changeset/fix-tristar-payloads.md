---
'@ksojecki/transport-heat-map-server': patch
'@ksojecki/transport-heat-map-collector': patch
---

Fix TRISTAR collector parsing to match the live payloads: read weather readings from `weather_stations_data`, accept empty `messages` bodies, and take station names and coordinates from the real response shape.
