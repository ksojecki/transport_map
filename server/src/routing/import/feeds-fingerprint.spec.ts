import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { feeds } from './feeds.ts';
import { feedsFingerprint } from './feeds-fingerprint.ts';

/** Serves every feed's id as its bytes, except the failing one. */
function stubFeeds(failing?: string) {
  vi.stubGlobal('fetch', async (url: string) => {
    const { id } = feeds.find((feed) => feed.url === url)!;
    return new Response(id, { status: id === failing ? 503 : 200 });
  });
}

function sha(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

describe('feeds fingerprint', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('marks a failing optional feed as unavailable', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    stubFeeds();
    const complete = await feedsFingerprint();
    stubFeeds('tczew');
    const partial = await feedsFingerprint();
    const lines = feeds.map(({ id }) => `${id}:${id === 'tczew' ? 'unavailable' : sha(id)}`);
    expect(partial).toBe(sha(lines.join('\n')));
    expect(partial).not.toBe(complete);
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining('tczew'));
  });

  it('fails when a required feed fails', async () => {
    stubFeeds('skm');
    await expect(feedsFingerprint()).rejects.toThrow('Download failed (503)');
  });
});
