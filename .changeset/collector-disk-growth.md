---
'@ksojecki/transport-heat-map-collector': patch
---

The collector database grows about 40% slower: an index that every poll bloated is gone, and the daily cleanup now keeps up with workday traffic.
