import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { buildTimetableStore, loadTimetableStore, type TimetableStore } from './timetable-store.ts';

// Temp file + rename so a reader never sees a half-written store.
export function writeTimetableStore(sqlitePath: string, outPath: string): void {
  const db = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  try {
    const temp = `${outPath}.tmp-${process.pid}`;
    writeFileSync(temp, buildTimetableStore(db));
    renameSync(temp, outPath);
  } finally {
    db.close();
  }
}

// A missing file falls back to building from the open db (dev/test); a corrupt one throws.
export function readTimetableStore(
  db: Database.Database,
  storePath: string,
  warn: (message: string) => void,
): TimetableStore {
  try {
    return loadTimetableStore(readFileSync(storePath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
    warn(`${storePath} missing; building the timetable store from SQLite`);
    return loadTimetableStore(buildTimetableStore(db));
  }
}
