import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { resolveDataDirectory } from '../data-directory.ts';

const logger = createRootLogger('transport-heat-map');
const database = join(resolveDataDirectory(), 'gtfs.sqlite');

if (existsSync(database)) {
  logger.info(`GTFS database found at ${database}; skipping import.`);
} else {
  logger.info(`GTFS database missing at ${database}; importing feeds.`);
  const { main } = await import('./setup.ts');
  await main();
}
