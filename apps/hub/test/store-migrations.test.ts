import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  MIGRATIONS,
  type Migration,
  migrate,
} from '../src/adapters/store/migrations';
import { layoutsWith } from './layouts';

/**
 * A rollback leaves an older hub with the store of a newer one. It goes on when each change since
 * then has `onlyAdds`, so this looks at whether that is true.
 */

interface Column {
  name: string;
  notnull: number;
  dflt_value: string | null;
}

/** What makes it hard for a hub that knows only the tables from before. */
function troubleFor(before: DatabaseSync, after: DatabaseSync): string[] {
  const rows = <T>(db: DatabaseSync, sql: string, ...values: string[]) =>
    db.prepare(sql).all(...values) as T[];
  const trouble: string[] = [];
  const tables = rows<{ name: string; sql: string }>(
    before,
    `SELECT name, sql FROM sqlite_schema WHERE type = 'table'`
  );
  for (const table of tables) {
    const [now] = rows<{ sql: string }>(
      after,
      `SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = ?`,
      table.name
    );
    if (!now) {
      trouble.push(`${table.name} is gone`);
      continue;
    }
    const columns = (db: DatabaseSync) =>
      rows<Column>(
        db,
        'SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(?)',
        table.name
      );
    const old = columns(before);
    for (const column of old) {
      const same = columns(after).find(({ name }) => name === column.name);
      if (!same) trouble.push(`${table.name}.${column.name} is gone`);
      else if (JSON.stringify(same) !== JSON.stringify(column))
        trouble.push(`${table.name}.${column.name} is another one`);
    }
    for (const { name, notnull, dflt_value } of columns(after))
      if (
        !old.some((column) => column.name === name) &&
        notnull &&
        dflt_value === null
      )
        trouble.push(`${table.name}.${name} has to be given`);
    // Rules that an older hub does not know, and that can refuse what it writes.
    const rules = (db: DatabaseSync, sql: string) => [
      ...rows<{ name: string }>(
        db,
        `SELECT 'index ' || name AS name FROM pragma_index_list(?) WHERE "unique"`,
        table.name
      ),
      ...rows<{ name: string }>(
        db,
        `SELECT 'trigger ' || name AS name FROM sqlite_schema
         WHERE type = 'trigger' AND tbl_name = ?`,
        table.name
      ),
      ...rows<{ name: string }>(
        db,
        `SELECT 'reference to ' || "table" AS name FROM pragma_foreign_key_list(?)`,
        table.name
      ),
      ...(sql.match(/\bCHECK\b/gi) ?? []).map((_, n) => ({
        name: `check ${n}`,
      })),
    ];
    const known = rules(before, table.sql).map(({ name }) => name);
    for (const { name } of rules(after, now.sql))
      if (!known.includes(name)) trouble.push(`${table.name} has ${name}`);
  }
  return trouble;
}

/** The store with the first `count` layouts. */
function storeWith(migrations: readonly Migration[], count: number) {
  const db = new DatabaseSync(':memory:');
  if (count > 0)
    migrate(db, { layout: 0, oldest: 1 }, migrations.slice(0, count), '1');
  return db;
}

/** For each change of the layout, what it makes hard for the hub from before it. */
const troubles = (migrations: readonly Migration[]) =>
  migrations.map((_, index) =>
    troubleFor(storeWith(migrations, index), storeWith(migrations, index + 1))
  );

describe('a change of the layout', () => {
  it('with `onlyAdds` leaves everything that an older hub uses', () => {
    MIGRATIONS.forEach(({ onlyAdds }, index) => {
      if (onlyAdds) expect(troubles(MIGRATIONS)[index]).toEqual([]);
    });
    expect(troubles(layoutsWith('adds', 'more')).slice(-2)).toEqual([[], []]);
  });

  it.each([
    ['DROP TABLE audit', 'audit is gone'],
    [
      'ALTER TABLE audit RENAME COLUMN place TO x',
      'audit.place is gone, audit.x has to be given',
    ],
    ['ALTER TABLE audit DROP COLUMN client', 'audit.client is gone'],
    ['CREATE UNIQUE INDEX one ON audit (at)', 'audit has index one'],
    [
      'CREATE TRIGGER no BEFORE INSERT ON audit BEGIN SELECT RAISE(FAIL, 1); END',
      'audit has trigger no',
    ],
    [
      'ALTER TABLE audit ADD COLUMN x TEXT REFERENCES store (only_row)',
      'audit has reference to store',
    ],
    [
      `ALTER TABLE audit ADD COLUMN x TEXT DEFAULT 'a' CHECK (kind <> x)`,
      'audit has check 0',
    ],
    [
      `DROP TABLE audit;
       CREATE TABLE audit (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL,
         device_id TEXT NOT NULL, client TEXT NOT NULL, place TEXT NOT NULL,
         scopes TEXT NOT NULL, x TEXT NOT NULL) STRICT`,
      'audit.at is another one, audit.x has to be given',
    ],
  ])('that does more than that is found: %s', (sql, found) => {
    const all = [...MIGRATIONS, { onlyAdds: true, sql }];
    for (const what of found.split(', '))
      expect(troubles(all).at(-1)).toContain(what);
  });

  it('that does more than that ends every hub from before it', () => {
    const layoutOf = (db: DatabaseSync) => ({
      ...db.prepare('SELECT layout, oldest_layout FROM store').get(),
    });
    const all = layoutsWith('adds', 'removes', 'more');
    const own = MIGRATIONS.length;
    expect(layoutOf(storeWith(all, own + 1))).toMatchObject({
      layout: own + 1,
    });
    expect(layoutOf(storeWith(all, own + 3))).toEqual({
      layout: own + 3,
      oldest_layout: own + 2,
    });
  });
});
