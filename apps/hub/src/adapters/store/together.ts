import type { DatabaseSync } from 'node:sqlite';

/** All of it or nothing. */
export function together<T>(db: DatabaseSync, act: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = act();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    // After some faults, such as a full disk, SQLite has done that already.
    if (db.isTransaction) db.exec('ROLLBACK');
    throw err;
  }
}
