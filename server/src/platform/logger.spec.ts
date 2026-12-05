import { trace } from '@opentelemetry/api';
import type { Span } from '@opentelemetry/api';
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRootLogger,
  loggerMixin,
  loggerRedactPaths,
  resolveLoggerLevel,
  resolveLoggerTransportTargets,
  shutdownLogger,
} from './logger.ts';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('logger level selection', () => {
  it('uses info in production', () => {
    expect(resolveLoggerLevel({ NODE_ENV: 'production' })).toBe('info');
  });

  it('uses debug outside production', () => {
    expect(resolveLoggerLevel({ NODE_ENV: 'development' })).toBe('debug');
    expect(resolveLoggerLevel({})).toBe('debug');
  });
});

describe('logger transport target selection', () => {
  it('returns no targets in production without OTEL', () => {
    expect(resolveLoggerTransportTargets({ NODE_ENV: 'production' }, 'test')).toEqual([]);
  });

  it('uses pino-pretty outside production without OTEL', () => {
    expect(resolveLoggerTransportTargets({ NODE_ENV: 'development' }, 'test')).toEqual([
      { target: 'pino-pretty' },
    ]);
  });

  it('adds the OTEL target in production when OTEL is enabled', () => {
    const targets = resolveLoggerTransportTargets(
      {
        NODE_ENV: 'production',
        OTEL_ENABLED: 'true',
        DT_OTLP_ENDPOINT: 'https://example.live.dynatrace.com/api/v2/otlp',
        DT_PLATFORM_TOKEN: 'test-token',
      },
      'test-project',
    );

    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({
      target: 'pino-opentelemetry-transport',
      options: {
        loggerName: 'test-project',
        serviceVersion: expect.stringMatching(/^\d+\.\d+\.\d+/),
        logRecordProcessorOptions: [
          {
            recordProcessorType: 'batch',
            exporterOptions: {
              protocol: 'http/protobuf',
              protobufExporterOptions: {
                url: 'https://example.live.dynatrace.com/api/v2/otlp/v1/logs',
                headers: { Authorization: 'Bearer test-token' },
              },
            },
          },
        ],
      },
    });
  });

  it('adds both targets outside production when OTEL is enabled', () => {
    const targets = resolveLoggerTransportTargets(
      {
        NODE_ENV: 'development',
        OTEL_ENABLED: 'true',
        DT_OTLP_ENDPOINT: 'https://example.live.dynatrace.com/api/v2/otlp',
        DT_PLATFORM_TOKEN: 'test-token',
      },
      'test-project',
    );

    expect(targets).toHaveLength(2);
    expect(targets[0]).toEqual({ target: 'pino-pretty' });
    expect(targets[1]).toMatchObject({ target: 'pino-opentelemetry-transport' });
  });

  it('skips the OTEL target in production when configuration throws', () => {
    expect(
      resolveLoggerTransportTargets(
        {
          NODE_ENV: 'production',
          OTEL_ENABLED: 'true',
        },
        'test-project',
      ),
    ).toEqual([]);
  });

  it('keeps pino-pretty outside production when OTEL configuration throws', () => {
    expect(
      resolveLoggerTransportTargets(
        {
          NODE_ENV: 'development',
          OTEL_ENABLED: 'true',
        },
        'test-project',
      ),
    ).toEqual([{ target: 'pino-pretty' }]);
  });
});

describe('logger redact paths', () => {
  it('contains the expected redact paths', () => {
    expect(loggerRedactPaths).toEqual([
      'password',
      'token',
      'passwordHash',
      'req.headers.authorization',
      'req.headers.cookie',
    ]);
  });
});

describe('logger mixin', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns no trace fields when no span is active', () => {
    vi.spyOn(trace, 'getSpan').mockReturnValue(undefined);
    expect(loggerMixin()).toEqual({});
  });

  it('adds trace fields when a span is active', () => {
    const spanContext = {
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: 1,
    };
    const span = { spanContext: () => spanContext } as unknown as Span;
    vi.spyOn(trace, 'getSpan').mockReturnValue(span);

    expect(loggerMixin()).toEqual({
      trace_id: spanContext.traceId,
      span_id: spanContext.spanId,
      trace_flags: spanContext.traceFlags,
    });
  });
});

describe('createRootLogger', () => {
  it('creates a production logger without transports', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('OTEL_ENABLED', 'false');

    const logger = createRootLogger('test-project');
    expect(logger.level).toBe('info');

    await shutdownLogger(logger);
  });

  it('is accepted by Fastify as a loggerInstance', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('OTEL_ENABLED', 'false');

    const app = Fastify({ loggerInstance: createRootLogger('test-project') });
    await app.ready();
    expect(typeof app.log.info).toBe('function');
    await app.close();
    await shutdownLogger(app.log as Parameters<typeof shutdownLogger>[0]);
  });
});

describe('shutdownLogger', () => {
  it('calls flush and close when available', async () => {
    const flush = vi.fn<() => void>();
    const close = vi.fn<() => Promise<void>>();
    await shutdownLogger({ flush, close } as unknown as Parameters<typeof shutdownLogger>[0]);
    expect(flush).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });

  it('tolerates a logger without flush or close', async () => {
    await expect(
      shutdownLogger({} as unknown as Parameters<typeof shutdownLogger>[0]),
    ).resolves.toBeUndefined();
  });

  it('swallows errors from flush and close', async () => {
    const flush = vi.fn<() => void>(() => {
      throw new Error('flush error');
    });
    const close = vi.fn<() => Promise<void>>(() => Promise.reject(new Error('close error')));
    await expect(
      shutdownLogger({ flush, close } as unknown as Parameters<typeof shutdownLogger>[0]),
    ).resolves.toBeUndefined();
  });
});
