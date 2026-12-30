import { z } from 'zod';
import { buildContours } from './contours.js';

const isRealDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};

export const TimingModeSchema = z.enum(['scheduled', 'typical', 'pessimistic']);
export type TimingMode = z.infer<typeof TimingModeSchema>;

export const ProviderTimingStatusSchema = z.object({
  provider: z.string(),
  mode: z.enum(['observed', 'scheduled']),
});
export type ProviderTimingStatus = z.infer<typeof ProviderTimingStatusSchema>;

export const CoverageTimingSchema = z.object({
  mode: TimingModeSchema,
  available: z.boolean(),
  providers: z.array(ProviderTimingStatusSchema),
});
export type CoverageTiming = z.infer<typeof CoverageTimingSchema>;

export const CoverageRequestSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  date: z.string().refine(isRealDate, 'Expected a real date in YYYY-MM-DD format'),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  journeyLimit: z.number().finite().min(0).max(90),
  walkMinutes: z.number().finite().min(0).max(15),
  minimumTransfer: z.number().finite().min(0).max(5),
  includeTransfers: z.boolean(),
  includeRail: z.boolean().default(true),
  timingMode: TimingModeSchema.default('scheduled'),
});

export type CoverageRequest = z.infer<typeof CoverageRequestSchema>;

const CoordinateSchema = z.object({ latitude: z.number(), longitude: z.number() });
const StopSchema = CoordinateSchema.extend({
  id: z.string(),
  provider: z.string(),
  name: z.string(),
});
const RideSegmentSchema = z.object({
  kind: z.literal('ride'),
  provider: z.string(),
  routeId: z.string(),
  routeName: z.string(),
  routeType: z.number().int().nullable(),
  tripId: z.string(),
  fromStopId: z.string(),
  toStopId: z.string(),
  from: CoordinateSchema,
  to: CoordinateSchema,
});
const TransferWalkSegmentSchema = z.object({
  kind: z.literal('transfer_walk'),
  fromStopId: z.string(),
  toStopId: z.string(),
  from: CoordinateSchema,
  to: CoordinateSchema,
});

export const CoverageResponseSchema = z.object({
  status: z.enum(['ok', 'outside_coverage', 'no_active_service', 'no_origin_stops']),
  date: z.string(),
  time: z.string(),
  coverage: z.object({
    start: z.string().nullable(),
    end: z.string().nullable(),
    providers: z.array(
      z.object({
        provider: z.string(),
        start: z.string().nullable(),
        end: z.string().nullable(),
        status: z.enum(['covered', 'outside_coverage']),
      }),
    ),
  }),
  counts: z.object({ direct: z.number(), transfers: z.number(), origins: z.number() }),
  originWalk: z.object({ center: CoordinateSchema, radiusMeters: z.number() }),
  originStops: z.array(StopSchema.extend({ walkSeconds: z.number() })),
  destinations: z.array(
    z.object({
      stop: StopSchema,
      journey: z.object({
        kind: z.enum(['direct', 'transfer']),
        departure: z.number(),
        arrival: z.number(),
        durationSeconds: z.number(),
        walkSeconds: z.number(),
        waitSeconds: z.number(),
        transferWaitSeconds: z.number(),
      }),
      circle: z.object({ radiusMeters: z.number() }),
      path: z.array(z.discriminatedUnion('kind', [RideSegmentSchema, TransferWalkSegmentSchema])),
      transferStops: z.array(StopSchema),
    }),
  ),
  contourSources: z.array(z.object({ point: CoordinateSchema, minutes: z.number() })),
  contours: z.array(z.object({ minutes: z.number(), lines: z.array(z.array(CoordinateSchema)) })),
  timing: CoverageTimingSchema.optional(),
});

export type CoverageResponse = z.infer<typeof CoverageResponseSchema>;

export function deriveCoverageAtJourneyLimit(
  response: CoverageResponse,
  journeyLimit: number,
  walkMinutes: number,
): CoverageResponse {
  const maximumSeconds = journeyLimit * 60;
  const maxWalkSeconds = walkMinutes * 60;
  const homeRadiusMeters = Math.min(maxWalkSeconds, maximumSeconds) * 1.2;
  const destinations = response.destinations
    .filter(({ journey }) => journey.durationSeconds <= maximumSeconds)
    .map((destination) => ({
      ...destination,
      circle: {
        radiusMeters:
          Math.min(
            maxWalkSeconds,
            Math.max(0, maximumSeconds - destination.journey.durationSeconds),
          ) * 1.2,
      },
    }));
  const originStops = response.originStops.filter(
    ({ walkSeconds }) => walkSeconds <= maximumSeconds,
  );
  const contourSources = response.contourSources.filter(
    ({ minutes }) => minutes * 60 <= maximumSeconds,
  );
  const visibleDirect = destinations.filter(({ journey }) => journey.kind === 'direct').length;
  const visibleTransfers = destinations.length - visibleDirect;
  return {
    ...response,
    status:
      response.status === 'outside_coverage' || response.status === 'no_active_service'
        ? response.status
        : originStops.length === 0
          ? 'no_origin_stops'
          : 'ok',
    counts: { direct: visibleDirect, transfers: visibleTransfers, origins: originStops.length },
    originWalk: {
      ...response.originWalk,
      radiusMeters: homeRadiusMeters,
    },
    originStops,
    destinations,
    contourSources,
    contours: buildContours(
      [
        { point: response.originWalk.center, minutes: 0, radiusMeters: homeRadiusMeters },
        ...contourSources.map(({ point, minutes }) => ({
          point,
          minutes,
          radiusMeters: Math.min(maxWalkSeconds, Math.max(0, maximumSeconds - minutes * 60)) * 1.2,
        })),
      ],
      journeyLimit,
    ),
  };
}

export const AvailabilityResponseSchema = z.object({
  start: z.string().nullable(),
  end: z.string().nullable(),
  observedTimingAvailable: z.boolean().default(false),
});
export type AvailabilityResponse = z.infer<typeof AvailabilityResponseSchema>;
