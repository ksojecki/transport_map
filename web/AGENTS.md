# Czy mam jakiś autobus? (transport-heat-map) web

- Client-only SPA: do not add SSR entrypoints or a `build-server` task. The server hosts `dist/client` as static files.
- Keep shell files (`main.tsx`, `entry-client.tsx`, `routes.tsx`, `layout/`, `landing/`, `sources/`, `i18n/`, `assets/`, `projectConfig.ts`, `styles.css`) at the top of `src`. Map UI lives in `src/map` (Leaflet drawing in `map/draw`); `landing/` and `sources/` hold one page each. Licence credits (OpenStreetMap, Protomaps, timetable operators, and the POLREGIO S.A. notice its licence requires) live in `map/components/MapLegend.tsx`; keep them visible when the legend is collapsed.
- Use `@ksojecki/purpose-ui` and daisyUI for controls, and Tailwind utilities for layout. Do not import server packages.
- The shell is auth-free: `layout/PublicLayout.tsx` wraps the purpose-ui `PublicLayout`, and the Settings menu uses `LanguageSwitcher` and `ColorSchemeOptions` from `@ksojecki/purpose-ui`. English and Polish layout strings live in `i18n/i18n.ts`; the language is detected from `navigator.languages` and an explicit choice is stored in `localStorage`.
- Dev port `4500` proxies `/api` to the server on `3300`.
- Consent: `layout/ConsentControls.tsx` shows the `ConsentBanner` until a choice is stored under `projectConfig.consentStorageKey` and mounts the `ConsentSettings` dialog; the layout owns its open state and the footer's "Privacy settings" button opens it. `consent/useConsent.ts` drives the Dynatrace browser agent (opt-in, off by default). Texts live in `i18n/privacy/` and the policy page in `pages/PrivacyPolicyPage.tsx`; keep the policy in step with the data the app stores.
- Before adding or changing anything drawn on a map, read `../docs/map-styling.md`, and check both themes.
