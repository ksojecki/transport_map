# Tasks

## 0. Preflight

- [ ] 0.1 Add the changeset for `@ksojecki/transport-heat-map-web` with a patch bump (`pnpm changeset`) and keep it with the change
- [ ] 0.2 Verify that the purpose-ui 0.21.0 components this change uses (`Hero`, `Card`, `DescriptionList`, `Legend`) exist in `node_modules/@ksojecki/purpose-ui` before using them; stop and report if one is missing
- [ ] 0.3 Resolve the two open questions in `proposal.md` (the "103% more area" claim and the "Hi, I am Kamil." section) and record the decision here

## 1. Copy

- [ ] 1.1 Rewrite the English locale title in `web/src/i18n/pages.ts` in English
- [ ] 1.2 Remove the "Do not become a slave to your car." line
- [ ] 1.3 Remove trailing periods from audience items, labels, buttons and headings; verify with a text search of the landing strings

## 2. Hero and layout

- [ ] 2.1 Replace the hand-written hero (`LandingPage.tsx` lines 96-158) with `Hero`; remove the pulsing `animate-ping` element
- [ ] 2.2 Replace the decorative gradient bar (line 259) with `Legend`
- [ ] 2.3 Replace the data credits block (lines 62-92) with `DescriptionList`
- [ ] 2.4 Replace the audience boxes (lines 234-240) with a plain list with dividers
- [ ] 2.5 Add the stop-marker and route-line detail where the page marks a location, with one size and color

## 3. Example card

- [ ] 3.1 Change `ExampleCard.tsx` to `Card as="article"`; remove `shadow-md` (line 44, on the badge) and the `border-t-4` accent (line 49)
- [ ] 3.2 Set the example heading weight to 500 (line 50)

## 4. Style cleanup

- [ ] 4.1 Set heading weights to 400 or 500 (`LandingPage.tsx` lines 33 and 104)
- [ ] 4.2 Remove `shadow-lg` (`LandingPage.tsx` lines 102 and 144) and the `border-l-4` callout (line 168)
- [ ] 4.3 Replace `border-[6px]` (line 31), `w-2.5` (line 120) and `top-[58%]` (line 153) with values on the 4px grid
- [ ] 4.4 Verify no uppercase tracked label remains in the landing components

## 5. Verification

- [ ] 5.1 Confirm the features, content and section order match the pre-change page

## 6. Screenshot

- [ ] 6.1 Capture a screenshot of the changed landing page (desktop and mobile), using synthetic data, and commit it under `docs/screenshots/` or attach it to the PR

## 7. Final checks

- [ ] 7.1 Run `pnpm run format:check`
- [ ] 7.2 Run `pnpm run lint`
- [ ] 7.3 Run `pnpm exec turbo run build test typecheck`
