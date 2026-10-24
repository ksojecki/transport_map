import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    conditions: ['@ksojecki/platform-source'],
  },
  test: {
    globals: true,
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
