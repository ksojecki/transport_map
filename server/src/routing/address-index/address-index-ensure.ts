import { existsSync } from 'node:fs';
import { createRootLogger } from '@ksojecki/platform-server-platform/logger';
import { buildAddressIndex, resolveAddressIndexPath } from './address-index-build.ts';
import { openAddressIndex } from './address-index-read.ts';

const logger = createRootLogger('transport-heat-map');

/** Builds the index when it is missing or unreadable. A failure only costs the local lookup. */
export async function ensureAddressIndex(directory: string): Promise<void> {
  const path = resolveAddressIndexPath(directory);
  const existing = existsSync(path) ? openAddressIndex(path) : undefined;
  if (existing) {
    existing.close();
    logger.info(`Address index found at ${path}; skipping build.`);
    return;
  }
  logger.info(`Address index missing or unusable at ${path}; building it.`);
  try {
    await buildAddressIndex(directory);
  } catch (error) {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error) },
      'Address index build failed; address search will fall back to Photon and Nominatim.',
    );
  }
}
