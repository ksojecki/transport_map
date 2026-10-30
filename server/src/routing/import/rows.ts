import { createReadStream } from 'node:fs';
import type Database from 'better-sqlite3';
import { namespaceId } from '../namespace-id.ts';
import { createGtfsParser } from '../gtfs-csv.ts';
import { feeds, type SourceFiles } from './feeds.ts';
import { columns, quote, required, requiredColumns, type TableName } from './schema.ts';
import type { PolregioSections } from './polregio.ts';
import { eachInOrder } from './sequence.ts';

type Feed = (typeof feeds)[number];
type Row = Record<string, string>;

export type ImportContext = {
  db: Database.Database;
  sources: SourceFiles;
  polregio: PolregioSections;
  importedAt: string;
};

type Selectors = {
  trip: Database.Statement;
  service: Database.Statement;
  route: Database.Statement;
  stop: Database.Statement;
};

function selectorsFor(db: Database.Database): Selectors {
  return {
    trip: db.prepare('SELECT 1 FROM trips WHERE provider=? AND trip_id=?'),
    service: db.prepare('SELECT 1 FROM active_services WHERE provider=? AND service_id=?'),
    route: db.prepare('SELECT 1 FROM trips WHERE provider=? AND route_id=?'),
    stop: db.prepare('SELECT 1 FROM stop_times WHERE provider=? AND stop_id=?'),
  };
}

/** The trip id a source row refers to; polregio stop times map to their section trip. */
function sourceTripId(feed: Feed, row: Row, polregio: PolregioSections): string {
  if (feed.id === 'polregio') {
    return polregio.tripIds.get(row.trip_id ?? '')?.get(Number(row.stop_sequence)) ?? '';
  }
  return row.trip_id ?? '';
}

function stopIsUnselected(row: Row, feed: Feed, ctx: ImportContext, selectors: Selectors) {
  const stopId = row.stop_id ?? '';
  return (
    !selectors.stop.get(feed.id, namespaceId(stopId, 'stop_id', feed.id)) ||
    (feed.id === 'polregio' && !ctx.polregio.localStops.has(stopId))
  );
}

/** Rows of unselected services, trips, routes or stops, once the import is filtered. */
function isFilteredOut(
  row: Row,
  table: TableName,
  feed: Feed,
  ctx: ImportContext,
  selectors: Selectors,
): boolean {
  switch (table) {
    case 'trips':
      return !selectors.service.get(
        feed.id,
        namespaceId(row.service_id ?? '', 'service_id', feed.id),
      );
    case 'stop_times':
      return !selectors.trip.get(
        feed.id,
        namespaceId(sourceTripId(feed, row, ctx.polregio), 'trip_id', feed.id),
      );
    case 'routes':
      return !selectors.route.get(feed.id, namespaceId(row.route_id ?? '', 'route_id', feed.id));
    case 'stops':
      return stopIsUnselected(row, feed, ctx, selectors);
    default:
      return false;
  }
}

/** True when the row is dropped: polregio stop times outside the local area, or any row a filtered import does not select. */
function isSkipped(
  row: Row,
  table: TableName,
  feed: Feed,
  ctx: ImportContext,
  selectors: Selectors,
  filtered: boolean,
): boolean {
  if (
    feed.id === 'polregio' &&
    table === 'stop_times' &&
    !ctx.polregio.localStops.has(row.stop_id ?? '')
  ) {
    return true;
  }
  return filtered && isFilteredOut(row, table, feed, ctx, selectors);
}

function insertRow(
  insert: Database.Statement,
  feed: Feed,
  table: TableName,
  row: Row,
  polregio: PolregioSections,
) {
  if (feed.id === 'polregio' && table === 'trips') {
    for (const tripId of polregio.sections.get(row.trip_id ?? '') ?? []) {
      insert.run(
        feed.id,
        ...columns[table].map((field) =>
          field === 'trip_id'
            ? namespaceId(tripId, field, feed.id)
            : namespaceId(row[field] ?? '', field, feed.id) || null,
        ),
      );
    }
    return;
  }
  insert.run(
    feed.id,
    ...columns[table].map((field) => {
      if (feed.id === 'polregio' && table === 'stop_times' && field === 'trip_id') {
        return namespaceId(sourceTripId(feed, row, polregio), field, feed.id);
      }
      return namespaceId(row[field] ?? '', field, feed.id) || null;
    }),
  );
}

function noteFeedVersion(table: TableName, row: Row, state: { feedVersion: string | null }) {
  if (table === 'feed_info' && row.feed_version) {
    state.feedVersion = row.feed_version;
  }
}

/** Parses one source file into the staging table; returns its header and row count. */
async function readTable(
  ctx: ImportContext,
  feed: Feed,
  table: TableName,
  entry: string,
  selectors: Selectors,
  filtered: boolean,
  state: { feedVersion: string | null },
) {
  let headers: string[] = [];
  const parser = createReadStream(entry).pipe(createGtfsParser((header) => (headers = header)));
  const insert = ctx.db.prepare(
    `INSERT INTO ${quote(table)} (provider, ${columns[table].map(quote).join(', ')}) VALUES (${['?', ...columns[table].map(() => '?')].join(', ')})`,
  );
  let count = 0;
  try {
    for await (const row of parser as AsyncIterable<Row>) {
      if (!isSkipped(row, table, feed, ctx, selectors, filtered)) {
        insertRow(insert, feed, table, row, ctx.polregio);
        noteFeedVersion(table, row, state);
      }
      count++;
    }
  } catch (error) {
    throw new Error(`${feed.id}/${table}.txt: ${error instanceof Error ? error.message : error}`, {
      cause: error,
    });
  }
  return { headers, count };
}

function checkTable(feed: Feed, table: TableName, headers: string[], count: number) {
  const missing = (requiredColumns[table] ?? []).filter((field) => !headers.includes(field));
  if (missing.length > 0) {
    throw new Error(`${feed.id} ${table}.txt is missing columns: ${missing.join(', ')}`);
  }
  if (count === 0 && (required as readonly string[]).includes(table)) {
    throw new Error(`${feed.id} has empty ${table}.txt`);
  }
}

async function importTable(
  ctx: ImportContext,
  feed: Feed,
  table: TableName,
  selectors: Selectors,
  filtered: boolean,
  state: { feedVersion: string | null },
) {
  const entry = ctx.sources.get(feed.id)!.get(`${table}.txt`);
  if (!entry) {
    return;
  }
  const { headers, count } = await readTable(ctx, feed, table, entry, selectors, filtered, state);
  checkTable(feed, table, headers, count);
}

/**
 * Copies the given tables of every feed into the staging database. Filtered imports keep only
 * the rows of active services; unfiltered ones also record each feed's version.
 */
export async function importTables(ctx: ImportContext, tables: TableName[], filtered: boolean) {
  await eachInOrder(feeds, async (feed) => {
    const state = { feedVersion: null as string | null };
    const selectors = selectorsFor(ctx.db);
    await eachInOrder(tables, (table) => importTable(ctx, feed, table, selectors, filtered, state));
    if (!filtered) {
      ctx.db
        .prepare('INSERT INTO feeds (provider, imported_at, feed_version) VALUES (?, ?, ?)')
        .run(feed.id, ctx.importedAt, state.feedVersion);
    }
  });
}
