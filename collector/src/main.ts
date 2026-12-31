import 'dotenv/config';
import type { Server } from 'node:http';
import pino, { type Logger } from 'pino';
import { loadCollectorConfig, type CollectorConfig } from './config.ts';
import { createHealthServer, SourceHealthTracker } from './health.ts';
import { createCollectorMetrics, type CollectorMetrics } from './metrics.ts';
import { pollAllGtfsRtFeeds } from './sources/gtfs-rt/adapter.ts';
import { pruneGtfsRtTables } from './sources/gtfs-rt/retention.ts';
import { pollTristarMeasurements, syncTristarReference } from './sources/tristar/adapter.ts';
import { pruneTristarMeasurements } from './sources/tristar/retention.ts';
import { checkDatabaseConnection, createPool, type DatabasePool } from './storage/db.ts';
import { runMigrations } from './storage/migrations.ts';

interface RuntimeContext {
  readonly config: CollectorConfig;
  readonly pool: DatabasePool;
  readonly logger: Logger;
  readonly tracker: SourceHealthTracker;
  readonly metrics: CollectorMetrics;
}

async function runGtfsRtTick(ctx: RuntimeContext): Promise<void> {
  const results = await pollAllGtfsRtFeeds(ctx.config.gtfsRtFeeds, ctx.pool);
  for (const result of results) {
    const key = `gtfs-rt:${result.provider}`;
    ctx.metrics.recordPoll({
      source: 'gtfs-rt',
      provider: result.provider,
      ok: result.ok,
      entityCount: result.entityCount,
      observationCount: result.observationCount,
      durationMs: result.durationMs,
    });
    if (result.ok) {
      ctx.tracker.recordSuccess(key);
      ctx.logger.info({ ...result }, 'GTFS-RT poll completed');
    } else {
      ctx.tracker.recordError(key, result.errorMessage ?? 'unknown error');
      ctx.logger.warn({ ...result }, 'GTFS-RT poll failed');
    }
  }
}

async function runTristarReferenceTick(ctx: RuntimeContext): Promise<void> {
  const tristarConfig = {
    baseUrl: ctx.config.tristarBaseUrl,
    timeoutMs: ctx.config.tristarTimeoutMs,
  };
  const result = await syncTristarReference(tristarConfig, ctx.pool);
  if (result.ok) {
    ctx.tracker.recordSuccess('tristar:reference');
    ctx.logger.info({ ...result }, 'TRISTAR reference sync completed');
  } else {
    ctx.tracker.recordError('tristar:reference', result.errorMessage ?? 'unknown error');
    ctx.logger.warn({ ...result }, 'TRISTAR reference sync failed');
  }
}

async function runTristarMeasurementTick(ctx: RuntimeContext): Promise<void> {
  const tristarConfig = {
    baseUrl: ctx.config.tristarBaseUrl,
    timeoutMs: ctx.config.tristarTimeoutMs,
  };
  const result = await pollTristarMeasurements(tristarConfig, ctx.pool);
  const total =
    result.trafficCount + result.messagesCount + result.weatherCount + result.speedsCount;
  ctx.metrics.recordPoll({
    source: 'tristar',
    provider: 'tristar',
    ok: result.ok,
    entityCount: total,
    observationCount: total,
    durationMs: result.durationMs,
  });
  if (result.ok) {
    ctx.tracker.recordSuccess('tristar:measurements');
    ctx.logger.info({ ...result }, 'TRISTAR measurement poll completed');
  } else {
    ctx.tracker.recordError('tristar:measurements', result.errorMessage ?? 'unknown error');
    ctx.logger.warn({ ...result }, 'TRISTAR measurement poll failed');
  }
}

async function runRetentionTick(ctx: RuntimeContext): Promise<void> {
  const gtfs = await pruneGtfsRtTables(
    ctx.pool,
    ctx.config.retentionDays,
    ctx.config.retentionBatchSize,
  );
  const tristar = await pruneTristarMeasurements(
    ctx.pool,
    ctx.config.retentionDays,
    ctx.config.retentionBatchSize,
  );
  ctx.logger.info(
    { gtfs, tristar, retentionDays: ctx.config.retentionDays },
    'Retention completed',
  );
}

function scheduleInterval(
  task: () => Promise<void>,
  intervalMs: number,
  logger: Logger,
  name: string,
): NodeJS.Timeout {
  let running = false;
  return setInterval(() => {
    if (running) {
      return;
    }
    running = true;
    void task()
      .catch((error: unknown) => {
        logger.error({ err: error, task: name }, 'Scheduled task failed');
      })
      .finally(() => {
        running = false;
      });
  }, intervalMs);
}

function registerShutdownHandlers(
  timers: readonly NodeJS.Timeout[],
  healthServer: Server,
  ctx: RuntimeContext,
): void {
  const shutdown = (signal: string) => {
    ctx.logger.info({ signal }, 'Shutting down collector');
    for (const timer of timers) {
      clearInterval(timer);
    }
    healthServer.close(() => {
      void Promise.all([ctx.metrics.shutdown(), ctx.pool.end()]).finally(() => {
        process.exit(0);
      });
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

async function startSchedulers(ctx: RuntimeContext): Promise<NodeJS.Timeout[]> {
  await runGtfsRtTick(ctx);
  const timers: NodeJS.Timeout[] = [
    scheduleInterval(
      () => runGtfsRtTick(ctx),
      ctx.config.gtfsRtPollIntervalMs,
      ctx.logger,
      'gtfs-rt',
    ),
    scheduleInterval(
      () => runRetentionTick(ctx),
      ctx.config.retentionIntervalMs,
      ctx.logger,
      'retention',
    ),
  ];

  if (ctx.config.tristarEnabled) {
    // The first poll needs the stored segments to tell which speeds belong to Gdańsk.
    await runTristarReferenceTick(ctx);
    await runTristarMeasurementTick(ctx);
    timers.push(
      scheduleInterval(
        () => runTristarReferenceTick(ctx),
        ctx.config.tristarReferenceIntervalMs,
        ctx.logger,
        'tristar-reference',
      ),
      scheduleInterval(
        () => runTristarMeasurementTick(ctx),
        ctx.config.tristarPollIntervalMs,
        ctx.logger,
        'tristar-measurements',
      ),
    );
  }
  return timers;
}

async function startCollector(): Promise<void> {
  const config = loadCollectorConfig();
  const logger = pino({ level: config.logLevel, name: config.otelServiceName });
  const pool = createPool(config.databaseUrl);
  const tracker = new SourceHealthTracker();
  const metrics = createCollectorMetrics(config.otelEndpoint, config.otelServiceName);
  const ctx: RuntimeContext = { config, pool, logger, tracker, metrics };

  const applied = await runMigrations(pool);
  logger.info({ applied }, 'Database migrations checked');

  const healthServer = createHealthServer({
    host: config.host,
    port: config.port,
    checkDatabase: () => checkDatabaseConnection(pool),
    tracker,
  });
  healthServer.listen(config.port, config.host, () => {
    logger.info({ host: config.host, port: config.port }, 'Health endpoint listening');
  });

  const timers = await startSchedulers(ctx);
  registerShutdownHandlers(timers, healthServer, ctx);
}

void startCollector();
