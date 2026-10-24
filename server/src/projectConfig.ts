import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectConfig = {
  projectId: 'transport-heat-map',
  defaultPort: 3300,
  defaultHost: '0.0.0.0',
  webDirectory: resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist/client'),
} as const;
