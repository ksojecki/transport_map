import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { assert, describe, test } from 'vitest';
import { resolveDataDirectory } from './data-directory.ts';
import { buildTimetableStore, loadTimetableStore } from './timetable-store.ts';
import { buildCases, runMatrix, summarize } from './golden-matrix.test-utils.ts';

const dataDirectory = resolveDataDirectory();
const dbPath = join(dataDirectory, 'gtfs.sqlite');
const reportPath = join(dataDirectory, 'golden-real.json');
// Every real date has calendar_dates rows (gdynia is exception-driven); 2026-11-01 is a Sunday.
const dates = {
  main: '2026-10-27',
  previousDay: '2026-10-25',
  exceptions: '2026-11-01',
};
const open = () => new Database(dbPath, { readonly: true });
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

describe.skipIf(process.env.GOLDEN_REAL !== '1' || !existsSync(dbPath))('real GTFS golden', () => {
  test(
    'is deterministic across fresh handles',
    () => {
      const cases = buildCases(dates);
      const built = open();
      const store = loadTimetableStore(buildTimetableStore(built));
      built.close();
      let t = Date.now();
      const first = runMatrix(open, cases, store);
      process.stdout.write(`run 1: ${Date.now() - t} ms\n`);
      t = Date.now();
      const second = runMatrix(open, cases, store);
      process.stdout.write(`run 2: ${Date.now() - t} ms\n`);

      const report = Object.fromEntries(
        Object.entries(first).map(([name, json]) => [
          name,
          { sha256: sha(json), ...summarize(json) },
        ]),
      );
      const trivial = Object.entries(report)
        .filter(([, r]) => r.status !== 'ok' || r.destinations === 0)
        .map(([name]) => name);
      process.stdout.write(
        `real cases=${cases.length} trivial=${trivial.length}: ${trivial.join(', ')}\n`,
      );

      for (const name of Object.keys(first)) {
        assert.equal(sha(second[name] ?? ''), report[name]?.sha256, `nondeterministic: ${name}`);
      }
      if (process.env.GOLDEN_REAL_COMPARE === '1' && existsSync(reportPath)) {
        assert.deepEqual(report, JSON.parse(readFileSync(reportPath, 'utf8')));
      } else {
        writeFileSync(reportPath, `${JSON.stringify(report, null, 1)}\n`);
      }
    },
    30 * 60_000,
  );
});
