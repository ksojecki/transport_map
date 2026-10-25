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
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/routing/test-setup.ts'],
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
