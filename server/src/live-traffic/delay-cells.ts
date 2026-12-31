export type DelayObservation = {
  provider: string;
  stopId: string;
  delaySec: number;
};

export type StopLocation = { name: string; latitude: number; longitude: number };

export type StopResolver = (provider: string, stopId: string) => StopLocation | undefined;

export type DelayCell = {
  latitude: number;
  longitude: number;
  stopName: string;
  medianDelaySec: number;
  tripCount: number;
};

// About 500 m in each direction at the latitude of the Tricity.
const CELL_LATITUDE_DEGREES = 0.0045;
const CELL_LONGITUDE_DEGREES = 0.0078;

function median(values: number[]): number {
  const sorted = values.toSorted((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

type CellAccumulator = {
  latitude: number;
  longitude: number;
  delays: number[];
  stopTrips: Map<string, { name: string; trips: number }>;
};

function addObservation(
  cells: Map<string, CellAccumulator>,
  observation: DelayObservation,
  stop: StopLocation,
): void {
  const row = Math.floor(stop.latitude / CELL_LATITUDE_DEGREES);
  const column = Math.floor(stop.longitude / CELL_LONGITUDE_DEGREES);
  const key = `${row}:${column}`;
  const cell: CellAccumulator = cells.get(key) ?? {
    latitude: (row + 0.5) * CELL_LATITUDE_DEGREES,
    longitude: (column + 0.5) * CELL_LONGITUDE_DEGREES,
    delays: [],
    stopTrips: new Map<string, { name: string; trips: number }>(),
  };
  cells.set(key, cell);
  cell.delays.push(observation.delaySec);

  const stopKey = `${observation.provider}:${observation.stopId}`;
  const stopTrips = cell.stopTrips.get(stopKey) ?? { name: stop.name, trips: 0 };
  stopTrips.trips += 1;
  cell.stopTrips.set(stopKey, stopTrips);
}

/** Groups current trip delays into map cells. Observations whose stop is not in the store are skipped. */
export function groupDelaysIntoCells(
  observations: DelayObservation[],
  resolveStop: StopResolver,
): DelayCell[] {
  const cells = new Map<string, CellAccumulator>();

  for (const observation of observations) {
    const stop = resolveStop(observation.provider, observation.stopId);
    if (stop) {
      addObservation(cells, observation, stop);
    }
  }

  return [...cells.values()].map((cell) => {
    const busiest = [...cell.stopTrips.values()].reduce((best, stop) =>
      stop.trips > best.trips ? stop : best,
    );
    return {
      latitude: cell.latitude,
      longitude: cell.longitude,
      stopName: busiest.name,
      medianDelaySec: median(cell.delays),
      tripCount: cell.delays.length,
    };
  });
}
