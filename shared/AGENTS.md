# Routing shared

- Keep this package browser-safe: Zod and plain TypeScript only. No Node builtins, database drivers, or server packages; `tsconfig.lib.json` declares no Node types.
- Define request schemas and derive types with `z.infer`. Share response shapes as interfaces.
- Keep SQL row types and parser internals in `routing/server`.
- `src/index.ts` is the only public entrypoint.
