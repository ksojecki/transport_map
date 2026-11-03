import { once } from 'node:events';
import { unlinkSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseRequest, fixture } from '../coverage/fixtures.test-utils.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';
import { routingPlugin } from './plugin.ts';
import * as routing from '../coverage/coverage.ts';

vi.mock('../coverage/coverage.ts', async (importOriginal) => {
  const original = await importOriginal<typeof routing>();
  return {
    ...original,
    calculateCoverage: vi.fn<typeof routing.calculateCoverage>(original.calculateCoverage),
  };
});

const storePath = join(dirname(fileURLToPath(import.meta.url)), `abort-${process.pid}.bin`);
afterEach(() => unlinkSync(storePath));

describe('coverage gate over a real socket', () => {
  it('frees the gate when queued clients disconnect while the event loop is blocked', async () => {
    const { db, addProvider, addStop, addTrip } = fixture();
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    writeFileSync(storePath, buildTimetableStore(db));
    db.close();
    const original = vi.mocked(routing.calculateCoverage).getMockImplementation()!;
    const clients: Socket[] = [];
    const body = JSON.stringify(baseRequest);
    // While the slot is held the event loop stalls; queued clients write their request and
    // close inside the stall, so the server only sees complete, already-closed requests.
    vi.mocked(routing.calculateCoverage).mockImplementationOnce((...args) => {
      for (const client of clients) {
        client.write(body);
        client.resetAndDestroy();
      }
      const end = Date.now() + 300;
      while (Date.now() < end) {
        // busy wait
      }
      return original(...args);
    });
    const app = Fastify({ logger: false });
    await app.register(routingPlugin, { storePath });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const send = () =>
      new Promise<number>((resolve, reject) => {
        const req = httpRequest(
          {
            port,
            host: '127.0.0.1',
            path: '/api/coverage',
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(body),
            },
          },
          (res) => {
            res.resume();
            res.on('end', () => resolve(res.statusCode!));
          },
        );
        req.on('error', reject);
        req.end(body);
      });
    try {
      const connected = Array.from({ length: 3 }, () => connect(port, '127.0.0.1'));
      await Promise.all(connected.map((client) => once(client, 'connect')));
      for (const client of connected) {
        client.write(
          `POST /api/coverage HTTP/1.1\r\nhost: x\r\ncontent-type: application/json\r\ncontent-length: ${Buffer.byteLength(body)}\r\n\r\n`,
        );
        clients.push(client);
      }
      const first = send();
      const survivor = send();
      expect(await first).toBe(200);
      await expect(
        Promise.race([
          survivor,
          new Promise((_, reject) => setTimeout(() => reject(new Error('gate stuck')), 3000)),
        ]),
      ).resolves.toBe(200);
      expect(await send()).toBe(200);
    } finally {
      await app.close();
    }
  }, 15_000);
});
