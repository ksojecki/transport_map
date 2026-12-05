import { metrics, SpanKind } from '@opentelemetry/api';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import {
  AggregationTemporality,
  createAllowListAttributesProcessor,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import type { ViewOptions } from '@opentelemetry/sdk-metrics';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';
import type { FastifyInstance } from 'fastify';
import { loadEnv, SERVICE_NAME, serviceVersion } from './env.ts';

export interface DynatraceOtlpConfig {
  endpoint: string;
  headers: Record<string, string>;
}

export function getDynatraceMetricExporterOptions(config: DynatraceOtlpConfig) {
  return {
    url: `${config.endpoint}/v1/metrics`,
    headers: config.headers,
    temporalityPreference: AggregationTemporality.DELTA,
  };
}

function parseDynatraceOtlpEndpoint(endpoint: string): string {
  const errorMessage = 'DT_OTLP_ENDPOINT must be a valid HTTPS URL ending in /api/v2/otlp';
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error(errorMessage);
  }
  if (
    parsed.protocol !== 'https:' ||
    (parsed.pathname !== '/api/v2/otlp' && parsed.pathname !== '/api/v2/otlp/') ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(errorMessage);
  }
  return parsed.toString().replace(/\/$/, '');
}

export function getDynatraceOtlpConfig(
  env: NodeJS.ProcessEnv = process.env,
): DynatraceOtlpConfig | undefined {
  if (env.OTEL_ENABLED !== 'true') {
    return undefined;
  }

  const endpoint = env.DT_OTLP_ENDPOINT;
  if (!endpoint) {
    throw new Error('DT_OTLP_ENDPOINT is required when OTEL_ENABLED=true');
  }
  const normalizedEndpoint = parseDynatraceOtlpEndpoint(endpoint);
  const platformToken = env.DT_PLATFORM_TOKEN;
  const apiToken = env.DT_API_TOKEN;
  if (Boolean(platformToken) === Boolean(apiToken)) {
    throw new Error('Set exactly one of DT_PLATFORM_TOKEN or DT_API_TOKEN when OTEL_ENABLED=true');
  }
  return {
    endpoint: normalizedEndpoint,
    headers: platformToken
      ? { Authorization: `Bearer ${platformToken}` }
      : { Authorization: `Api-Token ${apiToken}` },
  };
}

const standardMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const safeMethod = (value: unknown): string | undefined =>
  typeof value === 'string' && standardMethods.has(value) ? value : undefined;

export function sanitizeSpanForExport(span: ReadableSpan): ReadableSpan {
  const method = safeMethod(span.attributes['http.request.method']);
  const status = span.attributes['http.response.status_code'];
  const attributes = {
    ...(typeof method === 'string' ? { 'http.request.method': method } : {}),
    ...(typeof status === 'number' ? { 'http.response.status_code': status } : {}),
  };
  return Object.assign(Object.create(Object.getPrototypeOf(span)) as ReadableSpan, span, {
    name: `${span.kind === SpanKind.CLIENT ? 'HTTP client' : 'HTTP server'}${method ? ` ${method}` : ''}`,
    attributes,
    events: [],
    links: [],
    status: { code: span.status.code },
  });
}

export const serverMetricViews: ViewOptions[] = [
  {
    instrumentName: '*',
    attributesProcessors: [
      createAllowListAttributesProcessor(['http.request.method', 'http.response.status_code']),
    ],
  },
];

// No parameter property: `node --experimental-strip-types` loads this file in development.
class SanitizingTraceExporter implements SpanExporter {
  private readonly exporter: OTLPTraceExporter;

  constructor(exporter: OTLPTraceExporter) {
    this.exporter = exporter;
  }

  export(spans: ReadableSpan[], callback: Parameters<SpanExporter['export']>[1]): void {
    this.exporter.export(spans.map(sanitizeSpanForExport), callback);
  }

  forceFlush(): Promise<void> {
    return this.exporter.forceFlush();
  }

  shutdown(): Promise<void> {
    return this.exporter.shutdown();
  }
}

interface TelemetryState {
  sdk?: NodeSDK;
  shutdown?: Promise<void>;
}

const telemetryStateKey = Symbol.for('@ksojecki/transport-heat-map-server/server-telemetry');
const globalState = globalThis as typeof globalThis & Record<symbol, TelemetryState | undefined>;
const telemetryState = (globalState[telemetryStateKey] ??= {});

export function initializeServerTelemetry(): void {
  loadEnv();
  if (process.env.OTEL_ENABLED !== 'true' || telemetryState.sdk || telemetryState.shutdown) {
    return;
  }

  const config = getDynatraceOtlpConfig();
  if (!config) {
    return;
  }
  const exporterOptions = (signal: 'traces' | 'metrics') => ({
    url: `${config.endpoint}/v1/${signal}`,
    headers: config.headers,
  });

  telemetryState.sdk = new NodeSDK({
    autoDetectResources: false,
    resource: serverTelemetryResource(),
    views: serverMetricViews,
    traceExporter: new SanitizingTraceExporter(new OTLPTraceExporter(exporterOptions('traces'))),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(getDynatraceMetricExporterOptions(config)),
      }),
    ],
    instrumentations: [
      new HttpInstrumentation({
        headersToSpanAttributes: {},
        startIncomingSpanHook: () => ({}),
        startOutgoingSpanHook: () => ({}),
      }),
    ],
  });
  telemetryState.sdk.start();
}

/** `service.name` and `service.version` for every exported span, metric and log. */
export function serverTelemetryResource() {
  return resourceFromAttributes({
    'service.name': SERVICE_NAME,
    'service.version': serviceVersion(),
  });
}

export function registerServerMetrics(server: FastifyInstance): void {
  if (process.env.OTEL_ENABLED !== 'true') {
    return;
  }

  const meter = metrics.getMeter('platform-server');
  const requestCount = meter.createCounter('http.server.request.count');
  const requestDuration = meter.createHistogram('http.server.request.duration', { unit: 'ms' });
  const startedAtByRequest = new WeakMap<object, number>();

  server.addHook('onRequest', async (request) => {
    startedAtByRequest.set(request, performance.now());
  });
  server.addHook('onResponse', async (request, reply) => {
    const method = safeMethod(request.method) ?? '_OTHER';
    const attributes = {
      'http.request.method': method,
      'http.response.status_code': reply.statusCode,
    };
    requestCount.add(1, attributes);
    const startedAt = startedAtByRequest.get(request);
    startedAtByRequest.delete(request);
    if (typeof startedAt === 'number') {
      requestDuration.record(performance.now() - startedAt, attributes);
    }
  });
}

export function setupServerTelemetry(server: FastifyInstance): void {
  initializeServerTelemetry();
  registerServerMetrics(server);
}

export async function shutdownServerTelemetry(): Promise<void> {
  if (telemetryState.shutdown) {
    return telemetryState.shutdown;
  }
  const activeSdk = telemetryState.sdk;
  telemetryState.sdk = undefined;
  if (!activeSdk) {
    return;
  }
  telemetryState.shutdown = activeSdk.shutdown().finally(() => {
    telemetryState.shutdown = undefined;
  });
  return telemetryState.shutdown;
}
