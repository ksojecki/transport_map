import { z } from 'zod';

export const AddressSearchQuerySchema = z.object({
  q: z.string().trim().min(3).max(200),
});

export type AddressSearchQuery = z.infer<typeof AddressSearchQuerySchema>;

export const AddressSearchResponseSchema = z.object({
  results: z.array(
    z.object({
      address: z.string(),
      latitude: z.number(),
      longitude: z.number(),
    }),
  ),
});

export type AddressSearchResponse = z.infer<typeof AddressSearchResponseSchema>;
