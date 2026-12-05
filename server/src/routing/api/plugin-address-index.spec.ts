import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeAddressIndex } from '../address-index/address-index-write.ts';
import { routingPlugin } from './plugin.ts';
import { fixture } from '../coverage/fixtures.test-utils.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';

let directory: string;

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
  const app = Fastify({ logger: false });
  await app.register(routingPlugin, { storePath });
  return app;
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'plugin-address-'));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('address routes with a local index', () => {
  it('answers suggest and search locally, with diacritics folded', async () => {
    const app = await buildApp(true);
    const expected = {
      results: [{ address: 'Długa 5, Gdańsk', latitude: 54.35, longitude: 18.65 }],
    };
    const suggest = await app.inject('/api/addresses/suggest?q=Dluga%205%20gdan');
    const search = await app.inject('/api/addresses/search?q=Dluga%205%20Gdansk');
    expect(suggest.json()).toEqual(expected);
    expect(search.json()).toEqual(expected);
    await app.close();
  });

  it('returns no results when nothing matches locally', async () => {
    const app = await buildApp(true);
    const responses = await Promise.all(
      ['suggest', 'search'].map((route) => app.inject(`/api/addresses/${route}?q=Nieznana%2099`)),
    );
    for (const response of responses) {
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ results: [] });
    }
    await app.close();
  });

  it('returns no results when the index file is missing', async () => {
    const app = await buildApp(false);
    const response = await app.inject('/api/addresses/suggest?q=Dluga%205%20gdan');
    expect(response.json()).toEqual({ results: [] });
    await app.close();
  });
});
