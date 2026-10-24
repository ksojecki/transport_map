import { z } from 'zod';

const isRealDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};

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
  contours: z.array(z.object({ minutes: z.number(), lines: z.array(z.array(CoordinateSchema)) })),
});

export type CoverageResponse = z.infer<typeof CoverageResponseSchema>;

export const AvailabilityResponseSchema = z.object({
  start: z.string().nullable(),
  end: z.string().nullable(),
});
export type AvailabilityResponse = z.infer<typeof AvailabilityResponseSchema>;
