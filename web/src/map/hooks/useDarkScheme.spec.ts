import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDarkScheme } from './useDarkScheme';

function mockSystemDark(matches: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => media);
  return (next: boolean) => {
    media.matches = next;
    listeners.forEach((listener) => listener());
  };
}

describe('useDarkScheme', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    vi.unstubAllGlobals();
  });

  it('follows the system preference without data-theme', () => {
    const setSystem = mockSystemDark(false);
    const { result } = renderHook(() => useDarkScheme());
    expect(result.current).toBe(false);

    act(() => setSystem(true));
    expect(result.current).toBe(true);
  });

  it('lets an explicit data-theme win and reacts to changes', async () => {
    mockSystemDark(true);
    document.documentElement.setAttribute('data-theme', 'roadsign');
    const { result } = renderHook(() => useDarkScheme());
    expect(result.current).toBe(false);

    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'roadsign-dark');
      await Promise.resolve();
    });
    expect(result.current).toBe(true);
  });
});
