import type { DatabaseSync } from 'node:sqlite';
import type { Audit, AuditEntry } from '../../app/audit';

/** At a hundred actions a day about 3 MB. */
const DAYS = 365;
/** In one go. While it deletes, the hub answers nobody. */
const BATCH = 10_000;

interface ActionEntry extends Pick<AuditEntry, 'at' | 'device'> {
  kind: 'action';
  action: string;
  key: string;
  subject: string;
}

/** Gives the number of the record. */
export function insertRecord(
  db: DatabaseSync,
  entry: AuditEntry | ActionEntry
): number {
  const { id, client, place, scopes } = entry.device;
  const [action, key, subject] =
    entry.kind === 'action'
      ? [entry.action, entry.key, entry.subject]
      : [null, null, null];
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO audit (at, kind, device_id, client, place, scopes, action, key, subject)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.at.toISOString(),
      entry.kind,
      id,
      client,
      place,
      scopes.join(' '),
      action,
      key,
      subject
    );
  return Number(lastInsertRowid);
}

export class SqliteAudit implements Audit {
  constructor(private readonly db: DatabaseSync) {}

  add(entry: AuditEntry): void {
    insertRecord(this.db, entry);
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
