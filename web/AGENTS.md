# Transport Heat Map web

- Client-only SPA: do not add SSR entrypoints or a `build-server` task. The server hosts `dist/client` as static files.
- Keep `src` limited to shell files (`main.tsx`, `entry-client.tsx`, `routes.tsx`, `layout/`, `i18n/`, `assets/`, `projectConfig.ts`, `styles.css`). Put map and routing UI in `plugins/routing/ui`.
- Use `@ksojecki/platform-ui` and daisyUI for controls, and Tailwind utilities for layout. Do not import server packages.
- The shell is auth-free (`PublicLayout`, `LanguageSwitcher` from `platform-web-platform`). English and Polish layout strings live in `i18n/i18n.ts`; the language is detected from `navigator.languages` and an explicit choice is stored in `localStorage`.
- Dev port `4500` proxies `/api` to the server on `3300`.
