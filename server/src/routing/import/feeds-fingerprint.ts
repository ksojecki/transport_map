import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feeds, type Feed } from './feeds.ts';

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status}) for ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

/**
 * `<id>:<sha256>` of the feed's raw bytes, or `<id>:unavailable` for a failing optional feed.
 * The archive is written outside the optional-feed catch: a disk failure is not an unavailable feed.
 */
async function digest({ id, url, optional }: Feed, archiveDirectory?: string): Promise<string> {
  let body: Buffer;
  try {
    body = await download(url);
  } catch (error) {
    if (!optional) {
      throw error;
    }
    if (archiveDirectory) {
      await rm(join(archiveDirectory, `${id}.zip`), { force: true });
    }
    // stderr: CI captures stdout as the fingerprint.
    process.stderr.write(`Optional feed ${id} is unavailable: ${String(error)}\n`);
    return `${id}:unavailable`;
  }
  if (archiveDirectory) {
    await writeFile(join(archiveDirectory, `${id}.zip`), body);
  }
  return `${id}:${createHash('sha256').update(body).digest('hex')}`;
}

/**
 * One SHA-256 over every feed, so CI can tell whether a new timetable is out. With an archive
 * directory, each downloaded feed is also saved as `<id>.zip` so the image build imports the same bytes.
 */
export async function feedsFingerprint(archiveDirectory?: string): Promise<string> {
  if (archiveDirectory) {
    await mkdir(resolve(archiveDirectory), { recursive: true });
  }
  const digests = await Promise.all(
    feeds.map((feed) => digest(feed, archiveDirectory && resolve(archiveDirectory))),
  );
  return createHash('sha256').update(digests.join('\n')).digest('hex');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.stdout.write(`${await feedsFingerprint(process.argv[2])}\n`);
}
