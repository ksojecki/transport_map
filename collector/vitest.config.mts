import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const sharedSourcePath = fileURLToPath(new URL('../shared/src/index.ts', import.meta.url));
const sharedPlacesSourcePath = fileURLToPath(new URL('../shared/src/places.ts', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@ksojecki\/transport-heat-map-shared\/places$/,
        replacement: sharedPlacesSourcePath,
      },
      { find: '@ksojecki/transport-heat-map-shared', replacement: sharedSourcePath },
    ],
  },
  test: {
    globals: true,
    fsModuleCachePath: fileURLToPath(new URL('./node_modules/.vitest-cache', import.meta.url)),
    environment: 'node',
    reporters: [
      'default',
      ...(process.env.CI ? ['github-actions'] : []),
      ['junit', { outputFile: './test-output/vitest/junit.xml' }],
    ],
    include: ['src/**/*.{spec,test}.ts'],
    passWithNoTests: true,
  },
});
