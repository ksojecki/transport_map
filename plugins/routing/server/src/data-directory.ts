import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../');

export function resolveDataDirectory(): string {
  return resolve(process.env.TRANSPORT_HEAT_MAP_DATA_DIR ?? resolve(projectDirectory, 'data'));
}
