import type { DatabaseSync } from 'node:sqlite';

/**
 * One change of the layout of the store. An older and a newer hub open the same file, after an
 * update and after a rollback, so:
 *
 * - What is on `main` is never changed, only followed by another one.
 * - `onlyAdds`: a hub from before it goes on with the store. It may add tables, and columns that
 *   can be empty or have a default, and nothing else: no new rule for a table that is there, such
 *   as a unique index or a trigger. store-migrations.test.ts checks that.
 * - Without `onlyAdds`, a rollback over it ends the older hub. The item that needs that says in
 *   its proposal what the user does then.
 * - Our SQL always names its columns, because a newer hub can have added one.
 * - The table `store` is read by every hub before it knows anything else. Only add to it.
 */
export interface Migration {
  onlyAdds: boolean;
  sql: string;
}

/** The number of a layout is its place in this list, from 1 on. A new store runs all of them. */
export const MIGRATIONS: readonly Migration[] = [
  {
    onlyAdds: false,
    sql: `
      CREATE TABLE store (
        only_row INTEGER PRIMARY KEY CHECK (only_row = 1),
        layout INTEGER NOT NULL,
        oldest_layout INTEGER NOT NULL,
        changed_by TEXT NOT NULL,
        replaced TEXT
      ) STRICT;
      CREATE TABLE audit (
        id INTEGER PRIMARY KEY,
        at TEXT NOT NULL,
        kind TEXT NOT NULL,
        device_id TEXT NOT NULL,
        client TEXT NOT NULL,
        place TEXT NOT NULL,
        scopes TEXT NOT NULL
      ) STRICT;
      CREATE INDEX audit_at ON audit (at);
    `,
  },
  {
    // The outcome is empty while an action runs, and stays empty when the hub ended meanwhile.
    onlyAdds: true,
    sql: `
      ALTER TABLE audit ADD COLUMN action TEXT;
      ALTER TABLE audit ADD COLUMN key TEXT;
      ALTER TABLE audit ADD COLUMN outcome TEXT;
      CREATE TABLE action_keys (
        device_id TEXT NOT NULL,
        key TEXT NOT NULL,
        action TEXT NOT NULL,
        digest TEXT NOT NULL,
        at TEXT NOT NULL,
        status INTEGER,
        answer TEXT,
        PRIMARY KEY (device_id, key)
      ) STRICT;
      CREATE INDEX action_keys_at ON action_keys (at);
    `,
  },
  {
    // A value is JSON, so that a later setting can be a word. The subject has names of fields.
    onlyAdds: true,
    sql: `
      CREATE TABLE settings (
        name TEXT PRIMARY KEY,
        value TEXT NOT NULL
      ) STRICT;
      ALTER TABLE audit ADD COLUMN subject TEXT;
    `,
  },
];

/** What a store says about itself. */
export interface Layout {
  layout: number;
  /** The oldest layout whose hub can still use this store. */
  oldest: number;
}

/**
 * Brings the store to the newest layout, in one transaction. When it throws, close the store:
 * nothing of it has happened then.
 */
export function migrate(
  db: DatabaseSync,
  { layout, oldest }: Layout,
  migrations: readonly Migration[],
  version: string
): void {
  db.exec('BEGIN IMMEDIATE');
  migrations.slice(layout).forEach(({ sql, onlyAdds }, index) => {
    db.exec(sql);
    if (!onlyAdds) oldest = layout + index + 1;
  });
  db.prepare(
    `INSERT INTO store (only_row, layout, oldest_layout, changed_by)
     VALUES (1, ?, ?, ?)
     ON CONFLICT (only_row) DO UPDATE SET
       layout = excluded.layout,
       oldest_layout = excluded.oldest_layout,
       changed_by = excluded.changed_by`
  ).run(migrations.length, oldest, version);
  db.exec('COMMIT');
}
