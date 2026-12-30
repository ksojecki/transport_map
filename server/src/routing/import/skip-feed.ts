import type Database from 'better-sqlite3';
import { createRootLogger } from '../../platform/logger.ts';
import type { Feed, SourceFiles } from './feeds.ts';
import { columns, quote } from './schema.ts';

export const logger = createRootLogger('transport-heat-map');

// Disk, permission and descriptor failures of this machine.
const hostCodes = new Set(['ENOSPC', 'EDQUOT', 'EROFS', 'EACCES', 'EPERM', 'EMFILE', 'EIO']);

/** True when the build machine failed, not the feed; a constraint violation is a bad row. */
function isHostFailure(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const code = (error as NodeJS.ErrnoException).code ?? '';
  return (
    hostCodes.has(code) ||
    (code.startsWith('SQLITE_') && !code.startsWith('SQLITE_CONSTRAINT')) ||
    isHostFailure(error.cause)
  );
}

/**
 * Drops an optional feed from the import: its source files and every row already written for it.
 * Rethrows for a required feed, and for failures that are not the feed's fault.
 */
export function skipFeed(feed: Feed, error: unknown, sources: SourceFiles, db?: Database.Database) {
  if (!feed.optional || isHostFailure(error)) {
    throw error;
  }
  const reason = error instanceof Error ? error.message : String(error);
  logger.warn({ feed: feed.id, reason }, `Skipping optional feed ${feed.id}: ${reason}`);
  sources.delete(feed.id);
  if (db) {
    for (const table of [...Object.keys(columns), 'feeds', 'active_services']) {
      db.prepare(`DELETE FROM ${quote(table)} WHERE provider=?`).run(feed.id);
    }
  }
}
