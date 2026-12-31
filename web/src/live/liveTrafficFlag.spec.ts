import { describe, expect, it } from 'vitest';
import { isLiveTrafficEnabled } from './liveTrafficFlag';

function documentWithMeta(content: string | null): Document {
  const doc = document.implementation.createHTMLDocument('');
  if (content !== null) {
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'live-traffic');
    meta.setAttribute('content', content);
    doc.head.append(meta);
  }
  return doc;
}

describe('live traffic flag', () => {
  it('is on only when the server injected the true meta tag', () => {
    expect(isLiveTrafficEnabled(documentWithMeta('true'))).toBe(true);
    expect(isLiveTrafficEnabled(documentWithMeta(' true '))).toBe(true);
    expect(isLiveTrafficEnabled(documentWithMeta('false'))).toBe(false);
    expect(isLiveTrafficEnabled(documentWithMeta(''))).toBe(false);
    expect(isLiveTrafficEnabled(documentWithMeta(null))).toBe(false);
    expect(isLiveTrafficEnabled(undefined)).toBe(false);
  });
});
