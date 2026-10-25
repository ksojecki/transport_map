// oxlint-disable max-depth, max-lines, max-lines-per-function, max-statements, complexity -- Keep the behavior-sensitive routing port intact.
import type Database from 'better-sqlite3';
import { buildContours, type Point } from '@ksojecki/transport-heat-map-routing-shared';

const WALKING_SPEED = 1.2;
const TRANSFER_WALK_SECONDS = 120;
type Stop = Point & { id: string; provider: string; name: string };
type StopTime = {
  stop: Stop;
  trip: Trip;
  departure: number;
  arrival: number;
  sequence: number;
  pickup: string;
  dropOff: string;
};
type Trip = {
  key: string;
  tripId: string;
  routeId: string;
  routeName: string;
  routeType: number | null;
  provider: string;
  serviceId: string;
};
function parseRouteType(value: string | number | null) {
  if (value === null || (typeof value === 'string' && !value.trim())) {
    return null;
  }
  const type = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(type) ? type : null;
}
type Leg = { trip: Trip; board: StopTime; end: StopTime; walkFrom?: Stop };
type Journey = {
  arrival: number;
  departure: number;
  walkSeconds: number;
  transferWaitSeconds: number;
  legs: Leg[];
};
const dateCaches = new WeakMap<
  Database.Database,
  Map<
    string,
    {
      active: Set<string>;
      activeStops: Set<string>;
      rowsByStop: Map<string, StopTime[]>;
      byTrip: Map<string, StopTime[]>;
    }
  >
>();
type StopIndex = { byKey: Map<string, Stop>; buckets: Map<string, Stop[]> };
const stopIndexes = new WeakMap<Database.Database, StopIndex>();
const stopKey = (provider: string, id: string) => JSON.stringify([provider, id]);
const rad = (n: number) => (n * Math.PI) / 180;
function distance(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude),
    dLon = rad(b.longitude - a.longitude),
    x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function timeSeconds(value: string): number | null {
  const match = /^(\d+):(\d{2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}
function previousDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
const formatServiceDate = (value: string | null) =>
  value?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') ?? null;

const availabilityCache = new WeakMap<
  Database.Database,
  Map<boolean, { start: string | null; end: string | null }>
>();
const coverageBoundsCache = new WeakMap<
  Database.Database,
  Map<boolean, Array<{ provider: string; start: string | null; end: string | null }>>
>();
const nonRailRouteFilter =
  '(r.route_type IS NULL OR (CAST(r.route_type AS INTEGER) NOT IN (1,2) AND CAST(r.route_type AS INTEGER) NOT BETWEEN 100 AND 199 AND CAST(r.route_type AS INTEGER) NOT BETWEEN 400 AND 499))';
export function getTravelAvailability(db: Database.Database, includeRail = true) {
  const routeFilter = includeRail ? '1=1' : nonRailRouteFilter;
  const cached = availabilityCache.get(db)?.get(includeRail);
  if (cached) {
    return cached;
  }
  const providers = db.prepare('SELECT provider FROM feeds').all() as Array<{ provider: string }>;
  const getBounds = db.prepare(`
    WITH RECURSIVE dates(provider,service_id,date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday) AS (
      SELECT provider,service_id,date(substr(start_date,1,4)||'-'||substr(start_date,5,2)||'-'||substr(start_date,7,2)),
        date(substr(end_date,1,4)||'-'||substr(end_date,5,2)||'-'||substr(end_date,7,2)),
        monday,tuesday,wednesday,thursday,friday,saturday,sunday
      FROM calendar WHERE provider=?
      UNION ALL
      SELECT provider,service_id,date(date,'+1 day'),end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday
      FROM dates WHERE date<end_date
    ), candidates(date) AS (
      SELECT d.date FROM dates d
      WHERE CASE strftime('%w',d.date) WHEN '0' THEN sunday WHEN '1' THEN monday WHEN '2' THEN tuesday
        WHEN '3' THEN wednesday WHEN '4' THEN thursday WHEN '5' THEN friday ELSE saturday END='1'
        AND NOT EXISTS (SELECT 1 FROM calendar_dates x WHERE x.provider=d.provider AND x.service_id=d.service_id
          AND x.date=replace(d.date,'-','') AND x.exception_type='2')
        AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id
          WHERE t.provider=d.provider AND t.service_id=d.service_id
            AND ${routeFilter})
      UNION ALL
      SELECT substr(x.date,1,4)||'-'||substr(x.date,5,2)||'-'||substr(x.date,7,2) FROM calendar_dates x
      WHERE x.provider=? AND x.exception_type='1'
        AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id
          WHERE t.provider=x.provider AND t.service_id=x.service_id
            AND ${routeFilter})
    ) SELECT MIN(date) AS start, MAX(date) AS end FROM candidates
  `);
  const bounds = providers.map(
    ({ provider }) =>
      getBounds.get(provider, provider) as { start: string | null; end: string | null },
  );
  const result = {
    start:
      bounds
        .map(({ start }) => start)
        .filter((value): value is string => Boolean(value))
        .toSorted()[0] ?? null,
    end:
      bounds
        .map(({ end }) => end)
        .filter((value): value is string => Boolean(value))
        .toSorted()
        .at(-1) ?? null,
  };
  const formatted = { start: formatServiceDate(result.start), end: formatServiceDate(result.end) };
  const byRail =
    availabilityCache.get(db) ?? new Map<boolean, { start: string | null; end: string | null }>();
  byRail.set(includeRail, formatted);
  availabilityCache.set(db, byRail);
  return formatted;
}
function activeServices(db: Database.Database, provider: string, date: string): Set<string> {
  const day = date.replaceAll('-', ''),
    weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
      new Date(`${date}T00:00:00Z`).getUTCDay()
    ];
  const active = new Set(
    (
      db
        .prepare(
          `SELECT service_id FROM calendar WHERE provider=? AND start_date<=? AND end_date>=? AND "${weekday}"='1'`,
        )
        .all(provider, day, day) as Array<{ service_id: string }>
    ).map((r) => r.service_id),
  );
  for (const row of db
    .prepare('SELECT service_id, exception_type FROM calendar_dates WHERE provider=? AND date=?')
    .all(provider, day) as Array<{ service_id: string; exception_type: string }>) {
    if (row.exception_type === '1') {
      active.add(row.service_id);
    } else if (row.exception_type === '2') {
      active.delete(row.service_id);
    }
  }
  return active;
}
function timetable(
  db: Database.Database,
  date: string,
  includeRail: boolean,
  startSeconds: number,
  deadline: number,
) {
  const cacheKey = `${date}|${includeRail}|${startSeconds}|${deadline}`;
  const routeFilter = includeRail ? '1=1' : nonRailRouteFilter;
  const dateCache =
    dateCaches.get(db) ??
    new Map<
      string,
      {
        active: Set<string>;
        activeStops: Set<string>;
        rowsByStop: Map<string, StopTime[]>;
        byTrip: Map<string, StopTime[]>;
      }
    >();
  dateCaches.set(db, dateCache);
  if (dateCache.has(cacheKey)) {
    return dateCache.get(cacheKey)!;
  }
  const providers = (
    db.prepare('SELECT provider FROM feeds').all() as Array<{ provider: string }>
  ).map((row) => row.provider);
  const active = new Set<string>(),
    activeStops = new Set<string>();
  const servicesByProvider = new Map<string, Map<string, number[]>>();
  for (const provider of providers) {
    const currentServices = activeServices(db, provider, date);
    const previousServices = activeServices(db, provider, previousDate(date));
    const services = new Map<string, number[]>();
    for (const service of currentServices) {
      services.set(service, [0]);
    }
    for (const service of previousServices) {
      services.set(service, [...(services.get(service) ?? []), -86400]);
    }
    servicesByProvider.set(provider, services);
  }
  const rowsByStop = new Map<string, StopTime[]>(),
    byTrip = new Map<string, StopTime[]>(),
    stops = new Map<string, Stop>();
  for (const provider of providers) {
    const services = servicesByProvider.get(provider)!;
    if (services.size === 0) {
      continue;
    }
    const servicesList = [...services.keys()];
    const placeholders = servicesList.map(() => '?').join(',');
    const query = db.prepare(
      `SELECT s.trip_id,t.route_id,t.service_id,r.route_short_name,r.route_type,s.stop_id,s.arrival_time,s.departure_time,s.stop_sequence,s.pickup_type,s.drop_off_type,p.stop_name,p.stop_lat,p.stop_lon FROM trips t CROSS JOIN stop_times s ON s.provider=t.provider AND s.trip_id=t.trip_id JOIN stops p ON p.provider=s.provider AND p.stop_id=s.stop_id LEFT JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id WHERE t.provider=? AND t.service_id IN (${placeholders}) AND ${routeFilter} ORDER BY t.trip_id,CAST(s.stop_sequence AS INTEGER)`,
    );
    let pendingTripId: string | null = null;
    let grouped = new Map<number, StopTime[]>();
    const flushTrip = () => {
      for (const rows of grouped.values()) {
        if (
          rows.some(
            (row) =>
              row.departure >= startSeconds &&
              row.departure <= deadline &&
              !['1', '2', '3', '4'].includes(row.pickup),
          )
        ) {
          byTrip.set(rows[0].trip.key, rows);
        }
      }
      grouped = new Map<number, StopTime[]>();
    };
    for (const row of query.iterate(provider, ...servicesList) as Iterable<{
      trip_id: string;
      route_id: string;
      service_id: string;
      route_short_name: string;
      route_type: string | number | null;
      stop_id: string;
      arrival_time: string;
      departure_time: string;
      stop_sequence: string;
      pickup_type: string;
      drop_off_type: string;
      stop_name: string;
      stop_lat: string;
      stop_lon: string;
    }>) {
      if (pendingTripId !== null && row.trip_id !== pendingTripId) {
        flushTrip();
      }
      pendingTripId = row.trip_id;
      active.add(row.service_id);
      const arrival = timeSeconds(row.arrival_time),
        departure = timeSeconds(row.departure_time),
        latitude = Number(row.stop_lat),
        longitude = Number(row.stop_lon);
      if (
        arrival === null ||
        departure === null ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        continue;
      }
      activeStops.add(stopKey(provider, row.stop_id));
      const offsets = services.get(row.service_id)!;
      const stopLookupKey = stopKey(provider, row.stop_id),
        stop =
          stops.get(stopLookupKey) ??
          ({
            id: row.stop_id,
            provider,
            name: row.stop_name || row.stop_id,
            latitude,
            longitude,
          } satisfies Stop);
      stops.set(stopLookupKey, stop);
      for (const offset of offsets) {
        const key = `${provider}|${row.trip_id}|${offset}`;
        let rows = grouped.get(offset);
        if (!rows) {
          rows = [];
          grouped.set(offset, rows);
        }
        const trip = rows[0]?.trip ?? {
          key,
          tripId: row.trip_id,
          routeId: row.route_id,
          routeName: row.route_short_name || row.route_id,
          routeType: parseRouteType(row.route_type),
          provider,
          serviceId: row.service_id,
        };
        rows.push({
          stop,
          trip,
          departure: departure + offset,
          arrival: arrival + offset,
          sequence: Number(row.stop_sequence),
          pickup: row.pickup_type || '0',
          dropOff: row.drop_off_type || '0',
        });
      }
    }
    flushTrip();
  }
  for (const rows of byTrip.values()) {
    for (const row of rows) {
      const stopLookupKey = stopKey(row.stop.provider, row.stop.id),
        stopRows = rowsByStop.get(stopLookupKey) ?? [];
      stopRows.push(row);
      rowsByStop.set(stopLookupKey, stopRows);
    }
  }
  for (const rows of rowsByStop.values()) {
    rows.sort((a, b) => a.departure - b.departure);
  }
  const result = { active, activeStops, rowsByStop, byTrip };
  dateCache.set(cacheKey, result);
  while (dateCache.size > 1) {
    dateCache.delete(dateCache.keys().next().value!);
  }
  return result;
}
function routePath(legs: Leg[], byTrip: Map<string, StopTime[]>) {
  const path: Array<Record<string, unknown>> = [];
  for (const leg of legs) {
    if (leg.walkFrom) {
      path.push({
        kind: 'transfer_walk',
        fromStopId: leg.walkFrom.id,
        toStopId: leg.board.stop.id,
        from: { latitude: leg.walkFrom.latitude, longitude: leg.walkFrom.longitude },
        to: { latitude: leg.board.stop.latitude, longitude: leg.board.stop.longitude },
      });
    }
    const times = byTrip.get(leg.board.trip.key) ?? [],
      start = times.indexOf(leg.board),
      end = times.indexOf(leg.end);
    for (let i = start; i >= 0 && i < end; i++) {
      const from = times[i].stop,
        to = times[i + 1].stop;
      path.push({
        kind: 'ride',
        provider: leg.trip.provider,
        routeId: leg.trip.routeId,
        routeName: leg.trip.routeName,
        routeType: leg.trip.routeType,
        tripId: leg.trip.tripId,
        fromStopId: from.id,
        toStopId: to.id,
        from: { latitude: from.latitude, longitude: from.longitude },
        to: { latitude: to.latitude, longitude: to.longitude },
      });
    }
  }
  return path;
}

export function calculateCoverage(
  db: Database.Database,
  input: {
    latitude: number;
    longitude: number;
    date: string;
    time: string;
    journeyLimit: number;
    walkMinutes: number;
    minimumTransfer: number;
    includeTransfers: boolean;
    includeRail?: boolean;
  },
) {
  const includeRail = input.includeRail ?? true;
  let bounds = coverageBoundsCache.get(db)?.get(includeRail);
  if (!bounds) {
    const routeFilter = includeRail ? '1=1' : nonRailRouteFilter;
    const providers = (
      db.prepare('SELECT provider FROM feeds').all() as Array<{ provider: string }>
    ).map((row) => row.provider);
    bounds = providers.map((provider) => {
      const row = db
        .prepare(
          `SELECT MIN(c.start_date) AS start, MAX(c.end_date) AS end FROM calendar c WHERE provider=? AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id WHERE t.provider=c.provider AND t.service_id=c.service_id AND ${routeFilter})`,
        )
        .get(provider) as { start: string | null; end: string | null };
      const exceptions = db
        .prepare(
          `SELECT MIN(c.date) AS start, MAX(c.date) AS end FROM calendar_dates c WHERE provider=? AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id WHERE t.provider=c.provider AND t.service_id=c.service_id AND ${routeFilter})`,
        )
        .get(provider) as { start: string | null; end: string | null };
      const starts = [row.start, exceptions.start].filter((value): value is string =>
        Boolean(value),
      );
      const ends = [row.end, exceptions.end].filter((value): value is string => Boolean(value));
      const start = starts.length > 0 ? starts.toSorted()[0] : null,
        end = ends.length > 0 ? ends.toSorted().at(-1)! : null;
      return { provider, start, end };
    });
    const byRail =
      coverageBoundsCache.get(db) ??
      new Map<boolean, Array<{ provider: string; start: string | null; end: string | null }>>();
    byRail.set(includeRail, bounds);
    coverageBoundsCache.set(db, byRail);
  }
  const coverage = bounds
    .map(({ provider, start, end }) => ({
      provider,
      start: start?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') ?? null,
      end: end?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') ?? null,
      status:
        start &&
        end &&
        input.date.replaceAll('-', '') >= start &&
        input.date.replaceAll('-', '') <= end
          ? 'covered'
          : 'outside_coverage',
    }))
    .filter((item) => item.start && item.end);
  const covered = coverage.some((item) => item.status === 'covered');
  const startSeconds = Number(input.time.slice(0, 2)) * 3600 + Number(input.time.slice(3, 5)) * 60;
  const deadline = startSeconds + input.journeyLimit * 60;
  const snapshot = covered
    ? timetable(db, input.date, includeRail, startSeconds, deadline)
    : {
        active: new Set<string>(),
        activeStops: new Set<string>(),
        rowsByStop: new Map<string, StopTime[]>(),
        byTrip: new Map<string, StopTime[]>(),
      };
  const origin: Point = { latitude: input.latitude, longitude: input.longitude };
  const maxWalk = input.walkMinutes * 60;
  const bucketSize = 0.001;
  let stopIndex = stopIndexes.get(db);
  if (!stopIndex) {
    const allStops = db
      .prepare('SELECT provider,stop_id,stop_name,stop_lat,stop_lon FROM stops')
      .all() as Array<{
      provider: string;
      stop_id: string;
      stop_name: string;
      stop_lat: string;
      stop_lon: string;
    }>;
    const stops = allStops
      .map((r): Stop => ({
        id: r.stop_id,
        provider: r.provider,
        name: r.stop_name || r.stop_id,
        latitude: Number(r.stop_lat),
        longitude: Number(r.stop_lon),
      }))
      .filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude));
    const buckets = new Map<string, Stop[]>();
    const byKey = new Map<string, Stop>();
    const bucketKey = (latitude: number, longitude: number) =>
      `${Math.floor(latitude / bucketSize)}|${Math.floor(longitude / bucketSize)}`;
    for (const stop of stops) {
      byKey.set(stopKey(stop.provider, stop.id), stop);
      const key = bucketKey(stop.latitude, stop.longitude),
        bucket = buckets.get(key) ?? [];
      bucket.push(stop);
      buckets.set(key, bucket);
    }
    stopIndex = { byKey, buckets };
    stopIndexes.set(db, stopIndex);
  }
  const { byKey, buckets } = stopIndex;
  const within = (point: Point, maxDistance: number) => {
    const latRange = Math.ceil(maxDistance / 111_000 / bucketSize) + 1;
    const lonRange =
      Math.ceil(
        maxDistance / (111_000 * Math.max(0.01, Math.cos(rad(point.latitude)))) / bucketSize,
      ) + 1;
    const nearbyStops: Array<{ stop: Stop; walkSeconds: number }> = [];
    const latBucket = Math.floor(point.latitude / bucketSize),
      lonBucket = Math.floor(point.longitude / bucketSize);
    for (let lat = latBucket - latRange; lat <= latBucket + latRange; lat++) {
      for (let lon = lonBucket - lonRange; lon <= lonBucket + lonRange; lon++) {
        for (const stop of buckets.get(`${lat}|${lon}`) ?? []) {
          const walkSeconds = distance(point, stop) / WALKING_SPEED;
          if (walkSeconds <= maxDistance / WALKING_SPEED) {
            nearbyStops.push({ stop, walkSeconds });
          }
        }
      }
    }
    return nearbyStops;
  };
  const origins = within(origin, maxWalk * WALKING_SPEED).filter(
    ({ stop, walkSeconds }) =>
      walkSeconds <= input.journeyLimit * 60 &&
      snapshot.activeStops.has(stopKey(stop.provider, stop.id)),
  );
  const direct = new Map<string, Journey>(),
    transfers = new Map<string, Journey>();
  const nearby = new Map<string, Array<{ stop: Stop; walkSeconds: number }>>();
  const walkTransfer = input.minimumTransfer * 60;
  const consider = (map: Map<string, Journey>, stop: Stop, journey: Journey) => {
    const key = stopKey(stop.provider, stop.id),
      current = map.get(key);
    if (!current || journey.arrival < current.arrival) {
      map.set(key, journey);
    }
  };
  for (const { stop: originStop, walkSeconds: originWalk } of origins) {
    const departures = snapshot.rowsByStop.get(stopKey(originStop.provider, originStop.id)) ?? [];
    let low = 0,
      high = departures.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (departures[mid].departure < startSeconds + originWalk) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    for (let k = low; k < departures.length && departures[k].departure <= deadline; k++) {
      const board = departures[k];
      if (['1', '2', '3', '4'].includes(board.pickup)) {
        continue;
      }
      const times = snapshot.byTrip.get(board.trip.key) ?? [];
      const index = times.indexOf(board);
      if (index < 0) {
        continue;
      }
      const firstLeg: Leg = {
        trip: board.trip,
        board,
        end: board,
      };
      for (let i = index + 1; i < times.length; i++) {
        const end = times[i];
        if (end.arrival > deadline) {
          break;
        }
        if (['1', '2', '3', '4'].includes(end.dropOff)) {
          continue;
        }
        const journey: Journey = {
          arrival: end.arrival,
          departure: board.departure,
          walkSeconds: originWalk,
          transferWaitSeconds: 0,
          legs: [{ ...firstLeg, end }],
        };
        consider(direct, end.stop, journey);
        if (input.includeTransfers) {
          const firstLegEnd = end;
          const endKey = stopKey(firstLegEnd.stop.provider, firstLegEnd.stop.id);
          let near = nearby.get(endKey);
          if (!near) {
            near = within(firstLegEnd.stop, TRANSFER_WALK_SECONDS * WALKING_SPEED);
            nearby.set(endKey, near);
          }
          for (const candidate of near) {
            const ready = firstLegEnd.arrival + candidate.walkSeconds + walkTransfer;
            const nextDepartures =
              snapshot.rowsByStop.get(stopKey(candidate.stop.provider, candidate.stop.id)) ?? [];
            let nextLow = 0,
              nextHigh = nextDepartures.length;
            while (nextLow < nextHigh) {
              const mid = (nextLow + nextHigh) >>> 1;
              if (nextDepartures[mid].departure < ready) {
                nextLow = mid + 1;
              } else {
                nextHigh = mid;
              }
            }
            for (
              let nextIndex = nextLow;
              nextIndex < nextDepartures.length && nextDepartures[nextIndex].departure <= deadline;
              nextIndex++
            ) {
              const nextBoard = nextDepartures[nextIndex];
              if (
                (nextBoard.trip.tripId === board.trip.tripId &&
                  nextBoard.trip.provider === board.trip.provider) ||
                ['1', '2', '3', '4'].includes(nextBoard.pickup)
              ) {
                continue;
              }
              const secondTimes = snapshot.byTrip.get(nextBoard.trip.key) ?? [];
              const secondIndex = secondTimes.indexOf(nextBoard);
              if (secondIndex < 0) {
                continue;
              }
              for (let j = secondIndex + 1; j < secondTimes.length; j++) {
                const finalStop = secondTimes[j];
                if (finalStop.arrival > deadline) {
                  break;
                }
                if (['1', '2', '3', '4'].includes(finalStop.dropOff)) {
                  continue;
                }
                consider(transfers, finalStop.stop, {
                  arrival: finalStop.arrival,
                  departure: board.departure,
                  walkSeconds: originWalk + candidate.walkSeconds,
                  transferWaitSeconds: Math.max(
                    0,
                    nextBoard.departure - firstLegEnd.arrival - candidate.walkSeconds,
                  ),
                  legs: [
                    { ...firstLeg, end: firstLegEnd },
                    {
                      trip: nextBoard.trip,
                      board: nextBoard,
                      end: finalStop,
                      walkFrom:
                        candidate.stop.id === firstLegEnd.stop.id ? undefined : firstLegEnd.stop,
                    },
                  ],
                });
              }
            }
          }
        }
      }
    }
  }
  const destinations = [],
    selectedJourneys = new Map<string, Journey>();
  for (const key of new Set([
    ...direct.keys(),
    ...(input.includeTransfers ? transfers.keys() : []),
  ])) {
    const directJourney = direct.get(key),
      transferJourney = input.includeTransfers ? transfers.get(key) : undefined;
    const journey =
      !transferJourney || (directJourney && directJourney.arrival <= transferJourney.arrival)
        ? directJourney!
        : transferJourney;
    const stop = byKey.get(key)!;
    selectedJourneys.set(key, journey);
    const durationSeconds = journey.arrival - startSeconds,
      remaining = Math.max(0, input.journeyLimit * 60 - durationSeconds);
    const radiusMeters = Math.min(maxWalk, remaining * WALKING_SPEED);
    const kind = journey.legs.length > 1 ? 'transfer' : 'direct';
    destinations.push({
      stop,
      journey: {
        kind,
        departure: journey.departure,
        arrival: journey.arrival,
        durationSeconds,
        walkSeconds: journey.walkSeconds,
        waitSeconds: Math.max(0, journey.departure - startSeconds - journey.walkSeconds),
        transferWaitSeconds: journey.transferWaitSeconds,
      },
      circle: { radiusMeters },
      path: routePath(journey.legs, snapshot.byTrip),
      transferStops: journey.legs.slice(1).map((leg) => leg.walkFrom ?? leg.board.stop),
    });
  }
  const selected = destinations.toSorted((a, b) => a.journey.arrival - b.journey.arrival);
  const visible = selected.filter((destination) => {
    if (destination.journey.kind !== 'transfer') {
      return true;
    }
    const journey = selectedJourneys.get(stopKey(destination.stop.provider, destination.stop.id))!;
    const firstLeg = journey.legs[0],
      times = snapshot.byTrip.get(firstLeg.board.trip.key) ?? [],
      start = times.indexOf(firstLeg.board),
      end = times.indexOf(firstLeg.end);
    return !times.slice(start, end + 1).some((time) => {
      if (time.dropOff !== '0') {
        return false;
      }
      const walkDistance = distance(time.stop, destination.stop),
        walkSeconds = walkDistance / WALKING_SPEED;
      return walkDistance <= 50 && time.arrival + walkSeconds <= journey.arrival;
    });
  });
  const counted = {
    direct: visible.filter((item) => item.journey.kind === 'direct').length,
    transfers: visible.filter((item) => item.journey.kind === 'transfer').length,
    origins: origins.length,
  };
  const homeWalk =
    selected.length > 0
      ? [{ point: origin, minutes: 0, radiusMeters: maxWalk * WALKING_SPEED }]
      : [];
  const contourSources = selected.map((item) => ({
    point: { latitude: item.stop.latitude, longitude: item.stop.longitude },
    minutes: item.journey.durationSeconds / 60,
  }));
  const contours = buildContours(
    [
      ...homeWalk,
      ...contourSources.map((source) => ({
        ...source,
        radiusMeters: Math.min(
          maxWalk,
          Math.max(0, input.journeyLimit * 60 - source.minutes * 60) * WALKING_SPEED,
        ),
      })),
    ],
    input.journeyLimit,
  );
  const status = !covered
    ? 'outside_coverage'
    : snapshot.active.size === 0
      ? 'no_active_service'
      : origins.length === 0
        ? 'no_origin_stops'
        : 'ok';
  return {
    status,
    date: input.date,
    time: input.time,
    coverage: {
      start:
        coverage
          .map((item) => item.start)
          .filter(Boolean)
          .toSorted()[0] ?? null,
      end:
        coverage
          .map((item) => item.end)
          .filter(Boolean)
          .toSorted()
          .at(-1) ?? null,
      providers: coverage,
    },
    counts: counted,
    originWalk: { center: origin, radiusMeters: maxWalk },
    originStops: origins.map(({ stop, walkSeconds }) => ({ ...stop, walkSeconds })),
    destinations: visible,
    contourSources,
    contours,
  };
}
