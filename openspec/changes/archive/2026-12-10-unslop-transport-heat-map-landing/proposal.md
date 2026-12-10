## Why

The transport heat-map landing page looks generated: heavy headings, a gradient bar, a pulsing dot, glow-style shadows, boxed audience items and hand-written markup where `@ksojecki/purpose-ui` already has components. The English locale title is in Polish, and some copy is hype. The page should read like a transit map or timetable: plain, local and built around the heat-map figure.

## What Changes

- Redesign the landing page in `web/src/landing`:
  - Product: shows how well public transport serves an address.
  - Character: plain-spoken, map-like, local.
  - World: transit maps and timetables.
  - Moment: the heat-map figure.
  - Signature: one stop-marker and route-line detail, used the same way wherever a location is marked.
- Use purpose-ui components: `Hero` for the hero block, `Card as="article"` for the example, `DescriptionList` for the data credits, `Legend` in place of the decorative gradient bar.
- Remove the pulsing animation, glow and colored shadows, the thick left and top border callouts, and the boxed audience items.
- Use weights 400 and 500 only, sentence case headings, and values on the 4px grid.
- Fix the copy: English title, no hype line, no trailing periods on labels, buttons and headings.
- Keep the page's features, content and section order.

## Capabilities

### New Capabilities

- `transport-heat-map-landing`: the presentation and copy of the public landing page.

### Modified Capabilities

None.

## Impact

- `web/src/landing/LandingPage.tsx`, `ExampleCard.tsx`, `web/src/i18n/pages.ts`.
- No routing, API or data change. No new dependency.
- Does not ship user-facing behaviour changes beyond the visual and copy changes. Add a changeset for `@ksojecki/transport-heat-map-web` with a patch bump (`pnpm changeset`).

## Open Questions

- The "103% more area" claim in `pages.ts` (lines 23-24) has no source in this repository. Keep it with a cited source, or remove it. Decision needed before apply.
- The "Hi, I am Kamil." section. Keep it and reword it without the greeting, or drop it. Decision needed before apply.
