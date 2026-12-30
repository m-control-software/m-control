import type { RemovedDevice } from './devices';

/**
 * What must not go unseen. Nothing gets in that is not a field here: no body, no title, no
 * branch, no credential or code, and nothing made from one.
 */
export interface AuditEntry {
  at: Date;
  kind: 'device-added' | 'device-removed';
  /** Who did it, or the device that is new or gone. */
  device: Pick<RemovedDevice, 'id' | 'client' | 'place' | 'scopes'>;
}

export interface Audit {
  /** The entry is on the disk when this returns. Throws when it could not be written. */
  add(entry: AuditEntry): void;
}
