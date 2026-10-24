# @ksojecki/transport-heat-map-web

Client-only React 19 and Vite single-page app for Transport Heat Map. It composes the routing UI plugin and builds to `dist/client`. There is no server-side rendering or `build-server` task.

Styling uses Tailwind CSS and daisyUI. `src/styles.css` scans `libs/ui` and the project's plugin UI packages so their classes remain in the production CSS.

Layout and language: `layout/AppLayout.tsx` wraps routes in the shared `PublicLayout` with a language selector and data-source credits in the footer. `i18n/i18n.ts` registers English and Polish resources (shell plus routing UI).

## Commands

```sh
pnpm --filter=@ksojecki/transport-heat-map-web dev
pnpm --filter=@ksojecki/transport-heat-map-web build
pnpm --filter=@ksojecki/transport-heat-map-web typecheck
```
