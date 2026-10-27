import { readFileSync } from 'node:fs';
import { loadTimetableStore, type TimetableStore } from './timetable-store-load.ts';

// Runtime path: reads the prebuilt store only and never imports SQLite.
export function readTimetableStore(storePath: string): TimetableStore {
  let bytes: Buffer;
  try {
    bytes = readFileSync(storePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(
        `Timetable store ${storePath} not found; build it with the setup:ensure command (import/ensure-data).`,
        { cause: error },
      );
    }
    throw error;
  }
  try {
    return loadTimetableStore(bytes);
  } catch (error) {
    throw new Error(
      `Timetable store ${storePath} is unreadable (${(error as Error).message}); rebuild it with the setup:ensure command.`,
      { cause: error },
    );
  }
}
