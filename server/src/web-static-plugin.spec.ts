import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { basemapPlugin, resolveBasemapInfo } from './basemap/basemap-plugin.ts';
import { injectBasemapMeta, registerWebStatic } from './web-static-plugin.ts';

let rootDirectory: string;
let webDirectory: string;
let dataDirectory: string;

beforeEach(() => {
  rootDirectory = mkdtempSync(join(tmpdir(), 'web-static-'));
  webDirectory = join(rootDirectory, 'web');
  dataDirectory = join(rootDirectory, 'data');
  mkdirSync(join(webDirectory, 'assets'), { recursive: true });
  mkdirSync(dataDirectory, { recursive: true });
  writeFileSync(
    join(webDirectory, 'index.html'),
    '<!doctype html><html><head><title>App</title></head><body></body></html>',
  );
  writeFileSync(join(webDirectory, 'assets', 'index-ABC123.js'), 'console.log("app");');
  writeFileSync(join(webDirectory, 'theme-init.js'), 'console.log("theme");');
  writeFileSync(join(dataDirectory, 'basemap.pmtiles'), Buffer.from('PMTiles-test-data'));
});

afterEach(() => {
  rmSync(rootDirectory, { recursive: true, force: true });
});

describe('web static plugin', () => {
  it('injects the versioned basemap meta tag and sets no-cache on index.html and SPA fallbacks', async () => {
    const basemap = await resolveBasemapInfo(dataDirectory);
    const app = Fastify();
    await app.register(basemapPlugin, { directory: dataDirectory, basemap });
    await registerWebStatic(app, { webDirectory, basemapUrl: basemap.url });

    const responses = await Promise.all(
      ['/', '/index.html', '/map', '/sources'].map((url) => app.inject({ url })),
    );
    for (const response of responses) {
      expect(response.statusCode).toBe(200);
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.body).toContain(`<meta name="basemap-url" content="${basemap.url}" />`);
    }

    const api404 = await app.inject({ url: '/api/does-not-exist' });
    expect(api404.statusCode).toBe(404);
    expect(api404.json()).toEqual({ error: 'Not found' });
    await app.close();
  });

  it('adds the live-traffic meta tag only when the flag is on, and never answers /api/live-traffic with HTML', async () => {
    const enabled = Fastify();
    await registerWebStatic(enabled, {
      webDirectory,
      basemapUrl: '/api/basemap/basemap.pmtiles',
      liveTrafficEnabled: true,
    });
    const withFlag = await enabled.inject({ url: '/' });
    expect(withFlag.body).toContain('<meta name="live-traffic" content="true" />');
    const apiMiss = await enabled.inject({ url: '/api/live-traffic' });
    expect(apiMiss.statusCode).toBe(404);
    expect(apiMiss.json()).toEqual({ error: 'Not found' });
    await enabled.close();

    const disabled = Fastify();
    await registerWebStatic(disabled, { webDirectory, basemapUrl: '/api/basemap/basemap.pmtiles' });
    const withoutFlag = await disabled.inject({ url: '/' });
    expect(withoutFlag.body).not.toContain('live-traffic');
    await disabled.close();
  });

  it('serves Vite hashed /assets/* immutably and unhashed static files with no-cache', async () => {
    const app = Fastify();
    await registerWebStatic(app, { webDirectory, basemapUrl: '/api/basemap/basemap.pmtiles' });

    const asset = await app.inject({ url: '/assets/index-ABC123.js' });
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const theme = await app.inject({ url: '/theme-init.js' });
    expect(theme.statusCode).toBe(200);
    expect(theme.headers['cache-control']).toBe('no-cache');
    await app.close();
  });

  it('escapes attribute characters when injecting the meta tag', () => {
    const html = injectBasemapMeta('<head></head>', '/api/basemap/basemap."test".pmtiles');
    expect(html).toContain('content="/api/basemap/basemap.&quot;test&quot;.pmtiles"');
  });
});
