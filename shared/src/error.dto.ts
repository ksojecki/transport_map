import { z } from 'zod';

export const ErrorResponseSchema = z.object({
  error: z.string(),
  /** Machine-readable reason; `rate_limited` accompanies HTTP 429 from the address endpoints. */
  code: z.enum(['rate_limited']).optional(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
