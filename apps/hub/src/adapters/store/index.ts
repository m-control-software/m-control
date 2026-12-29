import { type Installation, MControlError } from '@m-control/core';
import { DatabaseSync } from 'node:sqlite';
import * as path from 'path';
import type { ActionLog } from '../../app/actions';
import type { Audit } from '../../app/audit';
import { SqliteActionLog } from './actions';
import { SqliteAudit } from './audit';
import { StoreFiles } from './files';
import {
  cannotChange,
  cannotMake,
  cannotOpen,
  cannotReplace,
  notLocal,
  sqliteCode,
  tooNew,
} from './messages';
import { type Layout, MIGRATIONS, type Migration, migrate } from './migrations';

/**
 * `hub.db` in the state folder: what the hub has to know again after a restart. ADR-0018 says why
 * it is this. This folder is the only place that knows SQLite.
 *
 * Every write is on the disk when the call returns, and while it runs, the hub answers nobody.
 * So: small statements, an index for every table that grows, and old rows go in batches.
 */

/** How long a start tries to open the store, and how long a write waits for another program. */
const WAIT_MS = 1000;

export interface StoreOptions {
  stateDir: string;
  copy: Installation;
  /** A copy of the store that is not needed any more could not be deleted. */
  onLeftOver(fault: unknown): void;
  migrations?: readonly Migration[];
  /** Instead of the real waits. */
  waitMs?: number;
  waitsMs?: number[];
}

export interface Store {
  audit: Audit;
  actions: ActionLog;
  /** Where the damaged store is that an empty one has replaced. null: nothing was lost. */
  readonly replaced: string | null;
  /** The version that has added something that this hub does not know. null: none. */
  readonly newerBy: string | null;
  /** The layout from before, when this start has changed it. */
  readonly changedFrom: number | null;
  /** The hub runs, so it can tell now what was replaced. The next one has no need to. */
  started(): void;
  /** Deletes what is too old. */
  clean(now: Date): void;
  close(): void;
}

/** What the file has to say about itself. */
interface Row extends Layout {
  changedBy: string;
  /** The name of the damaged file that this store has replaced. */
  replaced: string | null;
}

/** The content is wrong. That is certain only when the whole file could be read. */
class Damaged extends MControlError {
  constructor(finding: string) {
    super(`The store is damaged: ${finding}`, 'STORE_DAMAGED');
  }
}

class TooNew extends MControlError {
  constructor(readonly changedBy: string) {
    super(`The store is of ${changedBy}`, 'STORE_TOO_NEW');
  }
}

/** SQLITE_ERROR, SQLITE_CORRUPT and SQLITE_NOTADB, while the file is read for the first time. */
const CONTENT_KINDS = [1, 11, 26];

function readRow(db: DatabaseSync): Row {
  let row: Record<string, unknown> | undefined;
  try {
    // Reading alone does not notice every damage.
    const [found] = db.prepare('PRAGMA quick_check(1)').all();
    if (found.quick_check !== 'ok')
      throw new Damaged(String(found.quick_check));
    row = db
      .prepare('SELECT layout, oldest_layout, changed_by, replaced FROM store')
      .get();
  } catch (err) {
    const code = sqliteCode(err);
    if (code === undefined || !CONTENT_KINDS.includes(code & 0xff)) throw err;
    throw new Damaged((err as Error).message);
  }
  // No hub has written another number, and none could go on from it.
  if (row === undefined || Number(row.layout) < 1)
    throw new Damaged('it does not say what it is');
  return {
    layout: Number(row.layout),
    oldest: Number(row.oldest_layout),
    changedBy: String(row.changed_by),
    replaced: row.replaced === null ? null : String(row.replaced),
  };
}

const canBeUsed = ({ layout, oldest }: Layout, newest: number) =>
  layout <= newest || oldest <= newest;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Everything that uses the store. */
function partsOf(db: DatabaseSync) {
  const audit = new SqliteAudit(db);
  const actions = new SqliteActionLog(db);
  return {
    audit,
    actions,
    clean(now: Date) {
      audit.clean(now);
      actions.clean(now);
    },
    close: () => db.close(),
  };
}

/** Only the hub that has the lock may call this. When it throws, no file is open. */
export async function openStore({
  stateDir,
  copy,
  onLeftOver,
  migrations = MIGRATIONS,
  waitMs = WAIT_MS,
  waitsMs,
}: StoreOptions): Promise<Store> {
  const files = new StoreFiles(stateDir, waitsMs);
  const newest = migrations.length;

  /** Makes an empty store, not in its place yet. It says what it replaces. */
  async function makeNext(replaced: string | null): Promise<void> {
    try {
      await files.makeEmpty(files.next);
      const db = new DatabaseSync(files.next);
      try {
        migrate(db, { layout: 0, oldest: 1 }, migrations, copy.version);
        db.prepare('UPDATE store SET replaced = ?').run(replaced);
      } finally {
        db.close();
      }
    } catch (err) {
      // The next start would do that too. Until then it only takes room.
      await files.removeAll(files.next).catch(onLeftOver);
      throw err;
    }
  }

  /** The newest copy that this hub can use. */
  async function findBackup(): Promise<string | undefined> {
    for (const file of await files.copies().catch(() => [])) {
      try {
        const db = new DatabaseSync(file, { readOnly: true });
        try {
          if (canBeUsed(readRow(db), newest)) return file;
        } finally {
          db.close();
        }
      } catch {
        // No way on that a message could name.
      }
    }
    return undefined;
  }

  /** Opens it, and proves that it can be read and written. */
  function connect(): { db: DatabaseSync; row: Row } {
    const db = new DatabaseSync(files.db, { timeout: 0 });
    try {
      const row = readRow(db);
      if (!canBeUsed(row, newest)) throw new TooNew(row.changedBy);
      const journal = db.prepare('PRAGMA journal_mode = WAL').get();
      if (journal?.journal_mode !== 'wal') throw notLocal(files.db);
      db.exec(`PRAGMA synchronous = FULL;
               UPDATE store SET layout = layout;
               PRAGMA busy_timeout = ${WAIT_MS}`);
      return { db, row };
    } catch (err) {
      db.close();
      throw err;
    }
  }

  /** undefined: it is damaged. Whatever keeps the hub from reading it is no damage. */
  async function open(): Promise<ReturnType<typeof connect> | undefined> {
    const end = Date.now() + waitMs;
    let isSuspect = false;
    for (;;) {
      let fault: unknown;
      try {
        if (await files.isTooShort()) throw new Damaged('it is too short');
        return connect();
      } catch (err) {
        if (err instanceof TooNew)
          throw tooNew(copy, files.db, err.changedBy, await findBackup());
        fault = err;
      }
      if (fault instanceof Damaged) {
        // SQLite says the same of a page that it could not read just now. So the whole file has
        // to be readable, and then the finding has to be there a second time.
        try {
          await files.readAll();
          if (isSuspect) return undefined;
          isSuspect = true;
          continue;
        } catch (err) {
          fault = err;
        }
      }
      isSuspect = false;
      if (Date.now() >= end)
        throw fault instanceof MControlError
          ? fault
          : cannotOpen(files.db, fault);
      await pause(50);
    }
  }

  let isNew: boolean;
  try {
    isNew = !(await files.hasDb());
  } catch (err) {
    throw cannotOpen(files.db, err);
  }
  if (isNew) {
    try {
      await makeNext(await files.finishSettingAside());
      await files.putInPlace();
    } catch (err) {
      throw cannotMake(files.db, err);
    }
  }
  let opened = await open();
  if (opened === undefined) {
    const name = files.newDamagedName();
    try {
      await makeNext(name);
      await files.setAside(name);
      await files.putInPlace();
    } catch (err) {
      throw cannotReplace(files.db, err);
    }
    opened = await open();
    if (opened === undefined)
      throw cannotOpen(files.db, new Damaged('also the one just made'));
  }

  const { db, row } = opened;
  const isOld = row.layout < newest;
  try {
    if (isOld) {
      await files.copy(db, row.layout);
      migrate(db, row, migrations, copy.version);
    }
    if (isOld) await files.removeOldCopies().catch(onLeftOver);
    return {
      ...partsOf(db),
      replaced: row.replaced && path.join(stateDir, row.replaced),
      newerBy: row.layout > newest ? row.changedBy : null,
      changedFrom: isOld ? row.layout : null,
      started() {
        if (row.replaced) db.exec('UPDATE store SET replaced = NULL');
      },
    };
  } catch (err) {
    db.close();
    throw isOld ? cannotChange(copy, files.db, err) : cannotOpen(files.db, err);
  }
}

/** A store that is gone when it is closed: for `--check`, and for tests. */
export interface MemoryStore extends Pick<
  Store,
  'audit' | 'actions' | 'clean' | 'close'
> {
  db: DatabaseSync;
}

/** Makes every layout from the first one. */
export function openMemoryStore(migrations = MIGRATIONS): MemoryStore {
  const db = new DatabaseSync(':memory:');
  try {
    migrate(db, { layout: 0, oldest: 1 }, migrations, 'trial');
    return { db, ...partsOf(db) };
  } catch (err) {
    db.close();
    throw err;
  }
}

/** Writes and reads through every part, with a store in memory. */
export function tryStore({ db, audit, actions, clean }: MemoryStore): void {
  const device = {
    id: 'trial',
    client: 'other',
    place: 'elsewhere',
    scopes: [],
  } as const;
  const request = {
    device: { ...device, scopes: [] },
    key: 'k',
    action: 'a',
    digest: 'd',
  };
  const count = () =>
    ['audit', 'action_keys'].map(
      (table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n
    );
  audit.add({
    at: new Date(0),
    kind: 'device-added',
    device: { ...device, scopes: [] },
  });
  const record = actions.begin(request, new Date(0));
  actions.finish(request, record, {
    status: 200,
    content: '{}',
    outcome: 'ok',
  });
  const known = actions.find(device.id, request.key);
  const before = count();
  clean(new Date());
  const found = [known?.answer?.content, ...before, ...count()];
  if (found.join() !== '{},2,1,0,0')
    throw new MControlError(
      'The store of this hub does not keep what it is given. Build it again.',
      'HUB_CHECK'
    );
}
