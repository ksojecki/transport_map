# Tasks

## 1. Preparation

- [x] 1.1 Create a branch from `main` and add a changeset (`pnpm changeset`) with a minor bump for server, web and shared. Verify: `pnpm changeset status` lists the three packages

## 2. Optional feeds

- [x] 2.1 Add the `optional` flag and make the import skip an optional feed that fails to download, lacks a table or column, has a bad row or is expired, with a warning and no leftover rows (`feeds.ts`, `rows.ts`, `services.ts`, `setup.ts`). Verify: `setup.spec.ts` covers each case, and a failing required feed still keeps the old data
- [x] 2.2 Compute the date cap from required feeds only. Verify: a test where an optional feed ends first keeps the longer range
- [x] 2.3 Add the four feeds from `design.md` decision 1. Verify: a test imports a feed with a byte order mark and only `calendar_dates.txt`
- [x] 2.4 Make `feeds-fingerprint.ts` write `<id>:unavailable` for an optional feed that fails, and still fail for a required one. Verify: a test covers both
- [x] 2.5 Run `heat-map-data.yml` on Sunday and Wednesday and update its comment. Verify: the cron is `0 3 * * 0,3`
- [x] 2.6 Use the operator's official Tczew feed instead of the unofficial one (design decision 1). Verify: a real import includes Tczew with line 50 and without a warning, and no trip of the technical line "PT" can be boarded

## 3. Region

- [x] 3.1 Set the new bounds in `shared/src/region.ts` and correct their comments. Verify: a test checks that Słupsk, Ustka, Miastko, Chojnice, Człuchów, Kwidzyn and Krynica Morska are inside both
- [x] 3.2 Filter POLREGIO stops by `TARGET_REGION_BOUNDS` and delete the radius code. Verify: `setup.spec.ts` keeps a Chojnice stop and drops one outside the region
- [x] 3.3 Update the bounds and sizes in `docs/address-index.md` and `docs/basemap.md`. Verify: no old coordinates remain in `docs/`

## 4. Reach per place

- [x] 4.1 Add the script that generates the place boundaries (design decisions 8 and 11) and commit its output. Verify: a test finds 123 gminas, compares the towns with the official TERYT list, and places a point in Słupsk, Bytów and a village in gmina Bytów in the right place
- [x] 4.2 Add the per-place calculation to `accessMetric.ts` without changing `accessFor`. Verify: tests cover own place first, order by km², a neighbour touched only by a walking circle, a start with no stops, and no other town reached
- [x] 4.3 Show the list in the desktop card and the mobile sheet: collapsed, the own place and the number of other towns; expanded, all rows. Use purpose-ui components. Verify: `ResultSummary.spec.tsx` covers both sizes and both languages
- [x] 4.4 Show the Tricity comparison only for starts in Gdańsk, Gdynia and Sopot. Verify: a test covers Gdańsk and Słupsk
- [x] 4.5 Measure the calculation for a 90-minute Gdańsk result. Verify: under 100 ms on the development machine
- [x] 4.6 Cut the place boundaries at the coastline in the generator and regenerate the file (design decision 12). Verify: a test counts open-Gulf cells toward no place, keeps points in the port and beach districts, and compares the land area of Gdańsk, Gdynia, Sopot and Hel with official figures

## 5. Sources and texts

- [x] 5.1 Add the four sources to `projectConfig.ts`, `MapLegend.tsx` and `LandingPage.tsx`, marking Bytów as unofficial. Verify: `MapLegend.spec.tsx` finds every source link
- [x] 5.2 Update the English and Polish texts that describe coverage (`i18n/pages.ts`, `map/i18n/`) and add the missing-carriers sentence. Keep "Tricity" where the benchmark comparison or Tricity examples are meant. Verify: `app.spec.tsx` and `MapPage.address.spec.tsx` pass with the new texts
- [x] 5.3 Update `README.md`, `AGENTS.md` and `docs/access-metrics.md`. Verify: sources, region and per-place reach are described
- [x] 5.4 Name the source in the "no timetable data" warning by its display name, and show the warning also when no stop is found near the start. Verify: a test covers a start whose only local source has no data on the chosen day
- [x] 5.5 Show the "no timetable data" warning of the four local sources only for starts within 15 km of their town (design decision 13). Verify: a test with MZK Wejherowo out of range shows the warning for a start in Wejherowo and in Rumia but not in Gdańsk, and a required source still warns everywhere

## 6. Verification with real data

- [x] 6.1 Import into a separate directory with `TRANSPORT_HEAT_MAP_DATA_DIR` so the current `data/` is untouched. Verify: all eight feeds are present; record stop and trip counts and `timetable.bin` size
- [x] 6.2 Check one address each in Wejherowo, Słupsk, Tczew, Bytów and Chojnice, plus Gdańsk. Verify: the first four use local buses, Chojnice uses POLREGIO, each start shows its own place first, and Gdańsk still shows the comparison
- [x] 6.3 Correct the documented container limit to 512 MiB and measure peak memory at that limit with 90-minute requests in Gdańsk and Słupsk. Verify: the peak is at most 440 MiB; otherwise stop and ask the owner. Record it in `docs/timetable-store.md`
- [x] 6.4 Take desktop and mobile screenshots of a Gdańsk and a Słupsk result with synthetic data for the pull request. Verify: the place list is visible in each
- [x] 6.5 Run `pnpm run format:check`, `pnpm run lint` and `pnpm exec turbo run build test typecheck`. Verify: all pass
