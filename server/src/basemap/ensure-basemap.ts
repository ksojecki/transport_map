import { existsSync } from 'node:fs';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { resolveDataDirectory } from '../routing/data-directory.ts';
import { buildBasemap, resolveBasemapPath } from './basemap-build.ts';

const logger = createRootLogger('transport-heat-map');
const directory = resolveDataDirectory();
const path = resolveBasemapPath(directory);

/** Builds the basemap when it is missing. A failure only leaves the map without a base layer. */
if (existsSync(path)) {
  logger.info(`Basemap found at ${path}; skipping build.`);
} else {
  try {
    await buildBasemap(directory);
  } catch (error) {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error) },
      'Basemap build failed; run setup:basemap (needs the pmtiles CLI) to retry.',
    );
  }
}
