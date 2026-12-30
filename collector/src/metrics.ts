import { metrics, type Counter, type Histogram } from '@opentelemetry/api';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';

export interface PollMetricEvent {
  readonly source: 'gtfs-rt' | 'tristar';
  readonly provider: string;
  readonly ok: boolean;
  readonly entityCount: number;
  readonly observationCount: number;
  readonly durationMs: number;
}

export interface CollectorMetrics {
  recordPoll(event: PollMetricEvent): void;
  shutdown(): Promise<void>;
}

function buildMetricInstruments(meterProvider: MeterProvider | null): {
  polls: Counter;
  entities: Counter;
  observations: Counter;
  durationMs: Histogram;
} {
  const meter = meterProvider
    ? meterProvider.getMeter('transport-data-collector')
    : metrics.getMeter('transport-data-collector');

  return {
    polls: meter.createCounter('collector.poll.total', {
      description: 'Total collector poll runs by source, provider, and status',
    }),
    entities: meter.createCounter('collector.poll.entities', {
      description: 'Total entities parsed from upstream feeds',
    }),
    observations: meter.createCounter('collector.poll.observations', {
      description: 'Total observations persisted to PostgreSQL',
    }),
    durationMs: meter.createHistogram('collector.poll.duration_ms', {
      description: 'End-to-end poll and storage duration in milliseconds',
      unit: 'ms',
    }),
  };
}

export function createCollectorMetrics(
  otelEndpoint: string | null,
  serviceName: string,
): CollectorMetrics {
  let meterProvider: MeterProvider | null = null;
  if (otelEndpoint) {
    const normalized = otelEndpoint.replace(/\/+$/, '');
    const exporter = new OTLPMetricExporter({ url: `${normalized}/v1/metrics` });
    meterProvider = new MeterProvider({
      resource: resourceFromAttributes({ 'service.name': serviceName }),
      readers: [new PeriodicExportingMetricReader({ exporter, exportIntervalMillis: 60_000 })],
    });
  }

  const instruments = buildMetricInstruments(meterProvider);

  return {
    recordPoll(event: PollMetricEvent): void {
      const attrs = {
        source: event.source,
        provider: event.provider,
        status: event.ok ? 'ok' : 'error',
      };
      instruments.polls.add(1, attrs);
      instruments.entities.add(event.entityCount, attrs);
      instruments.observations.add(event.observationCount, attrs);
      instruments.durationMs.record(event.durationMs, attrs);
    },
    async shutdown(): Promise<void> {
      if (meterProvider) {
        await meterProvider.shutdown();
      }
    },
  };
}
