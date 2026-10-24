# Routing UI

- Depend on `routing/shared` for contracts. Do not import `routing/server`, database drivers, or Node builtins.
- Use `@ksojecki/platform-ui` and daisyUI for controls; use Tailwind utilities for layout. Do not duplicate shared visual patterns locally.
- Keep form state and component props UI-only. Import Leaflet CSS from this package, not from the web app.
- Add every user-facing string to both `src/i18n/en.ts` and `pl.ts`. Keep the `gdansk-transit-*` localStorage keys for saved addresses.
- `src/index.ts` is the only public entrypoint.
