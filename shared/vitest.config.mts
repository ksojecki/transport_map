import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  test: {
    globals: true,
    fsModuleCachePath: fileURLToPath(new URL('./node_modules/.vitest-cache', import.meta.url)),
    environment: 'node',
    reporters: [
      'default',
      ...(process.env.CI ? ['github-actions'] : []),
      ['junit', { outputFile: './test-output/vitest/junit.xml' }],
    ],
    passWithNoTests: true,
  },
});
