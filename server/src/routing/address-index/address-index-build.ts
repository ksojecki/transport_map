import { createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { TARGET_REGION_BOUNDS } from '@ksojecki/transport-heat-map-shared';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { resolveDataDirectory } from '../data-directory.ts';
import { writeAddressIndex } from './address-index-write.ts';
import { extractAddressEntries } from './osm-extract.ts';

export const GEOFABRIK_EXTRACT_URL =
  'https://download.geofabrik.de/europe/poland/pomorskie-latest.osm.pbf';
export const ADDRESS_INDEX_FILE = 'address-index.sqlite';

const logger = createRootLogger('transport-heat-map');

export type BuildTimings = {
  downloadMs: number;
  parseMs: number;
  writeMs: number;
  pbfBytes: number;
  indexBytes: number;
  rows: number;
};

/** Streams the extract straight to disk, so it never sits in memory. */
async function downloadExtract(url: string, stage: string) {
  const pbfPath = join(stage, 'pomorskie-latest.osm.pbf');
  await mkdir(stage, { recursive: true });
  const started = performance.now();
  logger.info(`Downloading ${url}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(30 * 60 * 1000) });
  if (!response.ok || !response.body) {
    throw new Error(`Download of ${url} failed with HTTP ${response.status}`);
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(pbfPath));
  return { pbfPath, downloadMs: performance.now() - started };
}

async function deriveIndex(directory: string, pbfPath: string, source: string) {
  const pbfBytes = (await stat(pbfPath)).size;
  let started = performance.now();
  const entries = await extractAddressEntries(pbfPath, TARGET_REGION_BOUNDS);
  const parseMs = performance.now() - started;
  started = performance.now();
  const { rows, bytes } = writeAddressIndex(join(directory, ADDRESS_INDEX_FILE), entries, source);
  return { parseMs, writeMs: performance.now() - started, pbfBytes, indexBytes: bytes, rows };
}

/**
 * Builds `address-index.sqlite` from the Geofabrik extract (or `pbfPath` when given) and returns
 * the stage timings. A downloaded extract is deleted afterwards: only the derived file ships.
 */
export async function buildAddressIndex(
  directory: string,
  options: { pbfPath?: string; url?: string } = {},
): Promise<BuildTimings> {
  const url = options.url ?? GEOFABRIK_EXTRACT_URL;
  const stage = join(directory, 'address-source');
  try {
    const source = options.pbfPath
      ? { pbfPath: options.pbfPath, downloadMs: 0 }
      : await downloadExtract(url, stage);
    const derived = await deriveIndex(directory, source.pbfPath, options.pbfPath ?? url);
    const timings = { downloadMs: source.downloadMs, ...derived };
    logger.info(timings, 'Address index built');
    return timings;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

export function resolveAddressIndexPath(directory = resolveDataDirectory()): string {
  return join(directory, ADDRESS_INDEX_FILE);
}
