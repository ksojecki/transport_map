import Database, { type Statement } from 'better-sqlite3';
import { rankExplicitLocality } from '../api/geocoding.ts';
import { foldAddressText, foldedTokens } from './address-fold.ts';
import { ADDRESS_INDEX_VERSION } from './address-index-write.ts';

export type AddressMatch = { address: string; latitude: number; longitude: number };

type Row = {
  address: string;
  kind: 'address' | 'street' | 'place';
  housenumber: string;
  city: string;
  latitude: number;
  longitude: number;
};

export type AddressIndex = {
  search(query: string, limit?: number): AddressMatch[];
  close(): void;
};

const CANDIDATES = 40;
const KIND_ORDER = { address: 0, street: 1, place: 2 } as const;

/** Every token must match; the last one may still be half typed, so it matches as a prefix. */
function matchExpression(tokens: string[]): string {
  return tokens
    .map((token, i) => (i === tokens.length - 1 ? `"${token}"*` : `"${token}"`))
    .join(' ');
}

/**
 * Exact street + house number hits first, then explicit-locality hits (the query names the city)
 * within each group, then addresses before streets before places. SQL order (bm25) breaks ties.
 */
function rankRows(query: string, tokens: string[], rows: Row[]): Row[] {
  const numbered = (row: Row) =>
    row.housenumber !== '' && tokens.includes(foldAddressText(row.housenumber));
  const byKind = rows.toSorted((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  const exact = byKind.filter(numbered);
  const rest = byKind.filter((row) => !numbered(row));
  const withLocality = (group: Row[]) =>
    rankExplicitLocality(
      query,
      group.map((row) => ({ row, locality: row.city ? { city: row.city } : {} })),
    ).map(({ row }) => row);
  return [...withLocality(exact), ...withLocality(rest)];
}

type Select = Statement<[string, number], Row>;

/** OSM often lacks a house number, and then the street is the best answer. */
function candidatesFor(tokens: string[], select: Select, selectStreets: Select): Row[] {
  const rows = select.all(matchExpression(tokens), CANDIDATES);
  const words = tokens.filter((token) => !/^\d+\p{L}?$/u.test(token));
  return rows.length > 0 || words.length === 0 || words.length === tokens.length
    ? rows
    : selectStreets.all(matchExpression(words), CANDIDATES);
}

function prepareSelects(db: Database.Database) {
  const sql = `SELECT address, kind, housenumber, city, latitude, longitude
         FROM entries WHERE entries MATCH ?`;
  return {
    select: db.prepare<[string, number], Row>(`${sql} ORDER BY rank LIMIT ?`),
    selectStreets: db.prepare<[string, number], Row>(
      `${sql} AND kind = 'street' ORDER BY rank LIMIT ?`,
    ),
  };
}

/** Returns undefined when the file is missing, unreadable or built by another layout version. */
export function openAddressIndex(path: string): AddressIndex | undefined {
  let db: Database.Database;
  try {
    db = new Database(path, { readonly: true, fileMustExist: true });
  } catch {
    return undefined;
  }
  try {
    if (db.pragma('user_version', { simple: true }) !== ADDRESS_INDEX_VERSION) {
      db.close();
      return undefined;
    }
    const { select, selectStreets } = prepareSelects(db);
    return {
      search(query, limit = 5) {
        const tokens = foldedTokens(query);
        if (tokens.length === 0) {
          return [];
        }
        const seen = new Set<string>();
        return rankRows(query, tokens, candidatesFor(tokens, select, selectStreets))
          .filter((row) => !seen.has(row.address) && seen.add(row.address))
          .slice(0, limit)
          .map(({ address, latitude, longitude }) => ({ address, latitude, longitude }));
      },
      close: () => db.close(),
    };
  } catch {
    db.close();
    return undefined;
  }
}
