---
'@ksojecki/transport-heat-map-server': patch
'@ksojecki/transport-heat-map-web': patch
'@ksojecki/transport-heat-map-shared': patch
---

Build, release and deploy from ksojecki/transport_map instead of the web-projects monorepo. The server reports `service.version` to Dynatrace and takes the browser agent origins for its Content Security Policy from `DT_RUM_SCRIPT_ORIGIN` and `DT_RUM_BEACON_ORIGIN`. The settings menu uses `ColorSchemeOptions` and `LanguageSwitcher` from `@ksojecki/purpose-ui` 0.17.0.
