import Fastify from 'fastify';
import fastifyCompress from '@fastify/compress';
import fastifyHelmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import { resolve } from 'node:path';
import { projectConfig } from './projectConfig.ts';
import { basemapPlugin } from './basemap/basemap-plugin.ts';
import { routingPlugin } from './routing/index.ts';
import { resolveDataDirectory } from './routing/data-directory.ts';
import { createRootLogger, shutdownLogger } from '@ksojecki/platform-server-platform/logger';

export const serverProject = projectConfig.projectId;

const app = Fastify({ loggerInstance: createRootLogger(projectConfig.projectId) });
const webDirectory = resolve(process.env.TRANSPORT_HEAT_MAP_WEB_DIR ?? projectConfig.webDirectory);

await app.register(fastifyCompress);
// The Vite dev server needs an inline preamble and an HMR websocket, so CSP is production-only.
await app.register(fastifyHelmet, {
  contentSecurityPolicy:
    process.env.NODE_ENV === 'production'
      ? {
          directives: {
            'img-src': ["'self'", 'data:', 'blob:'],
            'upgrade-insecure-requests': null,
          },
        }
      : false,
});
await app.register(routingPlugin);
await app.register(basemapPlugin, { directory: resolveDataDirectory() });
await app.register(fastifyStatic, {
  root: webDirectory,
  prefix: '/',
  wildcard: false,
});
app.setNotFoundHandler((request, reply) => {
  if (request.url.startsWith('/api/')) {
    return reply.code(404).send({ error: 'Not found' });
  }
  return reply.type('text/html; charset=utf-8').sendFile('index.html');
});

try {
  await app.listen({
    host: process.env.HOST || projectConfig.defaultHost,
    port: Number(process.env.PORT || projectConfig.defaultPort),
  });
} catch (error) {
  app.log.error(error);
  await app.close();
  await shutdownLogger(app.log as Parameters<typeof shutdownLogger>[0]);
  process.exitCode = 1;
}
