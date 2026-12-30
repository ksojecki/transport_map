import { z } from 'zod';
import { DEFAULT_GTFS_RT_FEEDS, type GtfsRtFeedConfig } from './sources/gtfs-rt/feeds.ts';

const DEFAULT_TRISTAR_BASE_URL = 'https://api.zdiz.gdynia.pl/ri/rest';

const booleanFromEnv = z
  .string()
  .optional()
  .transform((value) => (value === undefined ? true : value.toLowerCase() !== 'false'));

const positiveIntFromEnv = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((value) => (value === undefined || value.trim() === '' ? fallback : Number(value)))
    .pipe(z.number().int().positive());

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  COLLECTOR_PORT: positiveIntFromEnv(3400),
  COLLECTOR_HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  GTFS_RT_POLL_INTERVAL_MS: positiveIntFromEnv(60_000),
  GTFS_RT_TIMEOUT_MS: positiveIntFromEnv(15_000),
  GTFS_RT_GDANSK_URL: z.string().url().default(DEFAULT_GTFS_RT_FEEDS.gdansk),
  GTFS_RT_GDYNIA_URL: z.string().url().default(DEFAULT_GTFS_RT_FEEDS.gdynia),
  TRISTAR_ENABLED: booleanFromEnv,
  TRISTAR_BASE_URL: z.string().url().default(DEFAULT_TRISTAR_BASE_URL),
  TRISTAR_POLL_INTERVAL_MS: positiveIntFromEnv(300_000),
  TRISTAR_REFERENCE_INTERVAL_MS: positiveIntFromEnv(86_400_000),
  TRISTAR_TIMEOUT_MS: positiveIntFromEnv(15_000),
  RETENTION_DAYS: positiveIntFromEnv(90),
  RETENTION_INTERVAL_MS: positiveIntFromEnv(86_400_000),
  RETENTION_BATCH_SIZE: positiveIntFromEnv(5_000),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_SERVICE_NAME: z.string().default('transport-data-collector'),
});

export interface CollectorConfig {
  readonly databaseUrl: string;
  readonly host: string;
  readonly port: number;
  readonly logLevel: string;
  readonly gtfsRtPollIntervalMs: number;
  readonly gtfsRtFeeds: readonly GtfsRtFeedConfig[];
  readonly tristarEnabled: boolean;
  readonly tristarBaseUrl: string;
  readonly tristarPollIntervalMs: number;
  readonly tristarReferenceIntervalMs: number;
  readonly tristarTimeoutMs: number;
  readonly retentionDays: number;
  readonly retentionIntervalMs: number;
  readonly retentionBatchSize: number;
  readonly otelEndpoint: string | null;
  readonly otelServiceName: string;
}

export function loadCollectorConfig(env: NodeJS.ProcessEnv = process.env): CollectorConfig {
  const parsed = EnvSchema.parse(env);
  return {
    databaseUrl: parsed.DATABASE_URL,
    host: parsed.COLLECTOR_HOST,
    port: parsed.COLLECTOR_PORT,
    logLevel: parsed.LOG_LEVEL,
    gtfsRtPollIntervalMs: parsed.GTFS_RT_POLL_INTERVAL_MS,
    gtfsRtFeeds: [
      { provider: 'gdansk', url: parsed.GTFS_RT_GDANSK_URL, timeoutMs: parsed.GTFS_RT_TIMEOUT_MS },
      { provider: 'gdynia', url: parsed.GTFS_RT_GDYNIA_URL, timeoutMs: parsed.GTFS_RT_TIMEOUT_MS },
    ],
    tristarEnabled: parsed.TRISTAR_ENABLED,
    tristarBaseUrl: parsed.TRISTAR_BASE_URL.replace(/\/+$/, ''),
    tristarPollIntervalMs: parsed.TRISTAR_POLL_INTERVAL_MS,
    tristarReferenceIntervalMs: parsed.TRISTAR_REFERENCE_INTERVAL_MS,
    tristarTimeoutMs: parsed.TRISTAR_TIMEOUT_MS,
    retentionDays: parsed.RETENTION_DAYS,
    retentionIntervalMs: parsed.RETENTION_INTERVAL_MS,
    retentionBatchSize: parsed.RETENTION_BATCH_SIZE,
    otelEndpoint: parsed.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() || null,
    otelServiceName: parsed.OTEL_SERVICE_NAME,
  };
}
