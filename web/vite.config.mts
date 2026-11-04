/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { webViteConfig } from '@ksojecki/platform-cli/vite';

export default defineConfig(({ command }) =>
  webViteConfig({
    appRoot: import.meta.dirname,
    command,
    projectId: 'transport-heat-map',
    plugins: [react(), tailwindcss()],
    projectRoot: 'apps/transport-heat-map',
    test: {
      // Full-workspace verify runs slow these jsdom suites past the 5 s default.
      testTimeout: 15_000,
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/map/test-setup.ts'],
      reporters: [
        'default',
        ...(process.env.CI ? ['github-actions'] : []),
        ['junit', { outputFile: './test-output/vitest/junit.xml' }],
      ],
      include: ['src/**/*.{spec,test}.{ts,tsx}'],
      passWithNoTests: true,
    },
  }),
);
