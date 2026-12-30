import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createHealthServer, SourceHealthTracker } from './health.ts';

describe('collector health server', () => {
  const servers: Array<ReturnType<typeof createHealthServer>> = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map(
        (server) =>
          new Promise<void>((resolve) => {
            server.close(() => resolve());
          }),
      ),
    );
  });

  async function startTestServer(dbOk: boolean, tracker: SourceHealthTracker): Promise<string> {
    const server = createHealthServer({
      host: '127.0.0.1',
      port: 0,
      checkDatabase: async () => dbOk,
      tracker,
    });
    servers.push(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    return `http://127.0.0.1:${address.port}`;
  }

  it('returns 200 with per-source last-success timestamps when database is reachable', async () => {
    const tracker = new SourceHealthTracker();
    tracker.recordSuccess('gtfs-rt:gdansk', new Date('2026-12-30T10:00:00.000Z'));
    tracker.recordError('tristar', 'timeout', new Date('2026-12-30T10:01:00.000Z'));

    const baseUrl = await startTestServer(true, tracker);
    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      database: 'ready',
      sources: {
        'gtfs-rt:gdansk': {
          lastSuccessAt: '2026-12-30T10:00:00.000Z',
          lastErrorAt: null,
          lastError: null,
        },
        tristar: {
          lastSuccessAt: null,
          lastErrorAt: '2026-12-30T10:01:00.000Z',
          lastError: 'timeout',
        },
      },
    });
  });

  it('returns 503 when database check fails', async () => {
    const tracker = new SourceHealthTracker();
    const baseUrl = await startTestServer(false, tracker);
    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      status: 'degraded',
      database: 'unavailable',
    });
  });
});
