import Fastify, { type FastifyInstance } from 'fastify';
import { loadEnv } from './env.ts';
import { createRootLogger, shutdownLogger } from './logger.ts';
import { resolveServerRuntime } from './serverRuntime.ts';
import { setupServerTelemetry, shutdownServerTelemetry } from './telemetry.ts';

export interface StartServerOptions {
  register: (server: FastifyInstance) => Promise<void> | void;
}

function registerShutdown(server: FastifyInstance): () => void {
  const shutdown = () => {
    void server.close().catch((error: unknown) => {
      server.log.error(error, 'Graceful shutdown failed');
      process.exitCode = 1;
    });
  };
  server.addHook('onClose', async () => {
    process.removeListener('SIGINT', shutdown);
    process.removeListener('SIGTERM', shutdown);
    await shutdownServerTelemetry();
    await shutdownLogger(server.log as Parameters<typeof shutdownLogger>[0]);
  });
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return shutdown;
}

/** Fastify with optional local HTTPS, telemetry, error logging and graceful shutdown on SIGINT and SIGTERM. */
export function createServer(env: NodeJS.ProcessEnv = process.env): {
  server: FastifyInstance;
  host: string;
  port: number;
} {
  const { host, port, https, trustProxy } = resolveServerRuntime(env);
  const loggerInstance = createRootLogger();
  // Request URLs carry address searches; keep them out of exported logs.
  const disableRequestLogging = true;
  const server = (https === undefined
    ? Fastify({ loggerInstance, trustProxy, disableRequestLogging })
    : Fastify({
        loggerInstance,
        https,
        trustProxy,
        disableRequestLogging,
      })) as unknown as FastifyInstance;
  setupServerTelemetry(server);

  server.addHook('onError', async (request, reply, error) => {
    request.log.error(
      {
        err: error,
        method: request.method,
        url: request.url.split('?')[0],
        statusCode: reply.statusCode,
      },
      'Unhandled route error',
    );
  });
  return { server, host, port };
}

export function startServer({ register }: StartServerOptions): void {
  loadEnv();
  const { server, host, port } = createServer();

  server.register(async (instance) => {
    await register(instance);
  });

  const shutdown = registerShutdown(server);

  server.listen({ port, host }, (error) => {
    if (error) {
      server.log.error(error);
      process.exitCode = 1;
      shutdown();
      return;
    }
    server.log.info({ host, port }, 'Server ready');
  });
}
