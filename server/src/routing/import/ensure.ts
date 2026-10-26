import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { writeTimetableStore } from '../timetable-store-file.ts';

const logger = createRootLogger('transport-heat-map');

export async function ensureData(directory: string, runImport: () => Promise<void>): Promise<void> {
  const database = join(directory, 'gtfs.sqlite');
  const store = join(directory, 'timetable.bin');
  if (!existsSync(database)) {
    logger.info(`GTFS database missing at ${database}; importing feeds.`);
    await runImport();
  } else if (!existsSync(store)) {
    logger.info(`Timetable store missing at ${store}; building it from ${database}.`);
    writeTimetableStore(database, store);
  } else {
    logger.info(`GTFS data found in ${directory}; skipping import.`);
  }
}
