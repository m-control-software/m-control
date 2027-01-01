/**
 * Read-only access to the Cursor desktop app's local SQLite stores.
 *
 * The global store holds every conversation ever had and grows past 10 GB, and
 * node:sqlite is synchronous: a slow query blocks the whole process. So:
 *   - queries go through the key index, never a table scan;
 *   - a busy database is copied only when it is small;
 *   - index.js runs this provider in a child process it can kill.
 */

'use strict';

const fs = require('fs/promises');
const path = require('path');
const os = require('os');

/** Copying is the fallback for a locked database; past this it costs more than the answer is worth. */
const MAX_COPY_BYTES = 256 * 1024 * 1024;
const BUSY_TIMEOUT_MS = 1_000;

/**
 * All conversation records, first 4 KB each: timestamps and name sit at the
 * head of the JSON. A key range, not `LIKE 'composerData:%'`: LIKE is
 * case-insensitive in SQLite, so it cannot use the index and reads the whole
 * file. (';' is the character after ':'.)
 */
const COMPOSER_HEADS_SQL =
  'SELECT key, substr(value, 1, 4096) AS head FROM cursorDiskKV ' +
  "WHERE key >= 'composerData:' AND key < 'composerData;'";

const composersByKeySql = (count) =>
  `SELECT key, value FROM cursorDiskKV WHERE key IN (${Array(count).fill('?').join(',')})`;

const WORKSPACE_COMPOSERS_SQL =
  "SELECT value FROM ItemTable WHERE key = 'composer.composerData'";

/**
 * How this Node offers node:sqlite: 'builtin', 'flag' (behind
 * --experimental-sqlite) or 'none'.
 */
function sqliteSupport(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 5)) return 'none';
  if ((major === 22 && minor < 13) || (major === 23 && minor < 4))
    return 'flag';
  return 'builtin';
}

function queryFile(dbPath, sql, params) {
  // Required here, not at the top: older Node versions do not have it, and the
  // other providers must still work there.
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    return db.prepare(sql).all(...params);
  } finally {
    db.close();
  }
}

/** Query a store; when Cursor holds a lock on it, retry against a copy if it is small enough. */
async function query(dbPath, sql, params = [], maxCopyBytes = MAX_COPY_BYTES) {
  try {
    return queryFile(dbPath, sql, params);
  } catch (err) {
    if (!/locked|busy/i.test(String(err.message))) throw err;
    const { size } = await fs.stat(dbPath);
    if (size > maxCopyBytes) {
      throw new Error(
        `${path.basename(dbPath)} is locked by Cursor and too large to copy ` +
          `(${(size / 1024 ** 3).toFixed(1)} GB); the next run will retry`,
        { cause: err }
      );
    }
    const tmp = path.join(
      os.tmpdir(),
      `agent-status-${process.pid}-${Date.now()}.vscdb`
    );
    try {
      await fs.copyFile(dbPath, tmp);
      return queryFile(tmp, sql, params);
    } finally {
      await fs.rm(tmp, { force: true }).catch(() => {});
    }
  }
}

module.exports = {
  COMPOSER_HEADS_SQL,
  WORKSPACE_COMPOSERS_SQL,
  composersByKeySql,
  query,
  sqliteSupport,
};
