import { closeSync, openSync, readSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import { PMTiles, type Header, type RangeResponse, type Source } from 'pmtiles';
import { forEachSequential } from '../platform/sequential.ts';
import { BASEMAP_MIN_DATA_ZOOM, MAP_BOUNDS } from '@ksojecki/transport-heat-map-shared';
import { slimTile } from './mvt-slim.ts';
import { createStopReach, tilePointToLatLon, type StopPoint } from './stop-reach.ts';

function fileSource(descriptor: number, path: string): Source {
  return {
    getKey: () => path,
    getBytes: async (offset, length): Promise<RangeResponse> => {
      const buffer = Buffer.alloc(length);
      readSync(descriptor, buffer, 0, length, offset);
      return { data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + length) };
    },
  };
}

function tileRange(zoom: number) {
  const { west, south, east, north } = MAP_BOUNDS;
  const count = 2 ** zoom;
  const x = (lon: number) => Math.floor(((lon + 180) / 360) * count);
  const y = (lat: number) => {
    const radians = (lat * Math.PI) / 180;
    return Math.floor(
      ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * count,
    );
  };
  return { minX: x(west), maxX: x(east), minY: y(north), maxY: y(south) };
}

function coordinates(maxZoom: number): Array<[number, number, number]> {
  const all: Array<[number, number, number]> = [];
  for (let zoom = BASEMAP_MIN_DATA_ZOOM; zoom <= maxZoom; zoom += 1) {
    const { minX, maxX, minY, maxY } = tileRange(zoom);
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        all.push([zoom, x, y]);
      }
    }
  }
  return all;
}

const latLon = (zoom: number, x: number, y: number, px: number, py: number): [number, number] => {
  const { lat, lon } = tilePointToLatLon(zoom, x, y, px, py);
  return [lat, lon];
};

function createMbtiles(path: string, header: Header, metadata: Record<string, unknown>) {
  const db = new Database(path);
  db.exec(`
    CREATE TABLE metadata (name TEXT, value TEXT);
    CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB);
    CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row);
  `);
  const entries: Array<[string, string]> = [
    ['format', 'pbf'],
    ['minzoom', String(BASEMAP_MIN_DATA_ZOOM)],
    ['maxzoom', String(header.maxZoom)],
    ['bounds', [header.minLon, header.minLat, header.maxLon, header.maxLat].join(',')],
    [
      'center',
      [header.centerLon, header.centerLat, Math.max(header.centerZoom, BASEMAP_MIN_DATA_ZOOM)].join(
        ',',
      ),
    ],
    ...Object.entries(metadata).map(([name, value]): [string, string] => [
      name,
      typeof value === 'string' ? value : JSON.stringify(value),
    ]),
  ];
  const add = db.prepare('INSERT INTO metadata VALUES (?, ?)');
  db.transaction(() => entries.forEach(([name, value]) => add.run(name, value)))();
  return db;
}

async function copySlimTiles(
  archive: PMTiles,
  header: Header,
  db: Database.Database,
  stops: readonly StopPoint[] | undefined,
) {
  const reach = stops && createStopReach(stops);
  const addTile = db.prepare('INSERT INTO tiles VALUES (?, ?, ?, ?)');
  const insert = db.transaction((rows: Array<[number, number, number, Buffer]>) => {
    rows.forEach((row) => addTile.run(...row));
  });
  const batch: Array<[number, number, number, Buffer]> = [];
  let written = 0;
  await forEachSequential(coordinates(header.maxZoom), async ([zoom, x, y]) => {
    const tile = await archive.getZxy(zoom, x, y);
    if (!tile) {
      return;
    }
    // MBTiles rows are TMS: y is flipped.
    batch.push([
      zoom,
      x,
      2 ** zoom - 1 - y,
      gzipSync(
        slimTile(Buffer.from(tile.data), {
          zoom,
          isReachable: reach && ((px: number, py: number) => reach(...latLon(zoom, x, y, px, py))),
        }),
        { level: 9 },
      ),
    ]);
    written += 1;
    if (batch.length >= 500) {
      insert(batch.splice(0));
    }
  });
  insert(batch);
  return written;
}

/**
 * Copies every tile of `source` into an MBTiles file with its landuse layer slimmed. Run
 * `pmtiles convert` on the result to get a PMTiles archive again. With `stops`, settlement labels
 * far from every stop are dropped.
 */
export async function slimToMbtiles(
  source: string,
  mbtilesPath: string,
  stops?: readonly StopPoint[],
): Promise<number> {
  const descriptor = openSync(source, 'r');
  const archive = new PMTiles(fileSource(descriptor, source));
  const db = createMbtiles(
    mbtilesPath,
    await archive.getHeader(),
    (await archive.getMetadata()) as Record<string, unknown>,
  );
  try {
    return await copySlimTiles(archive, await archive.getHeader(), db, stops);
  } finally {
    db.close();
    closeSync(descriptor);
  }
}
