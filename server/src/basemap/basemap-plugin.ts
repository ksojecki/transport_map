import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { BASEMAP_URL } from '@ksojecki/transport-heat-map-shared';
import { BASEMAP_FILE } from './basemap-build.ts';

const BASEMAP_PREFIX = BASEMAP_URL.slice(0, BASEMAP_URL.lastIndexOf('/') + 1);
const HASH_LENGTH = 12;
const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const REVALIDATE_CACHE_CONTROL = 'no-cache';

export interface BasemapInfo {
  /** Content-hashed URL when `basemap.pmtiles` exists, otherwise the unversioned `BASEMAP_URL`. */
  url: string;
  /** Short SHA-256 hex digest of `basemap.pmtiles`, or `undefined` when the file is absent. */
  version: string | undefined;
}

export interface BasemapPluginOptions {
  directory: string;
  /** Precomputed basemap metadata; computed from `directory` when omitted. */
  basemap?: BasemapInfo;
}

function hashFilePrefix(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').slice(0, HASH_LENGTH)));
  });
}

/**
 * Computes the content-hashed URL for `basemap.pmtiles` by streaming it once at startup.
 * Falls back to the unversioned URL when the file is absent (dev without a built basemap).
 */
export async function resolveBasemapInfo(directory: string): Promise<BasemapInfo> {
  const filePath = join(directory, BASEMAP_FILE);
  if (!existsSync(filePath)) {
    return { url: BASEMAP_URL, version: undefined };
  }
  const version = await hashFilePrefix(filePath);
  return {
    url: `${BASEMAP_PREFIX}basemap.${version}.pmtiles`,
    version,
  };
}

function ifNoneMatchMatches(header: string | undefined, etag: string): boolean {
  if (!header) {
    return false;
  }
  return header
    .split(',')
    .map((token) => token.trim())
    .some((token) => token === '*' || token === etag || token === `W/${etag}`);
}

/**
 * Serves the PMTiles file from the data directory with Range support and a strong ETag.
 * The content-hashed URL is cached immutably so browser range caches (notably Safari) never mix
 * byte offsets from an older build with ranges from a newer one; the unversioned URL revalidates.
 */
export const basemapPlugin: FastifyPluginAsync<BasemapPluginOptions> = async (app, options) => {
  const basemap = options.basemap ?? (await resolveBasemapInfo(options.directory));

  await app.register(fastifyStatic, {
    root: options.directory,
    serve: false,
    etag: false,
    cacheControl: false,
  });

  const serveBasemap = (request: FastifyRequest, reply: FastifyReply, cacheControl: string) => {
    if (!basemap.version) {
      return reply.code(404).send({ error: 'Not found' });
    }
    const etag = `"${basemap.version}"`;
    reply.header('cache-control', cacheControl);
    reply.header('etag', etag);

    if (ifNoneMatchMatches(request.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }

    const ifRange = request.headers['if-range'];
    if (typeof ifRange === 'string' && ifRange.includes('"') && ifRange.trim() === etag) {
      delete request.raw.headers['if-range'];
    }

    return reply.sendFile(BASEMAP_FILE);
  };

  app.get(BASEMAP_URL, (request, reply) => serveBasemap(request, reply, REVALIDATE_CACHE_CONTROL));

  if (basemap.version) {
    app.get(basemap.url, (request, reply) => serveBasemap(request, reply, IMMUTABLE_CACHE_CONTROL));
  }
};
