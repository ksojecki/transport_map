import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { resolveDataDirectory } from '../data-directory.ts';
import { writeTimetableStore } from '../timetable-store/file.ts';
import {
  generateAccessBenchmarks,
  type AccessBenchmarkOptions,
} from '../coverage/generate-access-metrics.ts';
import { collectFeedFiles, type SourceFiles } from './feeds.ts';
import { createSchema } from './schema.ts';
import { polregioSections } from './polregio.ts';
import { importTables, type ImportContext } from './rows.ts';
import {
  coverageCap,
  importWindow,
  markActiveServices,
  pruneToWindow,
  skipExpiredFeeds,
} from './services.ts';
import { logger, skipFeed } from './skip-feed.ts';
import { publish } from './publish.ts';
import { inTransaction } from './sequence.ts';

export { serviceRunsOnDate } from './services.ts';

type Job = {
  dataDir: string;
  generate: (options: AccessBenchmarkOptions) => Promise<void>;
  importedAt: Date;
  sourceFiles?: SourceFiles;
  today: string;
  windowStart: string;
};

/** Collects the feed files and the polregio section map that the import reads from. */
async function loadContext(db: Database.Database, stage: string, job: Job): Promise<ImportContext> {
  // A copy: skipped feeds are removed from it.
  const sources: SourceFiles = new Map(job.sourceFiles);
  await collectFeedFiles(stage, sources, !job.sourceFiles, skipFeed);
  return {
    db,
    sources,
    polregio: await polregioSections(sources.get('polregio')!),
    importedAt: job.importedAt.toISOString(),
  };
}

/** Imports the calendars, caps the date range, then imports the rows of the services inside it. */
async function importFeeds(db: Database.Database, ctx: ImportContext, job: Job) {
  db.exec(
    'CREATE TEMP TABLE active_services(provider TEXT, service_id TEXT, PRIMARY KEY(provider, service_id))',
  );
  await inTransaction(db, () =>
    importTables(ctx, ['calendar', 'calendar_dates', 'feed_info'], false),
  );
  skipExpiredFeeds(db, ctx.sources, job.today);
  const cap = coverageCap(db, job.today);
  markActiveServices(db, job.windowStart, cap);
  await inTransaction(db, () =>
    importTables(ctx, ['trips', 'stop_times', 'routes', 'stops'], true),
  );
  await inTransaction(db, async () => pruneToWindow(db, job.windowStart, cap));
}

/** Fills the staging database and writes the timetable store next to it. */
async function buildDatabase(db: Database.Database, stage: string, job: Job) {
  await mkdir(join(stage, 'gtfs'), { recursive: true });
  createSchema(db);
  const ctx = await loadContext(db, stage, job);
  await importFeeds(db, ctx, job);
  const imported = db.prepare('SELECT provider FROM feeds').all().length;
  db.close();
  // A build failure aborts before publish, so the previous files stay.
  writeTimetableStore(join(stage, 'gtfs.sqlite'), join(stage, 'timetable.bin'));
  // Benchmarks are derived from the store, so they are regenerated for every build.
  await job.generate({
    storePath: join(stage, 'timetable.bin'),
    outputPath: join(stage, 'access-benchmarks.json'),
  });
  return imported;
}

async function publishStage(stage: string, dataDir: string, imported: number) {
  await publish(
    stage,
    join(dataDir, 'gtfs.sqlite'),
    join(dataDir, 'timetable.bin'),
    join(dataDir, 'access-benchmarks.json'),
  );
  await rm(join(dataDir, 'gtfs'), { recursive: true, force: true });
  logger.info(`Imported ${imported} GTFS feeds into ${join(dataDir, 'gtfs.sqlite')}`);
}

async function createStage(dataDir: string): Promise<string> {
  await mkdir(dataDir, { recursive: true });
  return mkdtemp(join(dataDir, '.setup-'));
}

export async function main(
  options: {
    now?: Date;
    dataDirectory?: string;
    sourceFiles?: SourceFiles;
    generate?: (options: AccessBenchmarkOptions) => Promise<void>;
  } = {},
): Promise<void> {
  const dataDir = options.dataDirectory ?? resolveDataDirectory();
  const importedAt = options.now ?? new Date();
  const { today, windowStart } = importWindow(importedAt);
  const stage = await createStage(dataDir);
  const db = new Database(join(stage, 'gtfs.sqlite'));
  try {
    const job: Job = {
      dataDir,
      generate: options.generate ?? generateAccessBenchmarks,
      importedAt,
      sourceFiles: options.sourceFiles,
      today,
      windowStart,
    };
    const imported = await buildDatabase(db, stage, job);
    await publishStage(stage, dataDir, imported);
  } finally {
    if (db.open) {
      db.close();
    }
    await rm(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    logger.error({ err: error }, 'GTFS import failed');
    process.exitCode = 1;
  });
}
