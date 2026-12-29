import type { DatabaseSync, StatementSync } from 'node:sqlite';
import type { Audit, AuditEntry } from '../../app/audit';

/** At a hundred actions a day about 3 MB. */
const DAYS = 365;
/** In one go. While it deletes, the hub answers nobody. */
const BATCH = 10_000;

export class SqliteAudit implements Audit {
  private readonly insert: StatementSync;

  constructor(private readonly db: DatabaseSync) {
    this.insert = db.prepare(
      `INSERT INTO audit (at, kind, device_id, client, place, scopes)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
  }

  add({ at, kind, device }: AuditEntry): void {
    const { id, client, place, scopes } = device;
    this.insert.run(
      at.toISOString(),
      kind,
      id,
      client,
      place,
      scopes.join(' ')
    );
  }

  /** Deletes what is older than a year. */
  clean(now: Date): void {
    const oldest = new Date(now);
    oldest.setUTCDate(oldest.getUTCDate() - DAYS);
    this.db
      .prepare(
        `DELETE FROM audit WHERE id IN
           (SELECT id FROM audit WHERE at < ? ORDER BY at LIMIT ${BATCH})`
      )
      .run(oldest.toISOString());
  }
}
