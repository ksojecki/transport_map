import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { BASEMAP_MAX_DATA_ZOOM, TARGET_REGION_BOUNDS } from '@ksojecki/transport-heat-map-shared';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { resolveDataDirectory } from '../routing/data-directory.ts';
import { slimToMbtiles } from './basemap-slim.ts';
import { readServedStops } from './stop-reach.ts';

export const BASEMAP_FILE = 'basemap.pmtiles';
const BUILDS_URL = 'https://build.protomaps.com';
const BUILD_LOOKBACK_DAYS = 7;

const logger = createRootLogger('transport-heat-map');
const run = promisify(execFile);

export type BasemapTimings = { buildDate: string; extractMs: number; bytes: number };

export function resolveBasemapPath(directory = resolveDataDirectory()): string {
  return join(directory, BASEMAP_FILE);
}

export function basemapBuildUrl(buildDate: string): string {
  return `${BUILDS_URL}/${buildDate}.pmtiles`;
}

/** `pmtiles extract` takes `--bbox` as west,south,east,north. */
export function extractArguments(source: string, output: string): string[] {
  const { west, south, east, north } = TARGET_REGION_BOUNDS;
  return [
    'extract',
    source,
    output,
    `--bbox=${west},${south},${east},${north}`,
    `--maxzoom=${BASEMAP_MAX_DATA_ZOOM}`,
  ];
}

function utcDate(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
}

/** The daily bucket keeps the past week, so probe each day and take the newest build. */
async function latestBuildDate(): Promise<string> {
  const dates = Array.from({ length: BUILD_LOOKBACK_DAYS + 1 }, (_, daysAgo) => utcDate(daysAgo));
  const found = await Promise.all(
    dates.map(async (date) => (await fetch(basemapBuildUrl(date), { method: 'HEAD' })).ok),
  );
  const newest = dates.find((_, index) => found[index]);
  if (!newest) {
    throw new Error(`No Protomaps build found in the last ${BUILD_LOOKBACK_DAYS} days`);
  }
  return newest;
}

/** Stops from the timetable store next to the output, or undefined (labels stay) when it is missing. */
function servedStops(output: string) {
  const timetable = join(dirname(output), 'timetable.bin');
  if (existsSync(timetable)) {
    return readServedStops(timetable);
  }
  logger.warn(`No ${timetable}; keeping place labels that no stop serves.`);
  return undefined;
}

/** Extracts the region, slims the landuse layer through MBTiles and converts back to PMTiles. */
async function extractToFile(buildDate: string, output: string): Promise<void> {
  const full = `${output}.full-${process.pid}`;
  const mbtiles = `${output}.mbtiles-${process.pid}`;
  const temporary = `${output}.tmp-${process.pid}`;
  const pmtiles = process.env.PMTILES_BIN ?? 'pmtiles';
  const options = { maxBuffer: 64 * 1024 * 1024 };
  try {
    await run(pmtiles, extractArguments(basemapBuildUrl(buildDate), full), options);
    logger.info(`Slimmed ${await slimToMbtiles(full, mbtiles, servedStops(output))} tiles`);
    await run(pmtiles, ['convert', mbtiles, temporary], options);
    await run(pmtiles, ['verify', temporary], options);
    await rename(temporary, output);
  } finally {
    await Promise.all([full, mbtiles, temporary].map((path) => rm(path, { force: true })));
  }
}

/**
 * Cuts the target region out of a Protomaps daily build with the `pmtiles` CLI (go-pmtiles;
 * `PMTILES_BIN` overrides the binary). `BASEMAP_BUILD_DATE=YYYYMMDD` pins the build.
 */
export async function buildBasemap(directory: string): Promise<BasemapTimings> {
  const buildDate = process.env.BASEMAP_BUILD_DATE ?? (await latestBuildDate());
  const output = resolveBasemapPath(directory);
  await mkdir(directory, { recursive: true });
  logger.info(`Extracting basemap build ${buildDate} to ${output}`);
  const started = performance.now();
  await extractToFile(buildDate, output);
  const timings = {
    buildDate,
    extractMs: Math.round(performance.now() - started),
    bytes: (await stat(output)).size,
  };
  logger.info(timings, 'Basemap built');
  return timings;
}
