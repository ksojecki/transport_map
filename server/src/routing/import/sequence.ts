import type Database from 'better-sqlite3';

/** Runs the async steps one after another; a failing step stops the rest. */
export async function eachInOrder<T>(
  items: readonly T[],
  run: (item: T, index: number) => Promise<void>,
): Promise<void> {
  await items.reduce<Promise<void>>(
    (previous, item, index) => previous.then(() => run(item, index)),
    Promise.resolve(),
  );
}

/** Runs work inside BEGIN/COMMIT, rolling back and rethrowing on failure. */
export async function inTransaction(db: Database.Database, work: () => Promise<void>) {
  db.exec('BEGIN');
  try {
    await work();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
