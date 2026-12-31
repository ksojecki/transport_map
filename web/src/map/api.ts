import {
  AccessBenchmarkResponseSchema,
  AddressSearchResponseSchema,
  AvailabilityResponseSchema,
  CoverageResponseSchema,
  ErrorResponseSchema,
  LiveTrafficResponseSchema,
  type AccessBenchmarkQuery,
  type AccessBenchmarkResponse,
  type AddressSearchResponse,
  type CoverageRequest,
  type CoverageResponse,
} from '@ksojecki/transport-heat-map-shared';

export type AddressPoint = AddressSearchResponse['results'][number];
export type TravelAvailability = Awaited<ReturnType<typeof getAvailability>>;

/** Resolves to `null` when no precomputed benchmark exists for these settings (404). */
export async function getAccessBenchmark(
  query: AccessBenchmarkQuery,
  signal?: AbortSignal,
): Promise<AccessBenchmarkResponse | null> {
  const params = new URLSearchParams({
    journeyLimit: String(query.journeyLimit),
    walkMinutes: String(query.walkMinutes),
    includeTransfers: String(query.includeTransfers),
  });
  try {
    return await request(`/api/access-benchmarks?${params}`, AccessBenchmarkResponseSchema, {
      signal,
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function getLiveTraffic(signal?: AbortSignal) {
  return request('/api/live-traffic', LiveTrafficResponseSchema, { signal });
}

export async function getAvailability(includeRail = true, signal?: AbortSignal) {
  return request(`/api/availability?includeRail=${includeRail}`, AvailabilityResponseSchema, {
    signal,
  });
}

/** `serverMessage` is the API's own error text; without it the UI shows a localized fallback. */
export class ApiError extends Error {
  readonly status: number;
  readonly serverMessage?: string;

  constructor(status: number, serverMessage?: string) {
    super(serverMessage ?? `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

async function request<T>(
  url: string,
  schema: { parse: (value: unknown) => T },
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, init);
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    throw new ApiError(response.status, ErrorResponseSchema.safeParse(body).data?.error);
  }

  try {
    return schema.parse(body);
  } catch {
    throw new ApiError(response.status);
  }
}

function addressUrl(path: 'suggest' | 'search', query: string): string {
  return `/api/addresses/${path}?q=${encodeURIComponent(query)}`;
}

export async function suggestAddresses(query: string, signal?: AbortSignal) {
  return (await request(addressUrl('suggest', query), AddressSearchResponseSchema, { signal }))
    .results;
}

export async function searchAddresses(query: string, signal?: AbortSignal) {
  return (await request(addressUrl('search', query), AddressSearchResponseSchema, { signal }))
    .results;
}

export function calculateCoverage(
  body: CoverageRequest,
  signal?: AbortSignal,
): Promise<CoverageResponse> {
  return request('/api/coverage', CoverageResponseSchema, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}
