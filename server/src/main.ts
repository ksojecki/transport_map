import fastifyCompress from '@fastify/compress';
import fastifyHelmet from '@fastify/helmet';
import { resolve } from 'node:path';
import { helmetContentSecurityPolicy } from './platform/contentSecurityPolicy.ts';
import { startServer } from './platform/startServer.ts';
import { projectConfig } from './projectConfig.ts';
import { basemapPlugin, resolveBasemapInfo } from './basemap/basemap-plugin.ts';
import { isLiveTrafficEnabled } from './live-traffic/live-traffic-plugin.ts';
import { routingPlugin } from './routing/index.ts';
import { resolveDataDirectory } from './routing/data-directory.ts';
import { registerWebStatic } from './web-static-plugin.ts';

export const serverProject = projectConfig.projectId;

const webDirectory = resolve(process.env.TRANSPORT_HEAT_MAP_WEB_DIR ?? projectConfig.webDirectory);

startServer({
  async register(app) {
    const dataDirectory = resolveDataDirectory();
    const basemap = await resolveBasemapInfo(dataDirectory);

    await app.register(fastifyCompress);
    await app.register(fastifyHelmet, { contentSecurityPolicy: helmetContentSecurityPolicy() });
    await app.register(routingPlugin);
    await app.register(basemapPlugin, { directory: dataDirectory, basemap });
    await registerWebStatic(app, {
      webDirectory,
      basemapUrl: basemap.url,
      liveTrafficEnabled: isLiveTrafficEnabled(),
    });
  },
});
