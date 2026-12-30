import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveDataDirectory } from '../data-directory.ts';

export type ObservedDayType = 'workday' | 'saturday' | 'sunday';

export interface ObservedDelayProfiles {
  readonly bucketCount: number;
  hasProvider(provider: string): boolean;
  delaySeconds(
    provider: string,
    routeId: string,
    stopId: string,
    dayType: ObservedDayType,
    timeBucket: number,
    mode: 'typical' | 'pessimistic',
  ): number;
}

const MAGIC = 'HMOD';
const VERSION = 1;
const HEADER_BYTES = 48;
const BUCKET_STRIDE = 28;
const CODE_TO_DAY_TYPE: readonly ObservedDayType[] = ['workday', 'saturday', 'sunday'];
const OBSERVED_DELAYS_FILE = 'observed-delays.bin';

export function resolveObservedDelaysPath(directory = resolveDataDirectory()): string {
  return join(directory, OBSERVED_DELAYS_FILE);
}

export function dayTypeForDate(isoDate: string): ObservedDayType {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  if (day === 6) {
    return 'saturday';
  }
  if (day === 0) {
    return 'sunday';
  }
  return 'workday';
}

export function timeBucketForSeconds(secondsSinceMidnight: number): number {
  const normalized = ((secondsSinceMidnight % 86_400) + 86_400) % 86_400;
  return Math.floor(normalized / 1800) % 48;
}

function bucketKey(
  provider: string,
  routeId: string,
  stopId: string,
  dayType: ObservedDayType,
  timeBucket: number,
): string {
  return `${provider}\0${routeId}\0${stopId}\0${dayType}\0${timeBucket}`;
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

function verifyHeader(buffer: Buffer): {
  stringTableBytes: number;
  bucketCount: number;
  payload: Buffer;
} {
  if (buffer.length < HEADER_BYTES || buffer.toString('ascii', 0, 4) !== MAGIC) {
    throw new Error('Invalid observed-delays magic header');
  }
  if (buffer.readUInt32LE(4) !== VERSION) {
    throw new Error('Unsupported observed-delays format version');
  }
  const stringTableBytes = buffer.readUInt32LE(8);
  const bucketCount = buffer.readUInt32LE(12);
  const payload = buffer.subarray(HEADER_BYTES);
  const digest = createHash('sha256').update(payload).digest();
  if (!buffer.subarray(16, 48).equals(digest)) {
    throw new Error('observed-delays SHA-256 checksum mismatch');
  }
  if (payload.length !== stringTableBytes + bucketCount * BUCKET_STRIDE) {
    throw new Error('observed-delays payload length mismatch');
  }
  return { stringTableBytes, bucketCount, payload };
}

function stripProviderPrefix(provider: string, id: string): string {
  const prefix = `${provider}:`;
  return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}

function indexBuckets(
  payload: Buffer,
  startOffset: number,
  bucketCount: number,
  strings: readonly string[],
): { providers: Set<string>; delays: Map<string, { p50: number; p85: number }> } {
  const providers = new Set<string>();
  const delays = new Map<string, { p50: number; p85: number }>();
  let offset = startOffset;
  for (let i = 0; i < bucketCount; i += 1) {
    const provider = strings[payload.readUInt32LE(offset)];
    const routeId = strings[payload.readUInt32LE(offset + 4)];
    const stopId = strings[payload.readUInt32LE(offset + 8)];
    const dayType = CODE_TO_DAY_TYPE[payload.readUInt16LE(offset + 12)];
    if (provider === undefined || routeId === undefined || stopId === undefined || !dayType) {
      throw new Error('Corrupt observed-delays bucket');
    }
    providers.add(provider);
    delays.set(
      bucketKey(
        provider,
        stripProviderPrefix(provider, routeId),
        stripProviderPrefix(provider, stopId),
        dayType,
        payload.readUInt16LE(offset + 14),
      ),
      {
        p50: payload.readInt32LE(offset + 16),
        p85: payload.readInt32LE(offset + 20),
      },
    );
    offset += BUCKET_STRIDE;
  }
  return { providers, delays };
}

export function parseObservedDelayProfiles(buffer: Buffer): ObservedDelayProfiles {
  const { stringTableBytes, bucketCount, payload } = verifyHeader(buffer);
  const strings = decodeStringTable(payload, stringTableBytes);
  const { providers, delays } = indexBuckets(payload, stringTableBytes, bucketCount, strings);

  return {
    bucketCount,
    hasProvider: (provider) => providers.has(provider),
    delaySeconds(provider, routeId, stopId, dayType, timeBucket, mode) {
      const entry = delays.get(
        bucketKey(
          provider,
          stripProviderPrefix(provider, routeId),
          stripProviderPrefix(provider, stopId),
          dayType,
          timeBucket,
        ),
      );
      if (!entry) {
        return 0;
      }
      return mode === 'pessimistic' ? entry.p85 : entry.p50;
    },
  };
}

export function loadObservedDelayProfiles(
  path: string,
  log: (message: string) => void,
): ObservedDelayProfiles | undefined {
  if (!existsSync(path)) {
    log(`Observed delay profiles not found at ${path}; observed timing disabled`);
    return undefined;
  }
  try {
    const profiles = parseObservedDelayProfiles(readFileSync(path));
    if (profiles.bucketCount === 0) {
      log(`Observed delay profiles at ${path} contain 0 buckets; observed timing disabled`);
      return undefined;
    }
    log(`Loaded observed delay profiles ${path} (${profiles.bucketCount} buckets)`);
    return profiles;
  } catch {
    log(`Observed delay profiles at ${path} are invalid; observed timing disabled`);
    return undefined;
  }
}
