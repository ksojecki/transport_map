import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastifyCompress from '@fastify/compress';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASEMAP_URL, MAP_BOUNDS } from '@ksojecki/transport-heat-map-shared';
import { basemapBuildUrl, extractArguments } from './basemap-build.ts';
import { basemapPlugin, resolveBasemapInfo } from './basemap-plugin.ts';

const content = Buffer.from('0123456789abcdefghij'.repeat(100));
let directory: string;

async function buildApp() {
  const basemap = await resolveBasemapInfo(directory);
  const app = Fastify();
  await app.register(fastifyCompress);
  await app.register(basemapPlugin, { directory, basemap });
  return { app, basemap };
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
  it('answers a Range request on the versioned URL with 206, strong ETag, and immutable cache', async () => {
    const { app, basemap } = await buildApp();
    expect(basemap.version).toMatch(/^[a-f0-9]{12}$/);
    expect(basemap.url).toBe(`/api/basemap/basemap.${basemap.version}.pmtiles`);

    const response = await app.inject({
      url: basemap.url,
      headers: { range: 'bytes=10-29' },
    });
    expect(response.statusCode).toBe(206);
    expect(response.headers['content-range']).toBe(`bytes 10-29/${content.length}`);
    expect(response.headers['accept-ranges']).toBe('bytes');
    expect(response.headers['content-encoding']).toBeUndefined();
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(response.headers.etag).toBe(`"${basemap.version}"`);
    expect(response.rawPayload.equals(content.subarray(10, 30))).toBe(true);
    await app.close();
  });

  it('serves the unversioned fallback URL with no-cache and strong ETag', async () => {
    const { app, basemap } = await buildApp();
    const response = await app.inject({ url: BASEMAP_URL });
    expect(response.statusCode).toBe(200);
    expect(response.rawPayload.equals(content)).toBe(true);
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.headers.etag).toBe(`"${basemap.version}"`);
    expect(String(response.headers.etag).startsWith('W/')).toBe(false);
    await app.close();
  });

  it('returns 304 when If-None-Match matches the strong ETag', async () => {
    const { app, basemap } = await buildApp();
    const response = await app.inject({
      url: BASEMAP_URL,
      headers: { 'if-none-match': `"${basemap.version}"` },
    });
    expect(response.statusCode).toBe(304);
    expect(response.headers.etag).toBe(`"${basemap.version}"`);
    await app.close();
  });

  it('honors Range when If-Range matches the strong ETag and returns 200 when it does not', async () => {
    const { app, basemap } = await buildApp();
    const matching = await app.inject({
      url: basemap.url,
      headers: { range: 'bytes=0-9', 'if-range': `"${basemap.version}"` },
    });
    expect(matching.statusCode).toBe(206);
    expect(matching.rawPayload.equals(content.subarray(0, 10))).toBe(true);

    const stale = await app.inject({
      url: basemap.url,
      headers: { range: 'bytes=0-9', 'if-range': '"000000000000"' },
    });
    expect(stale.statusCode).toBe(200);
    expect(stale.rawPayload.equals(content)).toBe(true);
    await app.close();
  });

  it('rejects a Range outside the file with 416', async () => {
    const { app } = await buildApp();
    const response = await app.inject({ url: BASEMAP_URL, headers: { range: 'bytes=99999-' } });
    expect(response.statusCode).toBe(416);
    await app.close();
  });

  it('does not expose other files or stale version hashes in the data directory', async () => {
    const { app } = await buildApp();
    const other = await app.inject({ url: '/api/basemap/timetable.bin' });
    expect(other.statusCode).toBe(404);
    const staleHash = await app.inject({ url: '/api/basemap/basemap.000000000000.pmtiles' });
    expect(staleHash.statusCode).toBe(404);
    await app.close();
  });

  it('falls back to BASEMAP_URL and 404 when basemap.pmtiles is absent', async () => {
    rmSync(join(directory, 'basemap.pmtiles'));
    const { app, basemap } = await buildApp();
    expect(basemap).toEqual({ url: BASEMAP_URL, version: undefined });
    const response = await app.inject({ url: BASEMAP_URL });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});

describe('basemap extract command', () => {
  it('passes the region as west,south,east,north and caps the zoom', () => {
    const { west, south, east, north } = MAP_BOUNDS;
    expect(extractArguments(basemapBuildUrl('20261102'), 'out.pmtiles')).toEqual([
      'extract',
      'https://build.protomaps.com/20261102.pmtiles',
      'out.pmtiles',
      `--bbox=${west},${south},${east},${north}`,
      '--maxzoom=13',
    ]);
  });
});
