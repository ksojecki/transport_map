# Design

## Context

- `importTables` and the calendar functions loop over the constant `feeds` list, and any feed error aborts the import.
- `coverageCap` cuts the whole timetable to the feed that ends first.
- Feeds checked on 2026-12-30: Wejherowo ends 2027-12-31, Słupsk 2027-02-28, Tczew 2027-02-10, Bytów 2027-01-09 (a 14-day window generated on 2026-12-27). ZTM Gdańsk ends 2027-01-13. All four new feeds have the columns the importer requires.
- `accessFor` counts reach only inside a fixed Tricity box, so an address in Słupsk would get 0 km² and 0 districts. The web app calls it on every change of the journey limit.
- Memory: 512 MiB container (the limit in `deploy-cloud-run.yml`), 96 MB heap. The docs said 256 MB until this change; the app already filled that limit before it, without crashing. Corrected by the owner's decision on 2026-12-31. `docs/timetable-store.md` requires a cgroup measurement when allocation grows.

## Goals / Non-Goals

**Goals:** one place that says whether a feed is required; no new services or dependencies; no change to the timetable store format.

**Non-Goals:** merging duplicate stops between carriers (walking transfers already connect them), realtime data, and a lower minimum zoom.

## Decisions

**1. An `optional` flag in `feeds.ts`.** The four new entries carry `optional: true`.

| Feed        | URL                                            |
| ----------- | ---------------------------------------------- |
| `wejherowo` | `https://mkuran.pl/gtfs/wejherowo.zip`         |
| `slupsk`    | `https://data.odt.org.pl/gtfs/slupsk-gtfs.zip` |
| `tczew`     | the operator's file, see below                 |
| `bytow`     | `https://files.girlc.at/gtfs/bytow.zip`        |

Słupsk uses the ODT mirror because the official link contains the publication date and changes with each release. Both files were byte-identical on 2026-12-30.

Tczew uses the GTFS file of its operator, Relobus, on `time4busplatform.com`. The city links it on its [open data page](https://komunikacja.tczew.pl/17-2/), with the access key in the address, so the key is public and stays in `feeds.ts`. If the city changes the key, the feed is skipped with a warning until the address is updated. Alternatives rejected: the city's own file covers three months, but its address changes with each release and it lacks line 50 to Gdańsk; the unofficial `files.girlc.at` file covers 14 days. Decided by the owner on 2026-12-30.

**2. A skipped feed is removed from the import's sources.** Later steps loop over the feeds that still have source files. Table and header checks for an optional feed run before any of its rows are written; an expired one has its calendar rows deleted. A row-level parse error in an optional feed also removes all of that feed's rows. Alternative rejected: importing each feed into its own database, which is more code for the same result.

**3. Only required feeds set the date cap.** Otherwise the Bytów window would shorten the range for everyone. The cost: on the last days of the range Bytów can lack buses.

**4. The data build runs on Sunday and Wednesday.** This limits the gap from decision 3. The fingerprint uses `<id>:unavailable` for an optional feed that cannot be downloaded, so the workflow continues and rebuilds when it returns. The image build imports the archives that the fingerprint step saved, not a second download, so a feed that fails only in the second download cannot land in an image under the healthy key.

**5. Bounds.** `TARGET_REGION_BOUNDS` becomes south 53.45, west 16.65, north 55.25, east 20.2. `MAP_BOUNDS` becomes south 53.45, west 16.65, north 54.9, east 19.7. The voivodeship spans about 53.49-54.84 N and 16.69-19.65 E. A rectangle also contains parts of neighbouring voivodeships; that is accepted, as today. The address extract is already the whole voivodeship.

**6. POLREGIO uses `TARGET_REGION_BOUNDS`** instead of its own centre and radius, which removes the distance function.

**7. Reach per place is computed in the browser from boundary polygons.** The card already recalculates when the user moves the journey limit, so no API change is needed. `accessMetric.ts` keeps its 100 m grid, but runs it once per place, over that place's bounding box, and counts only cells inside the boundary. The Tricity box stays for the benchmark comparison, so existing benchmark files remain valid.

**8. Places are towns, plus the remainder of each gmina.** Every town in the voivodeship is a place. A gmina without its towns is a place too, used only as the user's own place when they start in a village. Each point in the voivodeship therefore belongs to exactly one place. Alternative rejected: listing every gmina, because one train ride would add many small rural rows.

**9. A town counts as reached when a stop the user can get to lies inside it.** Overlap of a walking circle alone does not count, or neighbouring towns would appear because of a sliver of land.

**10. Rows are sorted by reachable km², with the share of the town's area shown beside it.** Sorting by share would put the smallest towns first. Ties are sorted by name.

**11. Boundaries are one generated file in the repository.** A script builds it from OpenStreetMap: `admin_level` 7 for gminas and 8 for towns inside urban-rural gminas. On 2026-12-30 OpenStreetMap held 123 level-7 units for the voivodeship, and all 12 sampled towns had a level-8 boundary. Outlines are simplified to about 50 m and loaded only on the map page. Boundaries rarely change, so the file is not part of the weekly build. Alternative rejected: circles around town centres, which make the share of area meaningless.

**12. Places end at the coastline.** Administrative boundaries include internal sea waters: Gdańsk covers 681 km² inside its boundary, most of it the Gulf, so its share would look far too low. The generator therefore stores the OpenStreetMap coastline next to the boundaries, and both km² and share count only cells inside the place and on land. The start and the stops are still matched to the administrative boundary, so piers and quays belong to their town. Lakes, rivers and forests still count. The Tricity comparison keeps its existing method, because changing it would invalidate the benchmark files, so its km² can differ slightly from the list. Decided by the owner on 2026-12-30.

**13. A local source's "no timetable data" warning appears only for starts within 15 km of its town.** MZK Wejherowo has no trips in January 2027, so without a limit every search in the region would repeat that warning all month. `projectConfig.ts` holds one centre point for each of the four local sources; 15 km takes in the neighbouring places their buses serve, such as Rumia; only line 50 from Tczew to Gdańsk goes further. ZIM Słupsk does not serve Ustka, 17 km away, so starts there get no warning about it. Gdańsk, Gdynia, SKM and POLREGIO always warn. The cost: someone travelling from Gdańsk to Wejherowo is not told that local buses are missing there. Decided by the owner on 2026-12-31.

## Risks / Trade-offs

- [Memory exceeds 512 MiB] → measure the built image before merging; stop and ask the owner if the peak is above 440 MiB.
- [Community feeds stop updating] → they are optional; the warning in the build log is the only signal.
- [One failed download removes a town until the next build] → accepted; the next run is at most four days later, or it can be started by hand.
- [The base map grows, by area about 2.8 times from 10 MB] → it is streamed from disk; record the measured size.
- [Areas served only by PKS look unreachable] → stated on the landing page.
- [Per-place calculation slows the journey-limit slider] → places whose bounding box no circle touches are skipped; the target is under 100 ms for a 90-minute Gdańsk result.
- [The share includes forests and inland water inside a town, so 100% is not realistic] → the label says "of the town's area".

## Migration Plan

Merging changes the importer code, so the next data build creates a new image. The address index and basemap stages build on the `build` stage, which copies the whole repository, so they are rebuilt with the new bounds. Rollback: revert the commit and redeploy the previous image.
