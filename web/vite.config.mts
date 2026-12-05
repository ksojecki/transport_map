/// <reference types='vitest' />
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { DEV_PORTS } from '@ksojecki/transport-heat-map-shared';
import { dynatraceJsAgentPlugin } from './dynatraceJsAgentPlugin';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

function readPort(value: string | undefined, fallback: number): number {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 ? port : fallback;
}

export default defineConfig(({ command, mode }) => {
  const nodeEnv = command === 'build' ? 'production' : (process.env.NODE_ENV ?? 'development');
  // Repository root first, then this package; the shell wins over both.
  const env = {
    ...loadEnv(mode, repositoryRoot, ''),
    ...loadEnv(mode, import.meta.dirname, ''),
    ...process.env,
  };
  const apiPort = readPort(env.PORT, DEV_PORTS.api);
  const webPort = readPort(env.WEB_PORT, DEV_PORTS.web);
  // The API serves HTTPS only when local certificate files exist; see server/src/platform/serverRuntime.ts.
  const apiHttps =
    env.HTTPS_KEY_PATH !== undefined ||
    existsSync(fileURLToPath(new URL('../.cert/localhost-key.pem', import.meta.url)));

  return {
    envDir: repositoryRoot,
    server: {
      port: webPort,
      host: 'localhost',
      proxy: {
        '/api': {
          target: `${apiHttps ? 'https' : 'http'}://localhost:${String(apiPort)}`,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: { port: webPort, host: 'localhost' },
    define: { 'process.env.NODE_ENV': JSON.stringify(nodeEnv) },
    plugins: [dynatraceJsAgentPlugin(env.VITE_DYNATRACE_JSAGENT_URL), react(), tailwindcss()],
    resolve: { dedupe: ['react', 'react-dom', 'react-router'] },
    build: {
      outDir: 'dist/client',
      emptyOutDir: true,
      reportCompressedSize: true,
      commonjsOptions: { transformMixedEsModules: true },
    },
    test: {
      fsModuleCachePath: fileURLToPath(new URL('./node_modules/.vitest-cache', import.meta.url)),
      // Full-suite runs slow these jsdom suites past the 5 s default.
      testTimeout: 15_000,
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/map/test-setup.ts'],
      reporters: [
        'default',
        ...(process.env.CI ? ['github-actions'] : []),
        ['junit', { outputFile: './test-output/vitest/junit.xml' }],
      ],
      include: ['src/**/*.{spec,test}.{ts,tsx}', 'dynatraceJsAgentPlugin.spec.ts'],
      passWithNoTests: true,
    },
  };
});
