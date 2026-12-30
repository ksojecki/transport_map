import 'dotenv/config';
import { resolve } from 'node:path';
import pino from 'pino';
import { createPool } from '../storage/db.ts';
import { exportObservedDelaysFile } from './aggregate.ts';

function readArg(args: readonly string[], flag: string, fallback: string): string {
  const index = args.indexOf(flag);
  if (index >= 0 && index + 1 < args.length) {
    return args[index + 1] ?? fallback;
  }
  return fallback;
}

function parseCliOptions(args: readonly string[]): {
  outputPath: string;
  lookbackDays: number;
  minSamples: number;
} {
  return {
    outputPath: resolve(readArg(args, '--output', '../data/observed-delays.bin')),
    lookbackDays: Number(readArg(args, '--lookback-days', '28')),
    minSamples: Number(readArg(args, '--min-samples', '10')),
  };
}

async function runCli(): Promise<void> {
  const logger = pino({ name: 'observed-delays-exporter' });
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  const { outputPath, lookbackDays, minSamples } = parseCliOptions(process.argv.slice(2));
  const pool = createPool(databaseUrl);
  try {
    const summary = await exportObservedDelaysFile(pool, outputPath, { lookbackDays, minSamples });
    logger.info({ outputPath, lookbackDays, minSamples, ...summary }, 'Exported observed delays');
  } finally {
    await pool.end();
  }
}

void runCli();
