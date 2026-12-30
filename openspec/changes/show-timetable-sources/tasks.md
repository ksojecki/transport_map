# Tasks

## 1. Preparation

- [ ] 1.1 After `extend-pomeranian-coverage` is merged, create a branch from `main` and add a changeset (`pnpm changeset`) with a minor bump for server, web and shared. Verify: `pnpm changeset status` lists the three packages

## 2. API

- [ ] 2.1 Add the response contract in `shared/src` and `GET /api/sources` in `routing/api/plugin.ts`, computed once at startup. Verify: a plugin test checks dates and stop counts for two providers and that an absent provider is not returned

## 3. Page

- [ ] 3.1 Extend the source list in `projectConfig.ts` with area and official flag, and make the landing page and map credits read it instead of their own label lists. Verify: existing credit tests pass
- [ ] 3.2 Add the sources page with English and Polish texts, the unavailable and failed-request states, and the list of missing carriers. Verify: page tests cover an available, an unofficial and an unavailable source, and a failed request
- [ ] 3.3 Replace the `/sources` redirect with the page and link it from the map credits and the landing page. Verify: route and `MapLegend.spec.tsx` tests check the links

## 4. Finish

- [ ] 4.1 Describe the page and route in `README.md`. Verify: both are mentioned
- [ ] 4.2 Take desktop and mobile screenshots with synthetic data for the pull request. Verify: the table is readable at 375 px width
- [ ] 4.3 Run `pnpm run format:check`, `pnpm run lint` and `pnpm exec turbo run build test typecheck`. Verify: all pass
