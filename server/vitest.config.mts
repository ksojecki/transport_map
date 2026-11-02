import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const serverPlatformLoggerSourcePath = fileURLToPath(
  new URL('../../../libs/server-platform/src/lib/logger.ts', import.meta.url),
);
const platformSharedSourcePath = fileURLToPath(
  new URL('../../../libs/shared/src/index.ts', import.meta.url),
);
const sharedSourcePath = fileURLToPath(new URL('../shared/src/index.ts', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@ksojecki/platform-server-platform/logger': serverPlatformLoggerSourcePath,
      '@ksojecki/platform-shared': platformSharedSourcePath,
      '@ksojecki/transport-heat-map-shared': sharedSourcePath,
    },
    conditions: ['@ksojecki/platform-source'],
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
