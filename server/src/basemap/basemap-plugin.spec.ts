import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastifyCompress from '@fastify/compress';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASEMAP_URL, TARGET_REGION_BOUNDS } from '@ksojecki/transport-heat-map-shared';
import { basemapBuildUrl, extractArguments } from './basemap-build.ts';
import { basemapPlugin } from './basemap-plugin.ts';

const content = Buffer.from('0123456789abcdefghij'.repeat(100));
let directory: string;

async function buildApp() {
  const app = Fastify();
  await app.register(fastifyCompress);
  await app.register(basemapPlugin, { directory });
  return app;
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'basemap-'));
  writeFileSync(join(directory, 'basemap.pmtiles'), content);
  writeFileSync(join(directory, 'timetable.bin'), 'secret');
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

describe('basemap plugin', () => {
  it('answers a Range request with 206 and only the requested bytes', async () => {
    const app = await buildApp();
    const response = await app.inject({
      url: BASEMAP_URL,
      headers: { range: 'bytes=10-29' },
    });
    expect(response.statusCode).toBe(206);
    expect(response.headers['content-range']).toBe(`bytes 10-29/${content.length}`);
    expect(response.headers['accept-ranges']).toBe('bytes');
    expect(response.headers['content-encoding']).toBeUndefined();
    expect(response.rawPayload.equals(content.subarray(10, 30))).toBe(true);
    await app.close();
  });

  it('answers a request without Range with the whole file and cache headers', async () => {
    const app = await buildApp();
    const response = await app.inject({ url: BASEMAP_URL });
    expect(response.statusCode).toBe(200);
    expect(response.rawPayload.equals(content)).toBe(true);
    expect(response.headers['cache-control']).toBe('public, max-age=86400');
    expect(response.headers.etag).toBeTruthy();
    await app.close();
  });

  it('rejects a Range outside the file with 416', async () => {
    const app = await buildApp();
    const response = await app.inject({ url: BASEMAP_URL, headers: { range: 'bytes=99999-' } });
    expect(response.statusCode).toBe(416);
    await app.close();
  });

  it('does not expose other files in the data directory', async () => {
    const app = await buildApp();
    const response = await app.inject({ url: '/api/basemap/timetable.bin' });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});

describe('basemap extract command', () => {
  it('passes the region as west,south,east,north and caps the zoom', () => {
    const { west, south, east, north } = TARGET_REGION_BOUNDS;
    expect(extractArguments(basemapBuildUrl('20261102'), 'out.pmtiles')).toEqual([
      'extract',
      'https://build.protomaps.com/20261102.pmtiles',
      'out.pmtiles',
      `--bbox=${west},${south},${east},${north}`,
      '--maxzoom=14',
    ]);
  });
});
