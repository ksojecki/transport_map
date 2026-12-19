---
'@ksojecki/transport-heat-map-web': patch
---

Align the Leaflet map container's inset `:focus-visible` ring with `--focus-ring-color` (`3px` inset) and raise selector specificity to `.leaflet-container[tabindex]:focus-visible` so the map's left focus border is not clipped by the `overflow-hidden` wrapper.
