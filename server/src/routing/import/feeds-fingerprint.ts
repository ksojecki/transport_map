import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feeds, type Feed } from './feeds.ts';

/** `<id>:<sha256>` of the feed's raw bytes, or `<id>:unavailable` for a failing optional feed. */
async function digest({ id, url, optional }: Feed): Promise<string> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
    if (!response.ok) {
      throw new Error(`Download failed (${response.status}) for ${url}`);
    }
    return `${id}:${createHash('sha256')
      .update(Buffer.from(await response.arrayBuffer()))
      .digest('hex')}`;
  } catch (error) {
    if (!optional) {
      throw error;
    }
    // stderr: CI captures stdout as the fingerprint.
    process.stderr.write(`Optional feed ${id} is unavailable: ${String(error)}\n`);
    return `${id}:unavailable`;
  }
}

/** One SHA-256 over every feed, so CI can tell whether a new timetable is out. */
export async function feedsFingerprint(): Promise<string> {
  const digests = await Promise.all(feeds.map(digest));
  return createHash('sha256').update(digests.join('\n')).digest('hex');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.stdout.write(`${await feedsFingerprint()}\n`);
}
