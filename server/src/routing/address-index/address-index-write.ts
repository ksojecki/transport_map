import { mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { formatAddress, type AddressEntry } from './address-entry.ts';
import { foldAddressText } from './address-fold.ts';

/** Bump when the table layout changes; the reader rejects other versions so ensure rebuilds. */
export const ADDRESS_INDEX_VERSION = 2;

export type AddressIndexSummary = { rows: number; bytes: number };

// `search` holds the folded text; the other columns are stored only.
const SCHEMA = `
  CREATE VIRTUAL TABLE entries USING fts5(
    search,
    address UNINDEXED, kind UNINDEXED, street UNINDEXED, housenumber UNINDEXED, city UNINDEXED,
    latitude UNINDEXED, longitude UNINDEXED,
    tokenize = 'unicode61 remove_diacritics 0', prefix = '2 3'
  );
  CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

function createSchema(db: Database.Database) {
  db.pragma('journal_mode = OFF');
  db.pragma('synchronous = OFF');
  db.exec(SCHEMA);
}

function insertEntries(db: Database.Database, entries: Iterable<AddressEntry>): number {
  const insert = db.prepare(
    'INSERT INTO entries(search, address, kind, street, housenumber, city, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  let rows = 0;
  db.transaction(() => {
    for (const entry of entries) {
      const address = formatAddress(entry);
      const { kind, street, housenumber, city, latitude, longitude } = entry;
      insert.run(
        foldAddressText(address),
        address,
        kind,
        street,
        housenumber,
        city,
        latitude,
        longitude,
      );
      rows += 1;
    }
  })();
  return rows;
}

function finalize(db: Database.Database, source: string, rows: number) {
  const meta = db.prepare('INSERT INTO meta(key, value) VALUES (?, ?)');
  meta.run('source', source);
  meta.run('builtAt', new Date().toISOString());
  meta.run('rows', String(rows));
  db.exec("INSERT INTO entries(entries) VALUES('optimize')");
  db.pragma(`user_version = ${ADDRESS_INDEX_VERSION}`);
}

function writeStaged(staged: string, entries: Iterable<AddressEntry>, source: string): number {
  const db = new Database(staged);
  try {
    createSchema(db);
    const rows = insertEntries(db, entries);
    finalize(db, source, rows);
    return rows;
  } catch (error) {
    rmSync(staged, { force: true });
    throw error;
  } finally {
    db.close();
  }
}

/** Writes to a temp file and renames it into place, so a failed build keeps the old index. */
export function writeAddressIndex(
  path: string,
  entries: Iterable<AddressEntry>,
  source: string,
): AddressIndexSummary {
  mkdirSync(dirname(path), { recursive: true });
  const staged = `${path}.building`;
  rmSync(staged, { force: true });
  const rows = writeStaged(staged, entries, source);
  renameSync(staged, path);
  return { rows, bytes: statSync(path).size };
}
