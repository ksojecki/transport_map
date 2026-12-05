import path from 'node:path';

const shellQuotedFiles = (files) =>
  files.map((file) => JSON.stringify(path.relative(process.cwd(), file))).join(' ');

export default {
  '*': () => 'pnpm run typecheck',
  '*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}': (files) => [
    `pnpm exec oxlint --fix --deny-warnings --config .oxlintrc.json ${shellQuotedFiles(files)}`,
    `pnpm exec oxfmt --write ${shellQuotedFiles(files)}`,
  ],
  '*.{json,jsonc,md,mdx,yml,yaml,css,html}': (files) =>
    `pnpm exec oxfmt --write --no-error-on-unmatched-pattern ${shellQuotedFiles(files)}`,
};
