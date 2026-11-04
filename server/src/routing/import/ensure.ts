import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import {
  generateAccessBenchmarks,
  isBenchmarksFresh,
  type AccessBenchmarkOptions,
} from '../coverage/generate-access-metrics.ts';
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

type Generate = (options: AccessBenchmarkOptions) => Promise<void>;

function refreshStore(directory: string, database: string, store: string) {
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

// A rebuilt store has a new hash, so the benchmarks are stale and regenerate here too.
async function refreshBenchmarks(store: string, benchmarks: string, generate: Generate) {
  if (isBenchmarksFresh(store, benchmarks)) {
    return;
  }
  logger.info(`Generating access benchmarks at ${benchmarks} (takes several minutes).`);
  await generate({ storePath: store, outputPath: benchmarks });
}

export async function ensureData(
  directory: string,
  runImport: () => Promise<void>,
  generate: Generate = generateAccessBenchmarks,
): Promise<void> {
  const database = join(directory, 'gtfs.sqlite');
  if (!existsSync(database)) {
    logger.info(`GTFS database missing at ${database}; importing feeds.`);
    await runImport();
    return;
  }
  const store = join(directory, 'timetable.bin');
  refreshStore(directory, database, store);
  await refreshBenchmarks(store, join(directory, 'access-benchmarks.json'), generate);
}
