import { describe, expect, it } from 'vitest';
import { STOP_MARKER_MIN_ZOOM } from './routeColor';
import { ROUTE_LINES_MIN_ZOOM, routeLinesVisible, stopsVisible } from './routeLinesMode';

describe('routeLinesVisible', () => {
  it('follows the zoom in auto mode', () => {
    expect(routeLinesVisible('auto', ROUTE_LINES_MIN_ZOOM - 1)).toBe(false);
    expect(routeLinesVisible('auto', ROUTE_LINES_MIN_ZOOM)).toBe(true);
  });

  it('lets show and hide override the zoom', () => {
    expect(routeLinesVisible('show', 1)).toBe(true);
    expect(routeLinesVisible('hide', 15)).toBe(false);
  });

  it('applies the same mode to stops, with their own auto threshold', () => {
    expect(stopsVisible('auto', STOP_MARKER_MIN_ZOOM - 1)).toBe(false);
    expect(stopsVisible('auto', STOP_MARKER_MIN_ZOOM)).toBe(true);
    expect(stopsVisible('show', 1)).toBe(true);
    expect(stopsVisible('hide', 15)).toBe(false);
  });
});
