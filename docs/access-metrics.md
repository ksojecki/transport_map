# Access metrics

`data/access-benchmarks.json` benchmarks Tricity districts: reachable km² and districts reached from each district centre, for one workday and one Sunday. It is generated from the timetable store and is not committed.

- When it is generated: every timetable build (`setup:import`, which runs `import/setup.ts`) writes `access-benchmarks.json` into the stage before publishing, so it is swapped in together with `gtfs.sqlite` and `timetable.bin`; a failed generation keeps the previous files. `setup:ensure` (`ensure.ts`) regenerates it when it is missing or stale, including after a store rebuild. Generation takes about six minutes.
- Freshness: the file stores the store hash, so `isBenchmarksFresh` is the only check. Rebuilding an identical store keeps the file valid.
- Manual run: `pnpm --filter=@ksojecki/transport-heat-map-server run build && pnpm --filter=@ksojecki/transport-heat-map-server run setup:access-metrics [-- --workday=YYYY-MM-DD --sunday=YYYY-MM-DD]`. It reads `data/timetable.bin` and writes `data/access-benchmarks.json` (both under `TRANSPORT_HEAT_MAP_DATA_DIR` when set). Without dates it picks the next Wednesday and Sunday within the feed coverage. `--store=PATH` and `--out=PATH` override the input store and output file.
- Parallel generation: each of the 12 (walk, transfers, day) combinations runs in its own `node:worker_threads` worker, at most one per core (`generate-access-worker.ts`, `access-day-pool.ts`); the output is identical to a sequential run, and the CLI prints the total elapsed time.
- Shipping: the `transport-heat-map-release` image copies the file from `gtfs-import`. The `transport-heat-map` image copies it from the `gtfs-data` context when present. The server reads it at startup from the data directory (`accessBenchmarksPath` overrides the path); a missing or invalid file logs a warning and the route answers 404.
- Runtime API: `GET /api/access-benchmarks?journeyLimit=&walkMinutes=&includeTransfers=true|false` returns the slim view of one variant: `best` district, `average` and `districtCount` per day, never the per-district list. 400 for an invalid query, 404 when no variant matches or no file is loaded.
- Variants: walk 5, 10 and 15 minutes × transfers on/off × journey limit 20, 30, 60 and 90 minutes. Minimum transfer is 2 minutes and rail is included. Each variant holds a `workday` and a `sunday` block.
- The file stores `storeSha256` (the timetable store header hash). `isBenchmarksFresh(storePath, benchmarksPath)` reports whether it still matches the store.
- Each district is tried at 00:00, 06:00, 08:00, 10:00, 13:00, 16:00, 18:00 and 20:00. Coverage runs once per departure at the largest limit; smaller limits are derived from that run. The best departure (largest area, then most districts) is kept per district and limit with its `bestTime`. `best` is the top district and `average` the mean of the per-district bests.
- Area (`shared/src/accessMetric.ts`) is the union of the origin walk circle and every reached stop's walking circle on a 100 m grid, clipped to the Tricity box (bay water inside circles counts). A district is reached when its centre lies in one of these circles.
- District centres (`shared/src/tricityDistricts.ts`) are hand-placed, not polygon centroids. A centre with no stop within walking range starts from the nearest stop within 1.5 km.
- Saturday is not benchmarked.

## In the UI

- The mobile sheet header keeps the one-line summary (area, districts, journey limit). The desktop card is one compact row by default: the reachable area and the districts reached (`x/total`), each with a bar showing its share of the best district and a tick at the Tricity average.
- Expanding the card replaces the row with a block per figure: the value, the difference to average, the bar, and a legend with your value, the average and the best. Without a benchmark (Saturdays, rail off, or no precomputed variant) the figures show only their own values; the comparison comes from `useAccessBenchmark`.
