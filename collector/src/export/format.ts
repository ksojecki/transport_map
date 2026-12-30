import { createHash } from 'node:crypto';

export type ObservedDayType = 'workday' | 'saturday' | 'sunday';

export interface ObservedDelayBucket {
  readonly provider: string;
  readonly routeId: string;
  readonly stopId: string;
  readonly dayType: ObservedDayType;
  readonly timeBucket: number;
  readonly p50DelaySec: number;
  readonly p85DelaySec: number;
  readonly cancelRate: number;
  readonly sampleCount: number;
}

export const OBSERVED_DELAYS_MAGIC = 'HMOD';
export const OBSERVED_DELAYS_VERSION = 1;
const HEADER_BYTES = 48;
const BUCKET_STRIDE = 28;

const DAY_TYPE_TO_CODE: Record<ObservedDayType, number> = {
  workday: 0,
  saturday: 1,
  sunday: 2,
};

const CODE_TO_DAY_TYPE: readonly ObservedDayType[] = ['workday', 'saturday', 'sunday'];

function encodeStringTable(strings: readonly string[]): Buffer {
  const encoded = strings.map((value) => Buffer.from(value, 'utf8'));
  const totalBytes = encoded.reduce((sum, buf) => sum + 2 + buf.length, 4);
  const alignedBytes = (totalBytes + 3) & ~3;
  const out = Buffer.alloc(alignedBytes);
  out.writeUInt32LE(strings.length, 0);
  let offset = 4;
  for (const buf of encoded) {
    out.writeUInt16LE(buf.length, offset);
    offset += 2;
    buf.copy(out, offset);
    offset += buf.length;
  }
  return out;
}

function decodeStringTable(payload: Buffer, byteLength: number): string[] {
  const count = payload.readUInt32LE(0);
  const strings: string[] = [];
  let offset = 4;
  for (let i = 0; i < count; i += 1) {
    const length = payload.readUInt16LE(offset);
    offset += 2;
    if (offset + length > byteLength) {
      throw new Error('Corrupt observed-delays string table');
    }
    strings.push(payload.toString('utf8', offset, offset + length));
    offset += length;
  }
  return strings;
}

function internStrings(buckets: readonly ObservedDelayBucket[]): {
  strings: string[];
  indexOf: Map<string, number>;
} {
  const indexOf = new Map<string, number>();
  const strings: string[] = [];
  const intern = (value: string) => {
    if (!indexOf.has(value)) {
      indexOf.set(value, strings.length);
      strings.push(value);
    }
  };
  for (const bucket of buckets) {
    intern(bucket.provider);
    intern(bucket.routeId);
    intern(bucket.stopId);
  }
  return { strings, indexOf };
}

function writeSingleBucket(
  out: Buffer,
  offset: number,
  bucket: ObservedDelayBucket,
  indexOf: Map<string, number>,
): void {
  out.writeUInt32LE(indexOf.get(bucket.provider) ?? 0, offset);
  out.writeUInt32LE(indexOf.get(bucket.routeId) ?? 0, offset + 4);
  out.writeUInt32LE(indexOf.get(bucket.stopId) ?? 0, offset + 8);
  out.writeUInt16LE(DAY_TYPE_TO_CODE[bucket.dayType], offset + 12);
  out.writeUInt16LE(bucket.timeBucket, offset + 14);
  out.writeInt32LE(Math.round(bucket.p50DelaySec), offset + 16);
  out.writeInt32LE(Math.round(bucket.p85DelaySec), offset + 20);
  const bps = Math.max(0, Math.min(10_000, Math.round(bucket.cancelRate * 10_000)));
  out.writeUInt16LE(bps, offset + 24);
  out.writeUInt16LE(Math.max(0, Math.min(65_535, Math.round(bucket.sampleCount))), offset + 26);
}

function writeBuckets(
  buckets: readonly ObservedDelayBucket[],
  indexOf: Map<string, number>,
): Buffer {
  const out = Buffer.alloc(buckets.length * BUCKET_STRIDE);
  let offset = 0;
  for (const bucket of buckets) {
    writeSingleBucket(out, offset, bucket, indexOf);
    offset += BUCKET_STRIDE;
  }
  return out;
}

export function serializeObservedDelays(buckets: readonly ObservedDelayBucket[]): Buffer {
  const { strings, indexOf } = internStrings(buckets);
  const stringTable = encodeStringTable(strings);
  const bucketTable = writeBuckets(buckets, indexOf);
  const payload = Buffer.concat([stringTable, bucketTable]);
  const digest = createHash('sha256').update(payload).digest();

  const header = Buffer.alloc(HEADER_BYTES);
  header.write(OBSERVED_DELAYS_MAGIC, 0, 4, 'ascii');
  header.writeUInt32LE(OBSERVED_DELAYS_VERSION, 4);
  header.writeUInt32LE(stringTable.length, 8);
  header.writeUInt32LE(buckets.length, 12);
  digest.copy(header, 16);

  return Buffer.concat([header, payload]);
}

function readBuckets(
  payload: Buffer,
  startOffset: number,
  bucketCount: number,
  strings: readonly string[],
): ObservedDelayBucket[] {
  const buckets: ObservedDelayBucket[] = [];
  let offset = startOffset;
  for (let i = 0; i < bucketCount; i += 1) {
    const provider = strings[payload.readUInt32LE(offset)];
    const routeId = strings[payload.readUInt32LE(offset + 4)];
    const stopId = strings[payload.readUInt32LE(offset + 8)];
    const dayType = CODE_TO_DAY_TYPE[payload.readUInt16LE(offset + 12)];
    if (provider === undefined || routeId === undefined || stopId === undefined || !dayType) {
      throw new Error('Corrupt observed-delays bucket record');
    }
    buckets.push({
      provider,
      routeId,
      stopId,
      dayType,
      timeBucket: payload.readUInt16LE(offset + 14),
      p50DelaySec: payload.readInt32LE(offset + 16),
      p85DelaySec: payload.readInt32LE(offset + 20),
      cancelRate: payload.readUInt16LE(offset + 24) / 10_000,
      sampleCount: payload.readUInt16LE(offset + 26),
    });
    offset += BUCKET_STRIDE;
  }
  return buckets;
}

function parseAndVerifyHeader(buffer: Buffer): {
  stringTableBytes: number;
  bucketCount: number;
  payload: Buffer;
} {
  if (buffer.length < HEADER_BYTES || buffer.toString('ascii', 0, 4) !== OBSERVED_DELAYS_MAGIC) {
    throw new Error('Invalid observed-delays magic header');
  }
  if (buffer.readUInt32LE(4) !== OBSERVED_DELAYS_VERSION) {
    throw new Error('Unsupported observed-delays format version');
  }
  const payload = buffer.subarray(HEADER_BYTES);
  if (!buffer.subarray(16, 48).equals(createHash('sha256').update(payload).digest())) {
    throw new Error('observed-delays SHA-256 checksum mismatch');
  }
  return {
    stringTableBytes: buffer.readUInt32LE(8),
    bucketCount: buffer.readUInt32LE(12),
    payload,
  };
}

export function deserializeObservedDelays(buffer: Buffer): ObservedDelayBucket[] {
  const { stringTableBytes, bucketCount, payload } = parseAndVerifyHeader(buffer);
  if (payload.length !== stringTableBytes + bucketCount * BUCKET_STRIDE) {
    throw new Error('observed-delays payload length mismatch');
  }
  const strings = decodeStringTable(payload, stringTableBytes);
  return readBuckets(payload, stringTableBytes, bucketCount, strings);
}
