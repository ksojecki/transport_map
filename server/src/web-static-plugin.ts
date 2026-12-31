import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { BASEMAP_URL_META_NAME, LIVE_TRAFFIC_META_NAME } from '@ksojecki/transport-heat-map-shared';

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const REVALIDATE_CACHE_CONTROL = 'no-cache';

export interface WebStaticPluginOptions {
  webDirectory: string;
  basemapUrl: string;
  liveTrafficEnabled?: boolean;
}

function escapeAttribute(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

function injectMeta(html: string, name: string, content: string): string {
  const metaTag = `<meta name="${name}" content="${escapeAttribute(content)}" />`;
  return html.includes('</head>') ? html.replace('</head>', `    ${metaTag}\n  </head>`) : html;
}

/** Inserts `<meta name="basemap-url">` into `<head>` so the client loads the versioned PMTiles URL on first paint. */
export function injectBasemapMeta(html: string, basemapUrl: string): string {
  return injectMeta(html, BASEMAP_URL_META_NAME, basemapUrl);
}

function renderIndexHtml(html: string, options: WebStaticPluginOptions): string {
  const withBasemap = injectBasemapMeta(html, options.basemapUrl);
  return options.liveTrafficEnabled
    ? injectMeta(withBasemap, LIVE_TRAFFIC_META_NAME, 'true')
    : withBasemap;
}

function isHashedAsset(webDirectory: string, filePath: string): boolean {
  const rel = relative(webDirectory, filePath);
  return rel === 'assets' || rel.startsWith(`assets${sep}`);
}

/**
 * Serves the client SPA from `web/dist/client`:
 * - Vite's content-hashed `/assets/*` files are served immutably.
 * - Unhashed static files and `index.html` revalidate (`no-cache`).
 * - `index.html` carries `<meta name="basemap-url">` with the server's content-hashed PMTiles URL,
 *   and `<meta name="live-traffic" content="true">` only when live traffic is enabled.
 */
export async function registerWebStatic(
  app: FastifyInstance,
  options: WebStaticPluginOptions,
): Promise<void> {
  const root = resolve(options.webDirectory);
  const indexPath = join(root, 'index.html');
  const indexHtml = existsSync(indexPath)
    ? renderIndexHtml(readFileSync(indexPath, 'utf8'), options)
    : undefined;

  const sendIndex = (reply: FastifyReply) => {
    if (indexHtml === undefined) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply
      .header('cache-control', REVALIDATE_CACHE_CONTROL)
      .type('text/html; charset=utf-8')
      .send(indexHtml);
  };

  await app.register(fastifyStatic, {
    root,
    prefix: '/',
    index: false,
    wildcard: false,
    cacheControl: false,
    allowedPath: (pathName) => pathName !== '/index.html',
    setHeaders(reply, filePath) {
      reply.header(
        'cache-control',
        isHashedAsset(root, filePath) ? IMMUTABLE_CACHE_CONTROL : REVALIDATE_CACHE_CONTROL,
      );
    },
  });

  app.get('/', (_request, reply) => sendIndex(reply));

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return sendIndex(reply);
  });
}
