import type { DatabaseSync } from 'node:sqlite';
import type { KeptSettings } from '../../app/settings';
import { together } from './together';

/** A row for each setting, and only for those that somebody changed. */
export class SqliteSettings implements KeptSettings {
  constructor(private readonly db: DatabaseSync) {}

  read(names: readonly string[]): Record<string, string> {
    const rows = this.db
      .prepare(
        `SELECT name, value FROM settings
         WHERE name IN (SELECT value FROM json_each(?))`
      )
      .all(JSON.stringify(names));
    return Object.fromEntries(
      rows.map(({ name, value }) => [String(name), String(value)])
    );
  }

  write(values: Record<string, unknown>): void {
    const statement = this.db.prepare(
      `INSERT INTO settings (name, value) VALUES (?, ?)
       ON CONFLICT (name) DO UPDATE SET value = excluded.value`
    );
    together(this.db, () => {
      for (const [name, value] of Object.entries(values))
        statement.run(name, JSON.stringify(value));
    });
  }
}
