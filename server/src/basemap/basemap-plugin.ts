import fastifyStatic from '@fastify/static';
import type { FastifyPluginAsync } from 'fastify';
import { BASEMAP_URL } from '@ksojecki/transport-heat-map-shared';
import { BASEMAP_FILE } from './basemap-build.ts';

const BASEMAP_PREFIX = BASEMAP_URL.slice(0, BASEMAP_URL.lastIndexOf('/') + 1);

/**
 * Serves the PMTiles file from the data directory. @fastify/static streams it and answers Range
 * requests with 206, so the file is never loaded into memory. The file changes only on a rebuild,
 * so clients may revalidate daily rather than on every tile read.
 */
export const basemapPlugin: FastifyPluginAsync<{ directory: string }> = async (app, options) => {
  await app.register(fastifyStatic, {
    root: options.directory,
    prefix: BASEMAP_PREFIX,
    decorateReply: false,
    index: false,
    allowedPath: (pathName) => pathName.endsWith(`/${BASEMAP_FILE}`),
    maxAge: '1d',
  });
};
