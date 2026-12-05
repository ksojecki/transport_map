import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useConsent } from './useConsent';

const KEY = 'test-consent-hook';

const agent = { enable: vi.fn<() => void>(), disable: vi.fn<() => void>() };

beforeEach(() => {
  window.dtrum = agent;
});

afterEach(() => {
  localStorage.clear();
  delete window.dtrum;
  vi.restoreAllMocks();
  agent.enable.mockReset();
  agent.disable.mockReset();
});

describe('useConsent', () => {
  it('starts undecided when nothing is stored', () => {
    const { result } = renderHook(() => useConsent(KEY));
    expect(result.current.choice).toBe('undecided');
    expect(agent.enable).not.toHaveBeenCalled();
  });

  it('accept enables the agent and persists rum true', () => {
    const { result } = renderHook(() => useConsent(KEY));
    act(() => {
      result.current.accept();
    });
    expect(result.current.choice).toBe('accepted');
    expect(agent.enable).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toMatchObject({ v: 1, rum: true });
  });

  it('reject persists rum false without enabling the agent', () => {
    const { result } = renderHook(() => useConsent(KEY));
    act(() => {
      result.current.reject();
    });
    expect(result.current.choice).toBe('rejected');
    expect(agent.enable).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toMatchObject({ v: 1, rum: false });
  });

  it('withdraw persists rum false and disables the agent', () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, rum: true, at: '2026-01-01T00:00:00.000Z' }));
    const { result } = renderHook(() => useConsent(KEY));
    act(() => {
      result.current.withdraw();
    });
    expect(result.current.choice).toBe('rejected');
    expect(agent.disable).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toMatchObject({ v: 1, rum: false });
  });

  it('enables the agent on mount when consent was accepted earlier', () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, rum: true, at: '2026-01-01T00:00:00.000Z' }));
    const { result } = renderHook(() => useConsent(KEY));
    expect(result.current.choice).toBe('accepted');
    expect(agent.enable).toHaveBeenCalledTimes(1);
  });

  it('retries enable on window load when the agent script has not loaded yet', () => {
    delete window.dtrum;
    localStorage.setItem(KEY, JSON.stringify({ v: 1, rum: true, at: '2026-01-01T00:00:00.000Z' }));
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    renderHook(() => useConsent(KEY));
    expect(agent.enable).not.toHaveBeenCalled();

    window.dtrum = agent;
    act(() => {
      window.dispatchEvent(new Event('load'));
    });
    expect(agent.enable).toHaveBeenCalledTimes(1);
  });

  it('still updates the choice when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useConsent(KEY));
    expect(result.current.choice).toBe('undecided');
    act(() => {
      result.current.accept();
    });
    expect(result.current.choice).toBe('accepted');
    expect(agent.enable).toHaveBeenCalledTimes(1);
  });
});
