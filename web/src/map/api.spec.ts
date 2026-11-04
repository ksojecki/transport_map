import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, getAccessBenchmark } from './api';

const query = { journeyLimit: 60, walkMinutes: 10, includeTransfers: false };

describe('getAccessBenchmark', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the settings as query parameters', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ error: 'x' }, { status: 404 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await getAccessBenchmark(query);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/access-benchmarks?journeyLimit=60&walkMinutes=10&includeTransfers=false',
      expect.objectContaining({ signal: undefined }),
    );
  });

  it('resolves to null for a 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => Response.json({ error: 'missing' }, { status: 404 })),
    );
    await expect(getAccessBenchmark(query)).resolves.toBeNull();
  });

  it('throws ApiError for other failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => Response.json({ error: 'bad' }, { status: 400 })),
    );
    await expect(getAccessBenchmark(query)).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      serverMessage: 'bad',
    });
    await expect(getAccessBenchmark(query)).rejects.toBeInstanceOf(ApiError);
  });

  it('throws ApiError when the body does not match the schema', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => Response.json({ unexpected: true })),
    );
    await expect(getAccessBenchmark(query)).rejects.toBeInstanceOf(ApiError);
  });
});
