import { createHash } from 'node:crypto';
import { feeds } from './feeds.ts';

/** Prints one SHA-256 over the raw bytes of every feed, so CI can tell whether a new timetable is out. */
const digests = await Promise.all(
  feeds.map(async ({ id, url }) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
    if (!response.ok) {
      throw new Error(`Download failed (${response.status}) for ${url}`);
    }
    return `${id}:${createHash('sha256')
      .update(Buffer.from(await response.arrayBuffer()))
      .digest('hex')}`;
  }),
);

process.stdout.write(`${createHash('sha256').update(digests.join('\n')).digest('hex')}\n`);
