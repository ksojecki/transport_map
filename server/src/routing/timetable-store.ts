// Binary timetable store: the whole feed (all dates) as little-endian typed arrays in one Buffer.
// Layout and width limits are documented in timetable-store-format.ts and timetable-store-build.ts.
export { assertFits, FORMAT_VERSION } from './timetable-store-format.ts';
export { buildTimetableStore } from './timetable-store-build.ts';
export { loadTimetableStore, type TimetableStore } from './timetable-store-load.ts';
