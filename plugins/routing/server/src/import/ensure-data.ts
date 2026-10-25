// oxlint-disable no-console -- CLI progress output.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { resolveDataDirectory } from '../data-directory.js';

const database = join(resolveDataDirectory(), 'gtfs.sqlite');

if (existsSync(database)) {
  console.log(`GTFS database found at ${database}; skipping import.`);
} else {
  console.log(`GTFS database missing at ${database}; importing feeds.`);
  const { main } = await import('./setup.js');
  await main();
}
