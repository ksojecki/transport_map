# Tasks

## 0. Preflight

- [x] 0.1 Add the changeset for `@ksojecki/transport-heat-map-web` with a patch bump (`pnpm changeset`) and keep it with the change. Done as `.changeset/unslop-landing-page.md`, patch for the server, web and shared packages
- [x] 0.2 Verify that the purpose-ui 0.21.0 components this change uses (`Hero`, `Card`, `DescriptionList`, `Legend`) exist in `node_modules/@ksojecki/purpose-ui` before using them; stop and report if one is missing. Checked: `Hero` and `Card` in `dist/layout`, `DescriptionList` and `Legend` in `dist/data`
- [x] 0.3 Resolve the two open questions in `proposal.md` (the "103% more area" claim and the "Hi, I am Kamil." section) and record the decision here
  - (a) The "103% more area" claim has no source in the repository. Removed from the English and Polish `goodText`, with no test or translation references to update. The sibling "83% less area" claim in `weakText` has the same missing source. The user then decided to remove it too: removed from the English and Polish `weakText`, with no test or translation references to update.
  - (b) The "Hi, I am Kamil." section is kept and reworded without the greeting: English "This project is by Kamil. To learn more about him, click here.", Polish "Projekt jest autorstwa Kamila. Jeśli chcesz dowiedzieć się o nim więcej, kliknij tutaj." No new facts about the person are added.

## 1. Copy

- [x] 1.1 Rewrite the English locale title in `web/src/i18n/pages.ts` in English. Now "Do I have any bus?"
- [x] 1.2 Remove the "Do not become a slave to your car." line. The Polish equivalent in the lead ("Nie pozwól, abyś był niewolnikiem samochodu.") is removed too, to keep both locales in step
- [x] 1.3 Remove trailing periods from audience items, labels, buttons and headings; verify with a text search of the landing strings
  - Added Legend labels (`legendLabel`, `legendShort`, `legendMedium`, `legendLong`) in both locales for the `Legend` in 2.2

## 2. Hero and layout

- [x] 2.1 Replace the hand-written hero (`LandingPage.tsx` lines 96-158) with `Hero`; remove the pulsing `animate-ping` element. The location marker over the map is kept as a static stop marker
- [x] 2.2 Replace the decorative gradient bar (line 259) with `Legend`
- [x] 2.3 Replace the data credits block (lines 62-92) with `DescriptionList`
- [x] 2.4 Replace the audience boxes (lines 234-240) with a plain list with dividers
- [x] 2.5 Add the stop-marker and route-line detail where the page marks a location, with one size and color (`StopMarker` in `LandingPage.tsx`, used by every section and the hero figure)

## 3. Example card

- [x] 3.1 Change `ExampleCard.tsx` to `Card as="article"`; remove `shadow-md` (line 44, on the badge) and the `border-t-4` accent (line 49)
- [x] 3.2 Set the example heading weight to 500 (line 50)

## 4. Style cleanup

- [x] 4.1 Set heading weights to 400 or 500 (`LandingPage.tsx` lines 33 and 104). The hero title weight is set by `Hero`
- [x] 4.2 Remove `shadow-lg` (`LandingPage.tsx` lines 102 and 144) and the `border-l-4` callout (line 168)
- [x] 4.3 Replace `border-[6px]` (line 31) with `border-4`, `w-2.5` (line 120) with the hanging tab removed, and `top-[58%]` (line 153) with `top-3/5 left-3/5`. The fraction is 60% instead of 58%, a 2% shift of the location marker; a percentage cannot sit on the 4px grid
- [x] 4.4 Verify no uppercase tracked label remains in the landing components

## 5. Verification

- [x] 5.1 Confirm the features, content and section order match the pre-change page. Sections, lead, example cards, limits, data credits, author and closing band all kept, in the same order

## 6. Screenshot

- [x] 6.1 Capture a screenshot of the changed landing page (desktop and mobile), using synthetic data, and commit it under `docs/screenshots/` or attach it to the PR. Done as `docs/screenshots/unslop-landing-desktop.png` and `unslop-landing-mobile.png`, both rendered with headless Chrome. Mobile still overflows horizontally, the same as main; not caused by this change, see the PR

## 7. Final checks

- [x] 7.1 Run `pnpm run format:check`
- [x] 7.2 Run `pnpm run lint`
- [x] 7.3 Run `pnpm exec turbo run build test typecheck`
