import { Pool, type QueryResultRow } from 'pg';

export interface QueryResult<T extends QueryResultRow = QueryResultRow> {
  rows: T[];
  rowCount: number | null;
}

export interface QueryExecutor {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>;
}

export interface DatabasePool extends QueryExecutor {
  end(): Promise<void>;
}

export function createPool(
  databaseUrl: string,
  onPoolError: (error: Error) => void = (error) => {
    process.stderr.write(`PostgreSQL pool error: ${error.message}\n`);
  },
): DatabasePool {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', onPoolError);

  return {
    async query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      params?: readonly unknown[],
    ): Promise<QueryResult<T>> {
      const result = await pool.query<T>(text, params ? [...params] : undefined);
      return { rows: result.rows, rowCount: result.rowCount };
    },
    end: () => pool.end(),
  };
}

export async function checkDatabaseConnection(executor: QueryExecutor): Promise<boolean> {
  try {
    await executor.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
