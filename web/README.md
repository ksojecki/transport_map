# @ksojecki/transport-heat-map-web

Client-only React 19 and Vite single-page app for Czy mam jakiś autobus?. It renders the map UI and builds to `dist/client`. There is no server-side rendering or `build-server` task.

Styling uses Tailwind CSS and daisyUI. `src/styles.css` scans the installed `@ksojecki/purpose-ui` package's `dist` directory and `libs/web-platform/src` so their classes remain in the production CSS.

Layout and language: `layout/AppLayout.tsx` wraps routes in the shared `PublicLayout` with a language selector and data-source credits in the footer. `i18n/i18n.ts` registers English and Polish resources (shell plus map UI).

Consent and privacy: a consent banner asks visitors to accept or reject the optional Dynatrace usage statistics; the footer reopens the settings. The privacy policy is served at `/privacy` (`pages/PrivacyPolicyPage.tsx`).

## Commands

```sh
pnpm --filter=@ksojecki/transport-heat-map-web dev
pnpm --filter=@ksojecki/transport-heat-map-web build
pnpm --filter=@ksojecki/transport-heat-map-web typecheck
```
