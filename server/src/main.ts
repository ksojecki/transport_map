import fastifyCompress from '@fastify/compress';
import fastifyHelmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import { resolve } from 'node:path';
import { helmetContentSecurityPolicy } from './platform/contentSecurityPolicy.ts';
import { startServer } from './platform/startServer.ts';
import { projectConfig } from './projectConfig.ts';
import { basemapPlugin } from './basemap/basemap-plugin.ts';
import { routingPlugin } from './routing/index.ts';
import { resolveDataDirectory } from './routing/data-directory.ts';

export const serverProject = projectConfig.projectId;

const webDirectory = resolve(process.env.TRANSPORT_HEAT_MAP_WEB_DIR ?? projectConfig.webDirectory);

startServer({
  async register(app) {
    await app.register(fastifyCompress);
    await app.register(fastifyHelmet, { contentSecurityPolicy: helmetContentSecurityPolicy() });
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
  },
});
