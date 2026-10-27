import { renameSync, writeFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { buildTimetableStore } from './timetable-store-build.ts';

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
