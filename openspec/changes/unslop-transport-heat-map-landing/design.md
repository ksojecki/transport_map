## Context

The landing page is a React component tree in `web/src/landing`. Its copy lives in `web/src/i18n/pages.ts`. The current file set has these known issues:

- `font-black` and `font-extrabold` on headings (`LandingPage.tsx` lines 33 and 104, `ExampleCard.tsx` line 50).
- A decorative gradient bar (`LandingPage.tsx` line 259) and a pulsing `animate-ping` element (line 153).
- Glow-style shadows (`shadow-lg` at lines 102 and 144, `shadow-md` at `ExampleCard.tsx` line 44).
- Thick callouts (`border-l-4` at `LandingPage.tsx` line 168, `border-t-4` at `ExampleCard.tsx` line 49).
- Boxed audience items (`LandingPage.tsx` lines 234-240).
- Off-grid values: `border-[6px]` (line 31), `w-2.5` (line 120), `top-[58%]` (line 153).
- Hand-written hero (lines 96-158), example box, and data credits (lines 62-92) where purpose-ui has components.

## Decisions

### Direction

The page follows one idea: a transit map. Sections are plain blocks on the page background, separated by spacing and thin dividers. The heat-map figure is the only strong visual. The signature detail is one stop marker with a route line. It appears wherever the page marks a place, with the same size and color.

### Components

- The hero uses `Hero` from `@ksojecki/purpose-ui`. Layout and typography come from the component, not from local classes.
- The example uses `Card as="article"`, because it is a repeated item. Remove its shadow.
- Data credits use `DescriptionList`.
- The gradient bar becomes `Legend`, which explains the heat-map colors.
- Audience items become a plain list with dividers, not boxes.

The apply step checks each component name against the installed `@ksojecki/purpose-ui` 0.21.0 exports before use. If a name is missing, the apply step stops and reports it. It does not write a local replacement.

### Style rules

- Font weights 400 and 500 only.
- Sentence case headings. No uppercase tracked labels.
- No gradients, glows or colored shadows. No looping motion.
- Spacing and sizes on the 4px grid. No arbitrary values such as `border-[6px]` or `top-[58%]`.

### Copy

- The English locale title is rewritten in English.
- The "Do not become a slave to your car." line is removed.
- Audience items and headings have no trailing periods.
- The two open questions in the proposal (the "103% more area" figure and the "Hi, I am Kamil." section) are resolved before apply. Until then, these lines stay as they are.

## Risks / Trade-offs

- A plainer page may read as less finished. The stop-marker signature and the heat-map figure carry the identity instead of weight and shadow.
- Removing the "103% more area" claim without a source loses one talking point. Keeping it with a source keeps the claim honest.
