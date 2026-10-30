import { createReadStream } from 'node:fs';
import { createGtfsParser } from '../gtfs-csv.ts';

const gdanskCenter = { lat: 54.352, lon: 18.646 };
const polregioRadiusKm = 100;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

function distanceKm(lat: number, lon: number): number {
  const dLat = radians(lat - gdanskCenter.lat);
  const dLon = radians(lon - gdanskCenter.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(gdanskCenter.lat)) * Math.cos(radians(lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type PolregioSections = {
  localStops: Set<string>;
  /** trip id -> stop sequence -> section trip id */
  tripIds: Map<string, Map<number, string>>;
  /** trip id -> section trip ids */
  sections: Map<string, string[]>;
};

async function readLocalStops(stopsPath: string): Promise<Set<string>> {
  const localStops = new Set<string>();
  const stopParser = createReadStream(stopsPath).pipe(createGtfsParser(() => {}));
  for await (const row of stopParser as AsyncIterable<Record<string, string>>) {
    const lat = Number(row.stop_lat);
    const lon = Number(row.stop_lon);
    if (
      row.stop_id &&
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180 &&
      distanceKm(lat, lon) <= polregioRadiusKm
    ) {
      localStops.add(row.stop_id);
    }
  }
  return localStops;
}

async function readStopRowsByTrip(timesPath: string) {
  const rowsByTrip = new Map<string, Array<{ sequence: number; stopId: string }>>();
  const timesParser = createReadStream(timesPath).pipe(createGtfsParser(() => {}));
  for await (const row of timesParser as AsyncIterable<Record<string, string>>) {
    const rows = rowsByTrip.get(row.trip_id ?? '') ?? [];
    rows.push({
      sequence: Number(row.stop_sequence),
      stopId: row.stop_id ?? '',
    });
    rowsByTrip.set(row.trip_id ?? '', rows);
  }
  return rowsByTrip;
}

/** Splits each trip into sections of consecutive local stops, numbered in sequence order. */
function sectionTrip(
  tripId: string,
  rows: Array<{ sequence: number; stopId: string }>,
  localStops: Set<string>,
  result: PolregioSections,
) {
  let section = 0;
  let inSection = false;
  for (const row of rows) {
    if (localStops.has(row.stopId)) {
      if (!inSection) {
        section++;
        const id = JSON.stringify([tripId, section]);
        result.sections.set(tripId, [...(result.sections.get(tripId) ?? []), id]);
        inSection = true;
      }
      result.tripIds.set(tripId, result.tripIds.get(tripId) ?? new Map());
      result.tripIds.get(tripId)!.set(row.sequence, result.sections.get(tripId)!.at(-1)!);
    } else {
      inSection = false;
    }
  }
}

export async function polregioSections(files: Map<string, string>): Promise<PolregioSections> {
  const localStops = await readLocalStops(files.get('stops.txt')!);
  const rowsByTrip = await readStopRowsByTrip(files.get('stop_times.txt')!);
  const result: PolregioSections = { localStops, tripIds: new Map(), sections: new Map() };
  for (const [tripId, rows] of rowsByTrip) {
    rows.sort((a, b) => a.sequence - b.sequence);
    sectionTrip(tripId, rows, localStops, result);
  }
  return result;
}
