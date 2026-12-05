import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpanKind, SpanStatusCode } from '@opentelemetry/api';
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import { TracerProvider } from '@opentelemetry/sdk-trace';
import type { ReadableSpan } from '@opentelemetry/sdk-trace';
import {
  getDynatraceMetricExporterOptions,
  getDynatraceOtlpConfig,
  initializeServerTelemetry,
  serverTelemetryResource,
  sanitizeSpanForExport,
  serverMetricViews,
} from './telemetry.ts';

const duplicateModulePath = './telemetry.ts?duplicate-copy';

function createSpan(kind: number): ReadableSpan {
  return {
    kind,
    attributes: {},
    events: [],
    links: [],
    status: { code: 0 },
  } as unknown as ReadableSpan;
}

describe('server telemetry span sanitization', () => {
  it('preserves SDK span behavior while exporting only sanitized fields', async () => {
    let readableSpan: ReadableSpan | undefined;
    const provider = new TracerProvider({
      spanProcessors: [
        {
          onStart: () => undefined,
          onEnd: (span) => {
            readableSpan = span;
          },
          forceFlush: async () => undefined,
          shutdown: async () => undefined,
        },
      ],
    });
    const span = provider.getTracer('server-platform-test').startSpan('private request', {
      kind: SpanKind.SERVER,
      attributes: {
        'http.request.method': 'GET',
        'http.response.status_code': 500,
        'url.full': 'https://example.test/private?token=secret',
      },
    });
    span.addEvent('exception', { 'exception.message': 'private body' });
    span.setStatus({ code: SpanStatusCode.ERROR, message: 'private body' });
    span.end();

    const sanitized = sanitizeSpanForExport(readableSpan!);
    expect(sanitized.spanContext()).toEqual(readableSpan!.spanContext());
    expect(sanitized.name).toBe('HTTP server GET');
    expect(sanitized.attributes).toEqual({
      'http.request.method': 'GET',
      'http.response.status_code': 500,
    });
    expect(sanitized.events).toEqual([]);
    expect(sanitized.links).toEqual([]);
    expect(sanitized.status).toEqual({ code: SpanStatusCode.ERROR });
    await provider.shutdown();
  });

  it('keeps only standard HTTP method and status and removes URL and exception details', () => {
    const span = {
      name: 'GET https://user:password@example.test/private?token=secret',
      kind: 1,
      attributes: {
        'http.request.method': 'GET',
        'http.response.status_code': 500,
        'url.full': 'https://user:password@example.test/private?token=secret',
        'http.request.header.authorization': 'Bearer secret',
        'db.query.text': 'SELECT secret',
      },
      events: [
        {
          name: 'exception',
          attributes: { 'exception.message': 'secret body' },
        },
      ],
      links: [{ attributes: { email: 'private@example.test' } }],
      status: { code: 2, message: 'private response body' },
    } as unknown as ReadableSpan;

    const result = sanitizeSpanForExport(span);

    expect(result.name).toBe('HTTP server GET');
    expect(result.attributes).toEqual({
      'http.request.method': 'GET',
      'http.response.status_code': 500,
    });
    expect(result.events).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.status).toEqual({ code: 2 });
  });

  it('does not retain arbitrary request methods', () => {
    const span = {
      name: 'request with secret',
      kind: 2,
      attributes: { 'http.request.method': 'secret-method' },
      events: [],
      links: [],
      status: { code: 0 },
    } as unknown as ReadableSpan;

    const result = sanitizeSpanForExport(span);

    expect(result.name).toBe('HTTP client');
    expect(result.attributes).toEqual({});
  });

  it('names span kinds using the OpenTelemetry server and client values', () => {
    expect(sanitizeSpanForExport(createSpan(1)).name).toBe('HTTP server');
    expect(sanitizeSpanForExport(createSpan(2)).name).toBe('HTTP client');
  });
});

describe('server telemetry metric sanitization', () => {
  it('exports only method and status attributes for every metric', async () => {
    const exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
    const reader = new PeriodicExportingMetricReader({
      exporter,
      exportIntervalMillis: 60_000,
    });
    const provider = new MeterProvider({
      readers: [reader],
      views: serverMetricViews,
    });
    const meter = provider.getMeter('http-instrumentation-test');
    meter.createCounter('http.server.request.count').add(1, {
      'http.request.method': 'GET',
      'http.response.status_code': 200,
      'server.address': 'private.example.test',
      'server.port': 443,
      'url.full': 'https://private.example.test/private?token=secret',
    });

    await provider.forceFlush();
    const metrics = exporter.getMetrics();
    expect(metrics[0]?.scopeMetrics[0]?.metrics[0]?.dataPoints[0]?.attributes).toEqual({
      'http.request.method': 'GET',
      'http.response.status_code': 200,
    });
    await provider.shutdown();
  });
});

describe('server telemetry lifecycle', () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    const duplicate = await import(duplicateModulePath);
    await duplicate.shutdownServerTelemetry();
  });

  it('shares one SDK lifecycle across separate bundled module copies', async () => {
    vi.stubEnv('OTEL_ENABLED', 'true');
    vi.stubEnv('DT_OTLP_ENDPOINT', 'https://example.live.dynatrace.com/api/v2/otlp');
    vi.stubEnv('DT_PLATFORM_TOKEN', 'test-secret');
    initializeServerTelemetry();

    const duplicate = await import(duplicateModulePath);
    const stateKey = Symbol.for('@ksojecki/transport-heat-map-server/server-telemetry');
    const state = (globalThis as typeof globalThis & Record<symbol, { sdk?: unknown } | undefined>)[
      stateKey
    ];

    expect(state?.sdk).toBeDefined();
    const sdk = state?.sdk;
    duplicate.initializeServerTelemetry();
    expect(state?.sdk).toBe(sdk);
    await duplicate.shutdownServerTelemetry();
    expect(state?.sdk).toBeUndefined();
  });
});

describe('Dynatrace OTLP configuration', () => {
  const baseEnv = {
    OTEL_ENABLED: 'true',
    DT_OTLP_ENDPOINT: 'https://example.live.dynatrace.com/api/v2/otlp',
    DT_PLATFORM_TOKEN: 'platform-secret',
  };

  it('requires enabled export to use an HTTPS Dynatrace OTLP endpoint', () => {
    const invalidEndpoints = [
      'http://localhost:4318',
      'https://abc.example/other',
      'https://abc.example/prefix/api/v2/otlp',
      'https://abc.example/api/v2/otlp//',
      'https://abc.example/api/v2//otlp',
    ];
    for (const endpoint of invalidEndpoints) {
      expect(() => getDynatraceOtlpConfig({ ...baseEnv, DT_OTLP_ENDPOINT: endpoint })).toThrow(
        'DT_OTLP_ENDPOINT must be a valid HTTPS URL ending in /api/v2/otlp',
      );
    }
    for (const endpoint of [
      'https://user-secret:password-secret@abc.example/api/v2/otlp',
      'https://abc.example/api/v2/otlp?token=secret',
    ]) {
      expect(() => getDynatraceOtlpConfig({ ...baseEnv, DT_OTLP_ENDPOINT: endpoint })).toThrow(
        'DT_OTLP_ENDPOINT must be a valid HTTPS URL ending in /api/v2/otlp',
      );
    }
    expect(
      getDynatraceOtlpConfig({
        ...baseEnv,
        DT_OTLP_ENDPOINT: 'https://abc.example/api/v2/otlp/',
      })?.endpoint,
    ).toBe('https://abc.example/api/v2/otlp');
    expect(() => getDynatraceOtlpConfig({ ...baseEnv, DT_OTLP_ENDPOINT: undefined })).toThrow(
      'DT_OTLP_ENDPOINT is required when OTEL_ENABLED=true',
    );
  });

  it('requires exactly one authentication token without exposing its value', () => {
    expect(getDynatraceOtlpConfig(baseEnv)?.headers).toEqual({
      Authorization: 'Bearer platform-secret',
    });
    expect(
      getDynatraceOtlpConfig({
        OTEL_ENABLED: 'true',
        DT_OTLP_ENDPOINT: baseEnv.DT_OTLP_ENDPOINT,
        DT_API_TOKEN: 'api-secret',
      })?.headers,
    ).toEqual({ Authorization: 'Api-Token api-secret' });
    for (const env of [
      { ...baseEnv, DT_PLATFORM_TOKEN: undefined },
      { ...baseEnv, DT_API_TOKEN: 'api-secret' },
    ]) {
      expect(() => getDynatraceOtlpConfig(env)).toThrow(
        'Set exactly one of DT_PLATFORM_TOKEN or DT_API_TOKEN when OTEL_ENABLED=true',
      );
    }
  });

  it('uses the OTLP signal paths and delta metric temporality', () => {
    const config = getDynatraceOtlpConfig(baseEnv)!;
    const metricOptions = getDynatraceMetricExporterOptions(config);
    expect(metricOptions.url).toBe(`${baseEnv.DT_OTLP_ENDPOINT}/v1/metrics`);
    expect(metricOptions.temporalityPreference).toBe(AggregationTemporality.DELTA);
    expect(metricOptions.headers).toEqual({ Authorization: 'Bearer platform-secret' });
  });

  it('does not configure export while telemetry is disabled', () => {
    expect(getDynatraceOtlpConfig({ OTEL_ENABLED: 'false' })).toBeUndefined();
  });
});

describe('server telemetry resource', () => {
  it('names the service and reports the server package version', () => {
    const resource = serverTelemetryResource();
    expect(resource.attributes['service.name']).toBe('transport-heat-map');
    expect(resource.attributes['service.version']).toMatch(/^\d+\.\d+\.\d+/);
  });
});
