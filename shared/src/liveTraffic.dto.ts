import { z } from 'zod';

/** `<meta>` name the server injects into `index.html` when live traffic is enabled. */
export const LIVE_TRAFFIC_META_NAME = 'live-traffic';

export const LiveTrafficResponseSchema = z.object({
  generatedAt: z.iso.datetime(),
  roads: z.array(
    z.object({
      segmentId: z.string(),
      /** GeoJSON order: [longitude, latitude]. */
      coordinates: z.array(z.tuple([z.number(), z.number()])),
      intensity: z.number(),
      usualBusy: z.number().nullable(),
      measuredAt: z.iso.datetime(),
    }),
  ),
  delays: z.array(
    z.object({
      latitude: z.number(),
      longitude: z.number(),
      stopName: z.string(),
      medianDelaySec: z.number(),
      tripCount: z.number().int(),
    }),
  ),
});

export type LiveTrafficResponse = z.infer<typeof LiveTrafficResponseSchema>;
