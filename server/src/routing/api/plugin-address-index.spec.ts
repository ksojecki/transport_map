import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeAddressIndex } from '../address-index/address-index-write.ts';
import { routingPlugin } from './plugin.ts';
import { fixture } from '../coverage/fixtures.test-utils.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';

let directory: string;
let calls: string[];
let logLines: Array<Record<string, unknown>>;

const fetcher: typeof fetch = async (input) => {
  const url = String(input);
  calls.push(url);
  return url.startsWith('https://photon.komoot.io/')
    ? new Response(
        JSON.stringify({
          features: [
            {
              properties: { street: 'Remote', housenumber: '9', city: 'Gdynia' },
              geometry: { coordinates: [18.5, 54.5] },
            },
          ],
        }),
      )
    : new Response(
        JSON.stringify([
          {
            display_name: 'Remote 9, Gdynia',
            lat: '54.5',
            lon: '18.5',
            address: { city: 'Gdynia' },
          },
        ]),
      );
};

async function buildApp(withIndex: boolean) {
  const { db, addProvider, addStop } = fixture();
  addProvider('p');
  addStop('p', 'p:start', 54.35, 18.65);
  const storePath = join(directory, 'timetable.bin');
  writeFileSync(storePath, buildTimetableStore(db));
  db.close();
  if (withIndex) {
    writeAddressIndex(
      join(directory, 'address-index.sqlite'),
      [
        {
          kind: 'address',
          street: 'Długa',
          housenumber: '5',
          city: 'Gdańsk',
          latitude: 54.35,
          longitude: 18.65,
        },
      ],
      'test',
    );
  }
  const stream = new Writable({
    write(chunk, _encoding, done) {
      logLines.push(JSON.parse(String(chunk)));
      done();
    },
  });
  const app = Fastify({ logger: { level: 'warn', stream } });
  await app.register(routingPlugin, {
    storePath,
    fetch: fetcher,
    addressProviderIntervalMs: 0,
  });
  return app;
}

const fallbackLogs = () =>
  logLines.filter((line) => line.msg === 'Address lookup fell back to a third-party provider');

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'plugin-address-'));
  calls = [];
  logLines = [];
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('address routes with a local index', () => {
  it('answers suggest and search locally, with diacritics folded, and logs nothing extra', async () => {
    const app = await buildApp(true);
    const expected = {
      results: [{ address: 'Długa 5, Gdańsk', latitude: 54.35, longitude: 18.65 }],
    };
    const suggest = await app.inject('/api/addresses/suggest?q=Dluga%205%20gdan');
    const search = await app.inject('/api/addresses/search?q=Dluga%205%20Gdansk');
    expect(suggest.json()).toEqual(expected);
    expect(search.json()).toEqual(expected);
    expect(calls).toEqual([]);
    expect(fallbackLogs()).toEqual([]);
    await app.close();
  });

  it('falls back to Photon for suggest and logs a warning with the normalized query', async () => {
    const app = await buildApp(true);
    const response = await app.inject('/api/addresses/suggest?q=%20Nieznana%20%20%2099%20');
    expect(response.statusCode).toBe(200);
    expect(response.json().results).toEqual([
      { address: 'Remote 9, Gdynia', latitude: 54.5, longitude: 18.5 },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('photon.komoot.io');
    expect(fallbackLogs()).toMatchObject([{ level: 40, query: 'nieznana 99', provider: 'photon' }]);
    await app.close();
  });

  it('falls back to Nominatim for search and logs the provider', async () => {
    const app = await buildApp(true);
    const response = await app.inject('/api/addresses/search?q=Nieznana%2099');
    expect(response.statusCode).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('nominatim.openstreetmap.org');
    expect(fallbackLogs()).toMatchObject([{ query: 'nieznana 99', provider: 'nominatim' }]);
    await app.close();
  });

  it('logs every fallback, even when the provider answer is cached', async () => {
    const app = await buildApp(true);
    await app.inject('/api/addresses/suggest?q=Nieznana%2099');
    await app.inject('/api/addresses/suggest?q=Nieznana%2099');
    expect(calls).toHaveLength(1);
    expect(fallbackLogs()).toHaveLength(2);
    await app.close();
  });

  it('uses the providers for every lookup when the index file is missing', async () => {
    const app = await buildApp(false);
    await app.inject('/api/addresses/suggest?q=Dluga%205%20gdan');
    expect(calls).toHaveLength(1);
    expect(fallbackLogs()).toMatchObject([{ query: 'dluga 5 gdan', provider: 'photon' }]);
    await app.close();
  });
});
