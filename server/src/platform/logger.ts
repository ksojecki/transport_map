import { context, trace } from '@opentelemetry/api';
import * as pino from 'pino';
import { SERVICE_NAME, serviceVersion } from './env.ts';
import { getDynatraceOtlpConfig } from './telemetry.ts';

export const loggerRedactPaths = [
  'password',
  'token',
  'passwordHash',
  'req.headers.authorization',
  'req.headers.cookie',
];

export function resolveLoggerLevel(env: NodeJS.ProcessEnv = process.env): pino.Level {
  return env.NODE_ENV === 'production' ? 'info' : 'debug';
}

export function loggerMixin(): Record<string, unknown> {
  const span = trace.getSpan(context.active());
  if (!span) {
    return {};
  }
  const spanContext = span.spanContext();
  return {
    trace_id: spanContext.traceId,
    span_id: spanContext.spanId,
    trace_flags: spanContext.traceFlags,
  };
}

function resolveOtlpTransportTarget(
  env: NodeJS.ProcessEnv,
  projectId: string,
): pino.TransportTargetOptions | undefined {
  if (env.OTEL_ENABLED !== 'true') {
    return undefined;
  }

  try {
    const config = getDynatraceOtlpConfig(env);
    if (!config) {
      return undefined;
    }
    return {
      target: 'pino-opentelemetry-transport',
      options: {
        loggerName: projectId,
        serviceVersion: serviceVersion(),
        logRecordProcessorOptions: [
          {
            recordProcessorType: 'batch',
            exporterOptions: {
              protocol: 'http/protobuf',
              protobufExporterOptions: {
                url: `${config.endpoint}/v1/logs`,
                headers: config.headers,
              },
            },
          },
        ],
      },
    };
  } catch {
    // Logging setup must never block startup; skip the OTLP target on config errors.
    return undefined;
  }
}

export function resolveLoggerTransportTargets(
  env: NodeJS.ProcessEnv = process.env,
  projectId = SERVICE_NAME,
): pino.TransportTargetOptions[] {
  const targets: pino.TransportTargetOptions[] = [];

  if (env.NODE_ENV !== 'production') {
    targets.push({ target: 'pino-pretty' });
  }

  const otlpTarget = resolveOtlpTransportTarget(env, projectId);
  if (otlpTarget) {
    targets.push(otlpTarget);
  }

  return targets;
}

export function createRootLogger(projectId: string = SERVICE_NAME): pino.Logger {
  const level = resolveLoggerLevel();
  const redact = { paths: loggerRedactPaths };
  const mixin = loggerMixin;
  // Query strings carry address searches; log the path only.
  const serializers = {
    req: (request: { method: string; url: string; host?: string; ip?: string }) => ({
      method: request.method,
      url: request.url.split('?')[0],
      host: request.host,
      remoteAddress: request.ip,
    }),
  };

  try {
    const targets = resolveLoggerTransportTargets(process.env, projectId);
    if (targets.length === 0) {
      return pino.pino({ level, redact, mixin, serializers });
    }
    const transport = pino.transport({ targets });
    return pino.pino({ level, redact, mixin, serializers }, transport);
  } catch {
    // Fall back to a plain pino instance if transport construction fails.
    return pino.pino({ level, redact, mixin, serializers });
  }
}

export async function shutdownLogger(logger: pino.Logger): Promise<void> {
  const shutdownable = logger as unknown as {
    flush?: () => void;
    close?: () => void | Promise<void>;
  };
  try {
    shutdownable.flush?.();
  } catch {
    // ignore
  }
  try {
    await shutdownable.close?.();
  } catch {
    // ignore
  }
}
