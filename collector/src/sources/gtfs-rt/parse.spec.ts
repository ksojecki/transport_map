import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { describe, expect, it } from 'vitest';
import { parseTripUpdatesFeed } from './parse.ts';

const { transit_realtime: transitRealtime } = GtfsRealtimeBindings;

function encodeSingleTripFeed(
  trip: GtfsRealtimeBindings.transit_realtime.ITripDescriptor,
): Uint8Array {
  return transitRealtime.FeedMessage.encode({
    header: { gtfsRealtimeVersion: '2.0' },
    entity: [
      {
        id: 'e1',
        tripUpdate: { trip, stopTimeUpdate: [{ stopId: 'S1', stopSequence: 1 }] },
      },
    ],
  }).finish();
}

describe('GTFS-RT trip id parsing', () => {
  it('takes route and Gdańsk service date from the trip id when the feed omits them', () => {
    const bytes = encodeSingleTripFeed({ tripId: '401202612300005_151_401-03' });

    const beforeMidnight = parseTripUpdatesFeed('gdansk', bytes, new Date('2026-12-30T23:59:00Z'));
    const afterMidnight = parseTripUpdatesFeed('gdansk', bytes, new Date('2026-12-31T00:01:00Z'));
    expect(beforeMidnight.observations[0]).toMatchObject({
      serviceDate: '2026-12-30',
      routeId: '401',
    });
    expect(afterMidnight.observations[0]).toMatchObject({
      serviceDate: '2026-12-30',
      routeId: '401',
    });
  });

  it('takes the Gdynia route from the trip id and keeps the feed startDate', () => {
    const bytes = encodeSingleTripFeed({ tripId: '10190_341_0850_3ade36', startDate: '20261229' });

    const parsed = parseTripUpdatesFeed('gdynia', bytes, new Date('2026-12-30T10:00:00Z'));
    expect(parsed.observations[0]).toMatchObject({ serviceDate: '2026-12-29', routeId: '10190' });
  });

  it('prefers explicit feed routeId and startDate over the trip id', () => {
    const bytes = encodeSingleTripFeed({
      tripId: '401202612300005_151_401-03',
      routeId: '777',
      startDate: '20261229',
    });

    const parsed = parseTripUpdatesFeed('gdansk', bytes, new Date('2026-12-30T10:00:00Z'));
    expect(parsed.observations[0]).toMatchObject({ serviceDate: '2026-12-29', routeId: '777' });
  });

  it('falls back to the Warsaw date and a null route for an unknown trip id format', () => {
    const bytes = encodeSingleTripFeed({ tripId: 'unknown-trip' });

    const parsed = parseTripUpdatesFeed('gdansk', bytes, new Date('2026-12-30T23:30:00Z'));
    expect(parsed.observations[0]).toMatchObject({ serviceDate: '2026-12-31', routeId: null });
  });
});
