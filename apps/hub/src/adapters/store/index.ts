import { type Installation, MControlError } from '@m-control/core';
import { DatabaseSync } from 'node:sqlite';
import * as path from 'path';
import type { ActionLog } from '../../app/actions';
import type { Audit } from '../../app/audit';
import type { KeptSettings } from '../../app/settings';
import { SqliteActionLog } from './actions';
import { SqliteAudit } from './audit';
import { StoreFiles } from './files';
import {
  cannotChange,
  cannotMake,
  cannotOpen,
  cannotReplace,
  nameOf,
  notAFile,
  notLocal,
  sqliteCode,
  tooNew,
} from './messages';
import { type Layout, MIGRATIONS, type Migration, migrate } from './migrations';
import { SqliteSettings } from './settings';

/**
 * `hub.db` in the state folder: what the hub has to know again after a restart. ADR-0018 says why
 * it is this. This folder is the only place that knows SQLite.
 *
 * Every write is on the disk when the call returns, and while it runs, the hub answers nobody.
 * So: small statements, an index for every table that grows, and old rows go in batches.
 */

/**
 * How long a start tries to open the store, how long damage has to stay the same before it
 * counts, and how long a write waits for another program.
 */
const WAIT_MS = 1000;
/** After so many times of that, a store is left alone when it is seen to change once more. */
const MAX_WAITS = 5;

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
  settings: KeptSettings;
  /** Where the damaged store is that an empty one has replaced. null: nothing was lost. */
  readonly replaced: string | null;
  /** Who has added something that this hub does not know: "m-control 0.6.0". null: nobody. */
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
  /** null: what is there is no version. */
  changedBy: string | null;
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
  constructor(readonly changedBy: string | null) {
    super(`The store is of ${nameOf(changedBy)}`, 'STORE_TOO_NEW');
  }
}

/** SQLITE_ERROR, SQLITE_CORRUPT and SQLITE_NOTADB, while the file is read for the first time. */
const CONTENT_KINDS = [1, 11, 26];

/** `0.5.0-1a2b3c4`, and nothing that a terminal could take for something else. */
const VERSION = /^\d+\.\d+\.\d+(-[\w.-]{1,40})?$/;

/** Every column of every table, as `table.column`. */
const columnsOf = (db: DatabaseSync): string[] =>
  db
    .prepare(
      `SELECT t.name || '.' || c.name AS name
       FROM sqlite_schema AS t, pragma_table_info(t.name) AS c
       WHERE t.type = 'table'`
    )
    .all()
    .map(({ name }) => String(name));

/** What the store says about itself. Throws `Damaged` when it is not what a hub has made. */
function readRow(db: DatabaseSync, migrations: readonly Migration[]): Row {
  let row: Record<string, unknown> | undefined;
  let columns: string[];
  try {
    // Reading alone does not notice every damage.
    const [found] = db.prepare('PRAGMA quick_check(1)').all();
    if (found.quick_check !== 'ok')
      throw new Damaged(String(found.quick_check));
    row = db
      .prepare('SELECT layout, oldest_layout, changed_by, replaced FROM store')
      .get();
    columns = columnsOf(db);
  } catch (err) {
    const code = sqliteCode(err);
    if (code === undefined || !CONTENT_KINDS.includes(code & 0xff)) throw err;
    throw new Damaged((err as Error).message);
  }
  // No hub has written another number, and none could go on from it.
  if (row === undefined || Number(row.layout) < 1)
    throw new Damaged('it does not say what it is');
  const changedBy = String(row.changed_by);
  const read: Row = {
    layout: Number(row.layout),
    oldest: Number(row.oldest_layout),
    changedBy: VERSION.test(changedBy) ? changedBy : null,
    replaced: row.replaced === null ? null : String(row.replaced),
  };
  // Of a layout that this hub cannot use, it does not know what belongs to it.
  if (canBeUsed(read, migrations.length)) {
    const { db: whole, close } = openMemoryStore(
      migrations.slice(0, read.layout)
    );
    const missing = columnsOf(whole).find((name) => !columns.includes(name));
    close();
    if (missing) throw new Damaged(`${missing} is missing`);
  }
  return read;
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
    settings: new SqliteSettings(db),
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
          if (canBeUsed(readRow(db, migrations), newest)) return file;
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
      const row = readRow(db, migrations);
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

  /**
   * undefined: it is damaged. That is so when every look says it for as long as the hub waits for
   * a lock too, and the files can be read in full and stay the same meanwhile. SQLite says the
   * same of a page that it only could not read, and of a file that somebody is still writing.
   *
   * Reading a very large store can take longer than every limit here. So damage that stays the same
   * has none: it ends this by itself. Only a change that was seen says that somebody writes.
   */
  async function open(): Promise<ReturnType<typeof connect> | undefined> {
    const start = Date.now();
    /** Since when it is damaged and nothing has changed. */
    let still: { since: number; content: string } | undefined;
    for (;;) {
      let fault: unknown;
      try {
        const what = await files.look();
        if (what === 'folder' || what === 'no file')
          throw notAFile(files.db, what === 'folder');
        if (what === 'too short') throw new Damaged('it is too short');
        return connect();
      } catch (err) {
        if (err instanceof TooNew)
          throw tooNew(copy, files.db, err.changedBy, await findBackup());
        if (err instanceof MControlError && !(err instanceof Damaged))
          throw err;
        fault = err;
      }
      let limit = waitMs;
      if (fault instanceof Damaged) {
        try {
          const content = await files.readAll();
          const now = Date.now();
          const hasChanged = still !== undefined && still.content !== content;
          if (still?.content !== content) still = { since: now, content };
          else if (now - still.since >= waitMs) return undefined;
          limit = hasChanged ? waitMs * MAX_WAITS : Infinity;
          fault = new MControlError(
            'it changed while the hub looked at it, so another program is writing it',
            'STORE_CHANGES'
          );
        } catch (err) {
          fault = err;
          still = undefined;
        }
      } else still = undefined;
      if (Date.now() - start > limit) throw cannotOpen(files.db, fault);
      await pause(waitMs / 20);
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
      newerBy: row.layout > newest ? nameOf(row.changedBy) : null,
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
  'audit' | 'actions' | 'settings' | 'clean' | 'close'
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
export function tryStore({
  db,
  audit,
  actions,
  settings,
  clean,
}: MemoryStore): void {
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
    subject: 's',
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
  settings.write({ trial: 5 });
  clean(new Date());
  const { trial } = settings.read(['trial']);
  const found = [known?.answer?.content, ...before, ...count(), trial];
  if (found.join() !== '{},2,1,0,0,5')
    throw new MControlError(
      'The store of this hub does not keep what it is given. Build it again.',
      'HUB_CHECK'
    );
}
