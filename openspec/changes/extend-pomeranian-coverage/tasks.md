# Tasks

## 1. Preparation

- [ ] 1.1 Create a branch from `main` and add a changeset (`pnpm changeset`) with a minor bump for server, web and shared. Verify: `pnpm changeset status` lists the three packages

## 2. Optional feeds

- [ ] 2.1 Add the `optional` flag and make the import skip an optional feed that fails to download, lacks a table or column, has a bad row or is expired, with a warning and no leftover rows (`feeds.ts`, `rows.ts`, `services.ts`, `setup.ts`). Verify: `setup.spec.ts` covers each case, and a failing required feed still keeps the old data
- [ ] 2.2 Compute the date cap from required feeds only. Verify: a test where an optional feed ends first keeps the longer range
- [ ] 2.3 Add the four feeds from `design.md` decision 1. Verify: a test imports a feed with a byte order mark and only `calendar_dates.txt`
- [ ] 2.4 Make `feeds-fingerprint.ts` write `<id>:unavailable` for an optional feed that fails, and still fail for a required one. Verify: a test covers both
- [ ] 2.5 Run `heat-map-data.yml` on Sunday and Wednesday and update its comment. Verify: the cron is `0 3 * * 0,3`

## 3. Region

- [ ] 3.1 Set the new bounds in `shared/src/region.ts` and correct their comments. Verify: a test checks that Słupsk, Ustka, Miastko, Chojnice, Człuchów, Kwidzyn and Krynica Morska are inside both
- [ ] 3.2 Filter POLREGIO stops by `TARGET_REGION_BOUNDS` and delete the radius code. Verify: `setup.spec.ts` keeps a Chojnice stop and drops one outside the region
- [ ] 3.3 Update the bounds and sizes in `docs/address-index.md` and `docs/basemap.md`. Verify: no old coordinates remain in `docs/`

## 4. Reach per place

- [ ] 4.1 Add the script that generates the place boundaries (design decisions 8 and 11) and commit its output. Verify: a test finds 123 gminas, compares the towns with the official TERYT list, and places a point in Słupsk, Bytów and a village in gmina Bytów in the right place
- [ ] 4.2 Add the per-place calculation to `accessMetric.ts` without changing `accessFor`. Verify: tests cover own place first, order by km², a neighbour touched only by a walking circle, a start with no stops, and no other town reached
- [ ] 4.3 Show the list in the desktop card and the mobile sheet: collapsed, the own place and the number of other towns; expanded, all rows. Use purpose-ui components. Verify: `ResultSummary.spec.tsx` covers both sizes and both languages
- [ ] 4.4 Show the Tricity comparison only for starts in Gdańsk, Gdynia and Sopot. Verify: a test covers Gdańsk and Słupsk
- [ ] 4.5 Measure the calculation for a 90-minute Gdańsk result. Verify: under 100 ms on the development machine

## 5. Sources and texts

- [ ] 5.1 Add the four sources to `projectConfig.ts`, `MapLegend.tsx` and `LandingPage.tsx`, marking Tczew and Bytów as unofficial. Verify: `MapLegend.spec.tsx` finds every source link
- [ ] 5.2 Update the English and Polish texts that describe coverage (`i18n/pages.ts`, `map/i18n/`) and add the missing-carriers sentence. Keep "Tricity" where the benchmark comparison or Tricity examples are meant. Verify: `app.spec.tsx` and `MapPage.address.spec.tsx` pass with the new texts
- [ ] 5.3 Update `README.md`, `AGENTS.md` and `docs/access-metrics.md`. Verify: sources, region and per-place reach are described

## 6. Verification with real data

- [ ] 6.1 Import into a separate directory with `TRANSPORT_HEAT_MAP_DATA_DIR` so the current `data/` is untouched. Verify: all eight feeds are present; record stop and trip counts and `timetable.bin` size
- [ ] 6.2 Check one address each in Wejherowo, Słupsk, Tczew, Bytów and Chojnice, plus Gdańsk. Verify: the first four use local buses, Chojnice uses POLREGIO, each start shows its own place first, and Gdańsk still shows the comparison
- [ ] 6.3 Measure peak memory in a 256 MB container with 90-minute requests in Gdańsk and Słupsk. Verify: the peak is at most 220 MiB; otherwise stop and ask the owner. Record it in `docs/timetable-store.md`
- [ ] 6.4 Take desktop and mobile screenshots of a Gdańsk and a Słupsk result with synthetic data for the pull request. Verify: the place list is visible in each
- [ ] 6.5 Run `pnpm run format:check`, `pnpm run lint` and `pnpm exec turbo run build test typecheck`. Verify: all pass
