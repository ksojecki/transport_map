import type Database from 'better-sqlite3';

export const columns = {
  stops: [
    'stop_id',
    'stop_code',
    'stop_name',
    'tts_stop_name',
    'stop_desc',
    'stop_lat',
    'stop_lon',
    'zone_id',
    'stop_url',
    'location_type',
    'parent_station',
    'stop_timezone',
    'wheelchair_boarding',
    'level_id',
    'platform_code',
  ],
  routes: [
    'route_id',
    'agency_id',
    'route_short_name',
    'route_long_name',
    'route_desc',
    'route_type',
    'route_url',
    'route_color',
    'route_text_color',
    'route_sort_order',
    'continuous_pickup',
    'continuous_drop_off',
  ],
  trips: [
    'route_id',
    'service_id',
    'trip_id',
    'trip_headsign',
    'trip_short_name',
    'direction_id',
    'block_id',
    'shape_id',
    'wheelchair_accessible',
    'bikes_allowed',
  ],
  stop_times: [
    'trip_id',
    'arrival_time',
    'departure_time',
    'stop_id',
    'stop_sequence',
    'stop_headsign',
    'pickup_type',
    'drop_off_type',
    'continuous_pickup',
    'continuous_drop_off',
    'shape_dist_traveled',
    'timepoint',
  ],
  calendar: [
    'service_id',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'start_date',
    'end_date',
  ],
  calendar_dates: ['service_id', 'date', 'exception_type'],
  feed_info: [
    'feed_publisher_name',
    'feed_publisher_url',
    'feed_lang',
    'default_lang',
    'feed_start_date',
    'feed_end_date',
    'feed_version',
    'feed_contact_email',
    'feed_contact_url',
  ],
} as const;

export type TableName = keyof typeof columns;

export const requiredColumns: Partial<Record<TableName, string[]>> = {
  stops: ['stop_id'],
  routes: ['route_id', 'route_type'],
  trips: ['route_id', 'service_id', 'trip_id'],
  stop_times: ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
  calendar: [
    'service_id',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'start_date',
    'end_date',
  ],
  calendar_dates: ['service_id', 'date', 'exception_type'],
};

export const required = ['stops', 'routes', 'trips', 'stop_times'] as const;

export function quote(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

const primaryKeys: Partial<Record<TableName, string>> = {
  stops: 'stop_id',
  routes: 'route_id',
  trips: 'trip_id',
  calendar: 'service_id',
  calendar_dates: 'service_id, date',
  stop_times: 'trip_id, stop_sequence',
};

export function createSchema(db: Database.Database) {
  db.pragma('journal_mode = DELETE');
  db.exec(
    'CREATE TABLE feeds (provider TEXT PRIMARY KEY, imported_at TEXT NOT NULL, feed_version TEXT)',
  );
  for (const table of Object.keys(columns) as TableName[]) {
    const fields = columns[table];
    const primary = primaryKeys[table];
    db.exec(
      `CREATE TABLE ${quote(table)} (provider TEXT NOT NULL, ${fields.map((field) => `${quote(field)} TEXT`).join(', ')}${primary ? `, PRIMARY KEY (provider, ${primary.split(', ').map(quote).join(', ')})` : ''})`,
    );
  }
  db.exec('CREATE INDEX stop_times_stop_idx ON stop_times(provider, stop_id)');
  db.exec('CREATE INDEX calendar_dates_date_idx ON calendar_dates(provider, date)');
  db.exec('CREATE INDEX calendar_range_idx ON calendar(provider, start_date, end_date)');
  db.exec('CREATE INDEX trips_service_idx ON trips(provider, service_id)');
  db.exec('CREATE INDEX stops_coordinates_idx ON stops(provider, stop_lat, stop_lon)');
}
