import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import unzipper from 'unzipper';
import { eachInOrder } from './sequence.ts';
import { required } from './schema.ts';

export const feeds = [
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
] as const;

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

function checkFeedFiles(feedId: string, available: Map<string, string>) {
  for (const table of required) {
    if (!available.has(`${table}.txt`)) {
      throw new Error(`${feedId} is missing required ${table}.txt`);
    }
  }
  if (!available.has('calendar.txt') && !available.has('calendar_dates.txt')) {
    throw new Error(`${feedId} has no calendar.txt or calendar_dates.txt`);
  }
}

/**
 * Makes every feed's GTFS files available: from the given source files, or by downloading and
 * extracting each feed into the stage directory when none were supplied.
 */
export async function collectFeedFiles(
  stage: string,
  availableByProvider: SourceFiles,
  fetchMissing: boolean,
) {
  await eachInOrder(feeds, async (feed) => {
    let available = availableByProvider.get(feed.id);
    if (!available && fetchMissing) {
      const zipPath = join(stage, `${feed.id}.zip`);
      await download(feed.url, zipPath);
      const feedDirectory = join(stage, 'gtfs', feed.id);
      await mkdir(feedDirectory, { recursive: true });
      available = await extract(zipPath, feedDirectory);
      availableByProvider.set(feed.id, available);
    }
    if (!available) {
      throw new Error(`${feed.id} has no source files`);
    }
    checkFeedFiles(feed.id, available);
  });
}
