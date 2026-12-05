import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { resolveDataDirectory } from '../data-directory.ts';
import { generateAccessBenchmarks } from './generate-access-metrics.ts';

// Usage: setup:access-metrics [-- --workday=YYYY-MM-DD --sunday=YYYY-MM-DD --store=PATH --out=PATH]
const { values } = parseArgs({
  options: {
    workday: { type: 'string' },
    sunday: { type: 'string' },
    store: { type: 'string' },
    out: { type: 'string' },
  },
});
const dataDirectory = resolveDataDirectory();
const started = performance.now();

await generateAccessBenchmarks({
  storePath: values.store ?? join(dataDirectory, 'timetable.bin'),
  outputPath: values.out ?? join(dataDirectory, 'access-benchmarks.json'),
  dates: { workday: values.workday, sunday: values.sunday },
});
console.log(`Total ${((performance.now() - started) / 1000).toFixed(1)} s`);
