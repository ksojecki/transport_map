import { createHash } from 'node:crypto';
import {
  assertFits,
  FORMAT_VERSION,
  HEADER,
  MAGIC,
  SECTIONS,
  U32_MAX,
  type Columns,
} from './timetable-store-format.ts';

const align8 = (n: number) => (n + 7) & ~7;
export function serialize(columns: Columns): Buffer {
  let offset = align8(HEADER + 12 * SECTIONS.length);
  const placed = SECTIONS.map(([name]) => {
    const view = columns[name],
      at = offset;
    offset = align8(offset + view.byteLength);
    return { view, at };
  });
  assertFits(offset, U32_MAX, 'bytes');
  const out = Buffer.alloc(offset);
  out.write(MAGIC, 0, 'ascii');
  out.writeUInt32LE(FORMAT_VERSION, 4);
  out.writeUInt32LE(SECTIONS.length, 8);
  out.writeUInt32LE(offset, 12);
  placed.forEach(({ view, at }, id) => {
    out.writeUInt32LE(id, HEADER + 12 * id);
    out.writeUInt32LE(at, HEADER + 12 * id + 4);
    out.writeUInt32LE(view.byteLength, HEADER + 12 * id + 8);
    Buffer.from(view.buffer, view.byteOffset, view.byteLength).copy(out, at);
  });
  createHash('sha256').update(out.subarray(HEADER)).digest().copy(out, 16);
  return out;
}
