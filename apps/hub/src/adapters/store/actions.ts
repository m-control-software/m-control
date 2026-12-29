import type { DatabaseSync } from 'node:sqlite';
import type {
  ActionLog,
  ActionRequest,
  Answer,
  KnownAction,
} from '../../app/actions';
import { insertRecord } from './audit';

/** How long a key is known. It is a promise of the contract: "at least 24 hours". */
const KEPT_MS = 24 * 60 * 60 * 1000;
/** In one go. While it deletes, the hub answers nobody. */
const BATCH = 10_000;

export class SqliteActionLog implements ActionLog {
  constructor(private readonly db: DatabaseSync) {}

  find(deviceId: string, key: string): KnownAction | undefined {
    const row = this.db
      .prepare(
        `SELECT action, digest, status, answer FROM action_keys
         WHERE device_id = ? AND key = ?`
      )
      .get(deviceId, key);
    return (
      row && {
        action: String(row.action),
        digest: String(row.digest),
        answer:
          row.answer === null
            ? null
            : { status: Number(row.status), content: String(row.answer) },
      }
    );
  }

  begin({ device, key, action, digest }: ActionRequest, at: Date): number {
    return this.together(() => {
      this.db
        .prepare(
          `INSERT INTO action_keys (device_id, key, action, digest, at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(device.id, key, action, digest, at.toISOString());
      return insertRecord(this.db, { at, kind: 'action', device, action, key });
    });
  }

  finish(request: ActionRequest, record: number, answer: Answer): void {
    this.together(() => {
      this.giveUp(request.device.id, request.key, answer);
      this.db
        .prepare('UPDATE audit SET outcome = ? WHERE id = ?')
        .run(answer.outcome, record);
    });
  }

  giveUp(deviceId: string, key: string, { status, content }: Answer): void {
    this.db
      .prepare(
        `UPDATE action_keys SET status = ?, answer = ?
         WHERE device_id = ? AND key = ?`
      )
      .run(status, content, deviceId, key);
  }

  clean(now: Date): void {
    this.db
      .prepare(
        `DELETE FROM action_keys WHERE rowid IN
           (SELECT rowid FROM action_keys WHERE at < ? ORDER BY at LIMIT ${BATCH})`
      )
      .run(new Date(now.getTime() - KEPT_MS).toISOString());
  }

  /** All of it or nothing. */
  private together<T>(act: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = act();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      // After some faults, such as a full disk, SQLite has done that already.
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      throw err;
    }
  }
}
