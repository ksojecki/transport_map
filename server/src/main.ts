import Fastify from 'fastify';
import fastifyCompress from '@fastify/compress';
import fastifyStatic from '@fastify/static';
import { resolve } from 'node:path';
import { projectConfig } from './projectConfig.ts';
import { routingPlugin } from './routing/index.ts';
import { createRootLogger, shutdownLogger } from '@ksojecki/platform-server-platform/logger';

export const serverProject = projectConfig.projectId;

const app = Fastify({ loggerInstance: createRootLogger(projectConfig.projectId) });
const webDirectory = resolve(process.env.TRANSPORT_HEAT_MAP_WEB_DIR ?? projectConfig.webDirectory);

await app.register(fastifyCompress);
await app.register(routingPlugin);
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
