import { isMainThread } from 'node:worker_threads';
import { initializeServerTelemetry } from './telemetry.ts';

// Loaded with `node --import` so OpenTelemetry starts before the app imports `http`; the HTTP
// instrumentation only patches modules that load after it. Workers (pino transport) inherit
// execArgv and must not start a second SDK.
if (isMainThread) {
  initializeServerTelemetry();
}
