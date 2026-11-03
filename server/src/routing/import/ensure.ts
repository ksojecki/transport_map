import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { writeTimetableStore } from '../timetable-store/file.ts';
import { loadTimetableStore } from '../timetable-store/store.ts';

const logger = createRootLogger('transport-heat-map');

// The store is derived data: a missing, corrupt or old-format file is rebuilt, not repaired.
function storeProblem(path: string): string | undefined {
  if (!existsSync(path)) {
    return 'missing';
  }
  try {
    loadTimetableStore(readFileSync(path));
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export async function ensureData(directory: string, runImport: () => Promise<void>): Promise<void> {
  const database = join(directory, 'gtfs.sqlite');
  const store = join(directory, 'timetable.bin');
  if (!existsSync(database)) {
    logger.info(`GTFS database missing at ${database}; importing feeds.`);
    await runImport();
    return;
  }
  const problem = storeProblem(store);
  if (problem) {
    logger.info(
      `Timetable store at ${store} is unusable (${problem}); building it from ${database}.`,
    );
    writeTimetableStore(database, store);
  } else {
    logger.info(`GTFS data found in ${directory}; skipping import.`);
  }
}
