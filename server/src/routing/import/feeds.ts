import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import unzipper from 'unzipper';
import { eachInOrder } from './sequence.ts';
import { required, requiredColumns } from './schema.ts';
import { createGtfsParser } from './gtfs-csv.ts';
// Type only: CI runs feeds-fingerprint.ts from source, where the logger's imports are not built.
import type { skipFeed } from './skip-feed.ts';

export type Feed = {
  id: string;
  url: string;
  /** The import carries on without this feed when it is unavailable, invalid or expired. */
  optional?: boolean;
};

export const feeds: readonly Feed[] = [
  {
    id: 'gdansk',
    url: 'https://ckan.multimediagdansk.pl/dataset/c24aa637-3619-4dc2-a171-a23eec8f2172/resource/30e783e4-2bec-4a7d-bb22-ee3e3b26ca96/download/gtfsgoogle.zip',
  },
  { id: 'gdynia', url: 'https://api.zdiz.gdynia.pl/pt/gtfs.zip' },
  { id: 'skm', url: 'https://www.skm.pkp.pl/gtfs-mi-kpd.zip' },
  {
    id: 'polregio',
    url: 'https://transfer.polregio.pl/public/file/2xpjhbomseoindotgttcsg/GTFS.zip',
  },
  { id: 'wejherowo', url: 'https://mkuran.pl/gtfs/wejherowo.zip', optional: true },
  { id: 'slupsk', url: 'https://data.odt.org.pl/gtfs/slupsk-gtfs.zip', optional: true },
  // The city publishes this address, key included, at https://komunikacja.tczew.pl/17-2/.
  {
    id: 'tczew',
    url: 'https://time4busplatform.com/pub/api/gtfs/download/tczew.zip?api_key=Q-_Fzr8agW99Z09Iu9EFXGOEKSR8UWL2sljElfM94cs',
    optional: true,
  },
  { id: 'bytow', url: 'https://files.girlc.at/gtfs/bytow.zip', optional: true },
];

export type SourceFiles = Map<string, Map<string, string>>;

async function download(url: string, path: string): Promise<void> {
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed (${response.status}) for ${url}`);
  }
  await pipeline(response.body, createWriteStream(path));
}

async function extract(zipPath: string, destination: string): Promise<Map<string, string>> {
  const archive = await unzipper.Open.file(zipPath);
  const files = new Map<string, string>();
  const entries = archive.files.flatMap((entry) => {
    if (entry.type !== 'File') {
      return [];
    }
    const name = basename(entry.path.replaceAll('\\', '/')).toLowerCase();
    return name.endsWith('.txt') ? [{ entry, name }] : [];
  });
  await eachInOrder(entries, async ({ entry, name }) => {
    if (files.has(name)) {
      throw new Error(`Duplicate GTFS file: ${name}`);
    }
    const path = join(destination, name);
    files.set(name, path);
    await pipeline(entry.stream(), createWriteStream(path, { flags: 'wx' }));
  });
  return files;
}

async function readHeaders(path: string): Promise<string[]> {
  let headers: string[] = [];
  const input = createReadStream(path);
  const parser = input.pipe(createGtfsParser((header) => (headers = header)));
  try {
    await parser[Symbol.asyncIterator]().next();
  } finally {
    input.destroy();
    parser.destroy();
  }
  return headers;
}

async function checkHeaders(feedId: string, table: string, fields: string[], path: string) {
  const headers = await readHeaders(path).catch((error: unknown) => {
    throw new Error(`${feedId}/${table}.txt: ${error instanceof Error ? error.message : error}`, {
      cause: error,
    });
  });
  const missing = fields.filter((field) => !headers.includes(field));
  if (missing.length > 0) {
    throw new Error(`${feedId} ${table}.txt is missing columns: ${missing.join(', ')}`);
  }
}

/** Checks tables and headers, so a broken feed is found before any of its rows are written. */
async function checkFeedFiles(feedId: string, available: Map<string, string>) {
  for (const table of required) {
    if (!available.has(`${table}.txt`)) {
      throw new Error(`${feedId} is missing required ${table}.txt`);
    }
  }
  if (!available.has('calendar.txt') && !available.has('calendar_dates.txt')) {
    throw new Error(`${feedId} has no calendar.txt or calendar_dates.txt`);
  }
  await eachInOrder(Object.entries(requiredColumns), async ([table, fields]) => {
    const path = available.get(`${table}.txt`);
    if (path) {
      await checkHeaders(feedId, table, fields, path);
    }
  });
}

/** Reads the archives that the fingerprint step saved, so the image imports the bytes it hashed. */
async function fetchFeed(stage: string, feed: Feed): Promise<Map<string, string>> {
  const archives = process.env.TRANSPORT_HEAT_MAP_FEEDS_DIR;
  const zipPath = archives
    ? join(resolve(archives), `${feed.id}.zip`)
    : join(stage, `${feed.id}.zip`);
  if (!archives) {
    await download(feed.url, zipPath);
  }
  const feedDirectory = join(stage, 'gtfs', feed.id);
  await mkdir(feedDirectory, { recursive: true });
  return extract(zipPath, feedDirectory);
}

/**
 * Makes every feed's GTFS files available: from the given source files, or by downloading and
 * extracting each feed into the stage directory when none were supplied.
 */
export async function collectFeedFiles(
  stage: string,
  availableByProvider: SourceFiles,
  fetchMissing: boolean,
  skip: typeof skipFeed,
) {
  await eachInOrder(feeds, async (feed) => {
    try {
      let available = availableByProvider.get(feed.id);
      if (!available && fetchMissing) {
        available = await fetchFeed(stage, feed);
        availableByProvider.set(feed.id, available);
      }
      if (!available) {
        throw new Error(`${feed.id} has no source files`);
      }
      await checkFeedFiles(feed.id, available);
    } catch (error) {
      skip(feed, error, availableByProvider);
    }
  });
}
