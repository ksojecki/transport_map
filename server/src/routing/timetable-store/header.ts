import { closeSync, openSync, readSync } from 'node:fs';
import { HEADER, MAGIC } from './format.ts';

const HASH_OFFSET = 16;

/** Hex SHA-256 stored in the header (over bytes HEADER..end); reads only the header bytes. */
export function readStoreSha256(storePath: string): string {
  const handle = openSync(storePath, 'r');
  try {
    const header = Buffer.alloc(HEADER);
    if (readSync(handle, header, 0, HEADER, 0) < HEADER) {
      throw new Error(`Timetable store ${storePath} is truncated`);
    }
    if (header.toString('ascii', 0, 4) !== MAGIC) {
      throw new Error(`Timetable store ${storePath} has bad magic`);
    }
    return header.subarray(HASH_OFFSET, HEADER).toString('hex');
  } finally {
    closeSync(handle);
  }
}
