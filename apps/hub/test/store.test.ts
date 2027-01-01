import builtinFs, * as fs from 'fs';
import { syncBuiltinESMExports } from 'module';
import { DatabaseSync, StatementSync } from 'node:sqlite';
import * as os from 'os';
import * as path from 'path';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import type { Installation } from '@m-control/core';
import {
  type StoreOptions,
  openMemoryStore,
  openStore,
  tryStore,
} from '../src/adapters/store';
import { MIGRATIONS, migrate } from '../src/adapters/store/migrations';
import { type Next, layoutsWith } from './layouts';
import { idOf } from './entities';

/** `hub.db` on a real disk: whole, never mixed up, never written over, and shared by versions. */

const OLD = '1.0.0-aaaaaaa';
const NEW = '1.1.0-bbbbbbb';
/** The name of the copy of a store of this hub, or of one with so many layouts more. */
const copyNo = (more: number) => `hub.layout-${MIGRATIONS.length + more}.db`;
const HELD = { code: 'ERR_SQLITE_ERROR', errstr: 'x' };

let home: string;
let state: string;
const at = (...parts: string[]) => path.join(state, ...parts);
const names = (folder = state) => fs.readdirSync(folder).sort();
const bytes = (name = 'hub.db') => fs.readFileSync(at(name));
const copyOf = (version: string): Installation => ({
  kind: 'installed',
  root: path.join(home, 'app', version),
  version,
});

const open = (version = OLD, more: Partial<StoreOptions> = {}) =>
  openStore({
    stateDir: state,
    copy: copyOf(version),
    waitMs: 20,
    waitsMs: [0, 0],
    onLeftOver: (err) => {
      throw err;
    },
    ...more,
  });
const newer = (...next: Next[]) =>
  open(NEW, { migrations: layoutsWith(...next) });

/** Writes one record, and returns when the store is closed. */
async function record(n: number, opening = open()): Promise<void> {
  const store = await opening;
  store.audit.add({
    at: new Date(),
    kind: 'device-added',
    device: {
      id: idOf(n),
      client: 'browser',
      place: 'this-machine',
      scopes: ['status', 'admin'],
    },
  });
  store.close();
}

/** The devices in the audit of a file that no hub has open. */
function recorded(file = at('hub.db')): string[] {
  // Not only for reading: whoever may write leaves one file behind.
  const db = new DatabaseSync(file);
  try {
    return db
      .prepare('SELECT device_id FROM audit ORDER BY id')
      .all()
      .map((row) => String(row.device_id));
  } finally {
    db.close();
  }
}

const messageOf = async (opening: Promise<unknown>): Promise<string> => {
  try {
    await opening;
  } catch (err) {
    return (err as Error).message;
  }
  throw new Error('It was opened.');
};

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'hub store '));
  state = path.join(home, 'state');
  fs.mkdirSync(state);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
});

describe('the store', () => {
  it('is made at the first start, and is one file again after a stop', async () => {
    const store = await open();
    expect(store).toMatchObject({ replaced: null, newerBy: null });
    store.close();
    expect(names()).toEqual(['hub.db']);
  });

  it('has every change on the disk before it goes on', async () => {
    const exec = vi.spyOn(DatabaseSync.prototype, 'exec');
    const store = await open();
    const db = exec.mock.contexts.at(-1) as DatabaseSync;
    const read = (pragma: string) =>
      Object.values(db.prepare(`PRAGMA ${pragma}`).get()!)[0];
    // 2 is FULL. Less than that can lose the key of an action that has run.
    expect(read('synchronous')).toBe(2);
    expect(read('journal_mode')).toBe('wal');
    expect(read('busy_timeout')).toBe(1000);
    store.close();
  });

  it('still has every record after a restart', async () => {
    await record(1);
    await record(2);
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
  });

  it.skipIf(process.platform === 'win32')(
    'is for this user only, with all that belongs to it',
    async () => {
      await record(1);
      const store = await newer('adds');
      const files = [...names(), path.join('backups', names(at('backups'))[0])];
      expect(files).toContain('hub.db-wal');
      for (const name of files.filter((file) => file !== 'backups'))
        expect(fs.statSync(at(name)).mode & 0o777, name).toBe(0o600);
      store.close();
    }
  );

  it('keeps a record for a year', async () => {
    const now = new Date('2026-12-29T12:00:00Z');
    const store = await open();
    const device = {
      id: idOf(1),
      client: 'browser',
      place: 'elsewhere',
      scopes: [],
    } as const;
    for (const time of [
      '2025-12-29T11:59:59Z',
      '2025-12-29T12:00:01Z',
      '2026-12-29T11:00:00Z',
    ])
      store.audit.add({
        at: new Date(time),
        kind: 'device-added',
        device: { ...device, scopes: [], id: time },
      });
    store.clean(now);
    store.close();
    expect(recorded()).toEqual([
      '2025-12-29T12:00:01Z',
      '2026-12-29T11:00:00Z',
    ]);
  });
});

describe('the settings in the store', () => {
  const NAMES = ['alertMin', 'takeoverMin'];
  /** The rows of a file that no hub has open. */
  const rows = () => {
    const db = new DatabaseSync(at('hub.db'));
    try {
      return Object.fromEntries(
        db
          .prepare('SELECT name, value FROM settings')
          .all()
          .map(({ name, value }) => [name, value])
      );
    } finally {
      db.close();
    }
  };
  const read = async (opening = open()) => {
    const store = await opening;
    const found = store.settings.read(NAMES);
    store.close();
    return found;
  };
  const write = async (values: Record<string, unknown>) => {
    const store = await open();
    store.settings.write(values);
    store.close();
  };

  it('are there after a restart, and nothing is when nobody wrote', async () => {
    expect(await read()).toEqual({});
    expect(rows()).toEqual({});
    await write({ alertMin: 15, takeoverMin: 30 });
    await write({ alertMin: 20, takeoverMin: 30 });
    expect(await read()).toEqual({ alertMin: '20', takeoverMin: '30' });
  });

  it('leave a setting alone that this hub does not know', async () => {
    (await open()).close();
    const db = new DatabaseSync(at('hub.db'));
    db.exec(`INSERT INTO settings (name, value) VALUES ('quiet', '"22:00"')`);
    db.close();
    await write({ alertMin: 15, takeoverMin: 30 });
    expect(await read()).toEqual({ alertMin: '15', takeoverMin: '30' });
    expect(rows()).toMatchObject({ quiet: '"22:00"' });
  });

  it('are written all together or not at all', async () => {
    await write({ alertMin: 15, takeoverMin: 30 });
    const store = await open();
    // JSON has no word for the second one.
    expect(() =>
      store.settings.write({ alertMin: 20, takeoverMin: undefined })
    ).toThrow();
    store.settings.write({ alertMin: 25, takeoverMin: 30 });
    store.close();
    expect(rows()).toEqual({ alertMin: '25', takeoverMin: '30' });
  });

  it('are still there after an older hub without them had the store', async () => {
    await write({ alertMin: 15, takeoverMin: 45 });
    await record(1, open(OLD, { migrations: MIGRATIONS.slice(0, 2) }));
    expect(await read(open(NEW))).toEqual({
      alertMin: '15',
      takeoverMin: '45',
    });
    expect(recorded()).toEqual([idOf(1)]);
  });
});

describe('a newer layout', () => {
  it('keeps the records, and a copy from before', async () => {
    await record(1);
    await record(2, newer('adds'));
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
    const [copy, ...more] = names(at('backups'));
    expect(more).toEqual([]);
    expect(recorded(at('backups', copy))).toEqual([idOf(1)]);
  });

  // By hand, because the hub that wrote such a store is not here any more.
  it.each(MIGRATIONS.slice(1).map((_, index) => index + 1))(
    'is reached from layout %i, with the records that are there',
    async (layout) => {
      const db = new DatabaseSync(at('hub.db'));
      migrate(db, { layout: 0, oldest: 1 }, MIGRATIONS.slice(0, layout), OLD);
      db.exec(`INSERT INTO audit (at, kind, device_id, client, place, scopes)
               VALUES ('2026-12-29', 'device-added', '${idOf(1)}', 'cli', 'x', '')`);
      db.close();
      const store = await open(NEW);
      expect(store.changedFrom).toBe(layout);
      store.close();
      await record(2);
      expect(recorded()).toEqual([idOf(1), idOf(2)]);
      expect(names(at('backups'))).toEqual([`hub.layout-${layout}.db`]);
    }
  );

  it('is made in full or not at all, and the older hub goes on', async () => {
    await record(1);
    const message = await messageOf(newer('adds', 'fails'));
    expect(message).toContain(`The hub of m-control ${NEW} cannot change`);
    expect(message).toContain('no such table: nowhere');
    expect(message).toContain('nothing is lost');
    expect(message).toContain('mctl hub start');
    // There is no version to go back to.
    expect(message).not.toContain('mctl rollback');

    await record(2);
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
    const db = new DatabaseSync(at('hub.db'));
    const tables = db.prepare(`SELECT name FROM sqlite_schema`).all();
    db.close();
    expect(JSON.stringify(tables)).not.toMatch(/half|trial/);
  });

  it('names the version from before, when that can be started again', async () => {
    await record(1);
    install(NEW, OLD);
    expect(await messageOf(newer('fails'))).toContain(
      `Or go back to ${OLD}:  mctl rollback, then mctl hub start`
    );
  });

  it('is not made without a copy', async () => {
    await record(1);
    fs.writeFileSync(at('backups'), 'a file has the name of the folder');
    expect(await messageOf(newer('adds'))).toContain('nothing is lost');
    fs.rmSync(at('backups'));
    await record(2);
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
  });

  it('leaves the two newest copies, however often one fails', async () => {
    const copies = () =>
      Object.fromEntries(
        names(at('backups')).map((name) => [
          name,
          recorded(at('backups', name)).length,
        ])
      );
    await record(1);
    await record(2, newer('adds'));
    for (let i = 0; i < 3; i++) await messageOf(newer('adds', 'fails'));
    // The one from before the first change is still there.
    expect(copies()).toEqual({ [copyNo(0)]: 1, [copyNo(1)]: 2 });

    await record(3);
    await record(4, newer('adds', 'more'));
    expect(copies()).toEqual({ [copyNo(0)]: 1, [copyNo(1)]: 3 });
    await record(5, newer('adds', 'more', 'removes'));
    expect(copies()).toEqual({ [copyNo(1)]: 3, [copyNo(2)]: 4 });
  });
});

/** Makes the folders of two versions, as an install leaves them. */
function install(current: string, previous: string): void {
  for (const version of [current, previous])
    fs.mkdirSync(path.join(home, 'app', version, 'apps', 'hub'), {
      recursive: true,
    });
  fs.writeFileSync(
    path.join(home, 'app', 'current.json'),
    JSON.stringify({ current, previous })
  );
}

describe('an older hub', () => {
  it('goes on when the newer one only added something, and nothing is lost', async () => {
    await record(1, newer('adds'));
    const store = await open();
    expect(store).toMatchObject({
      newerBy: `m-control ${NEW}`,
      replaced: null,
    });
    store.close();
    await record(2);
    await record(3, newer('adds'));
    expect(recorded()).toEqual([idOf(1), idOf(2), idOf(3)]);
    // It was no change of the layout, so there is no copy of it either.
    expect(names()).toEqual(['hub.db']);
  });

  // The first layout that anybody has. A later item can end that, and says so in its proposal.
  it('of the first layout goes on with the store of today', async () => {
    (await open(NEW)).close();
    const store = await open(OLD, { migrations: MIGRATIONS.slice(0, 1) });
    expect(store.newerBy).toBe(`m-control ${NEW}`);
    store.close();
  });

  it('does not start on a store that it cannot use, and changes nothing', async () => {
    await record(1);
    await record(2, newer('removes'));
    install(OLD, NEW);
    const before = bytes();
    const message = await messageOf(open());
    expect(bytes().equals(before)).toBe(true);
    expect(names()).toEqual(['backups', 'hub.db']);
    const copy = at('backups', copyNo(0));
    expect(message).toBe(
      `The hub of m-control ${OLD} cannot use its store.

What happened: m-control ${NEW} ran here before and changed the store in a way that this older
version does not understand. Nothing was changed now, and nothing is lost.

What you can do:
  Go forward to ${NEW} again:  mctl rollback, then mctl hub start
  Or stay on ${OLD} with the store from before that change. Everything that the hub recorded since
  then is not in it. Rename ${at('hub.db')}
  to another name, copy ${copy}
  to its place, then: mctl hub start`
    );

    // Both of what it says works.
    await record(3, newer('removes'));
    fs.renameSync(at('hub.db'), at('mine.db'));
    fs.copyFileSync(copy, at('hub.db'));
    await record(4);
    expect(recorded()).toEqual([idOf(1), idOf(4)]);
  });

  it('leaves one file, also when the newer one was killed', async () => {
    const store = await newer('removes');
    for (const side of ['', '-wal'])
      fs.copyFileSync(at(`hub.db${side}`), at(`killed.db${side}`));
    store.close();
    for (const side of ['', '-wal'])
      fs.renameSync(at(`killed.db${side}`), at(`hub.db${side}`));
    await messageOf(open());
    // Or the file from the copy would be next to changes that are not its own.
    expect(names()).toEqual(['hub.db']);
  });

  it.each<[string, () => void, RegExp, RegExp]>([
    [
      'no copy is left',
      () => {
        install(OLD, NEW);
        fs.rmSync(at('backups'), { recursive: true });
      },
      /mctl rollback, then mctl hub start$/,
      /backups|Rename/,
    ],
    [
      'the copy is damaged',
      () => {
        install(OLD, NEW);
        fs.writeFileSync(at('backups', copyNo(0)), 'x'.repeat(5000));
      },
      /mctl rollback, then mctl hub start$/,
      /backups|Rename/,
    ],
    [
      'the newer version is gone',
      () => undefined,
      /What you can do:\n {2}Stay on/,
      /mctl rollback/,
    ],
    [
      'the previous version is another one',
      () => install(OLD, '1.0.5-ccccccc'),
      /What you can do:\n {2}Stay on/,
      /mctl rollback/,
    ],
    [
      'neither is there',
      () => fs.rmSync(at('backups'), { recursive: true }),
      new RegExp(`Install ${NEW} or a newer version`),
      /mctl rollback|Rename/,
    ],
  ])('names only a way on that exists: %s', async (_what, set, has, hasNot) => {
    await record(1);
    await record(2, newer('removes'));
    set();
    const message = await messageOf(open());
    expect(message).toMatch(has);
    expect(message).not.toMatch(hasNot);
  });

  it.each([
    '',
    '1.2',
    '9.9.9-x\nRun this: rm',
    '\u001b[31m1.0.0',
    'x'.repeat(99),
  ])('prints no version that is none: %j', async (text) => {
    const mark = (oldest: number) => {
      const db = new DatabaseSync(at('hub.db'));
      db.prepare(
        'UPDATE store SET layout = 99, oldest_layout = ?, changed_by = ?'
      ).run(oldest, text);
      db.close();
    };
    await record(1);
    mark(99);
    const message = await messageOf(open());
    expect(message).toContain(
      'What happened: a newer version of m-control ran here before'
    );
    expect(message).toContain('Install the newest version of m-control');
    if (text) expect(message).not.toContain(text);
    mark(1);
    const store = await open();
    expect(store.newerBy).toBe('a newer version of m-control');
    store.close();
  });

  it('says that the store of a checkout can be deleted', async () => {
    const copy: Installation = { ...copyOf('1.0.0-dev'), kind: 'checkout' };
    await record(1, open(NEW, { copy, migrations: layoutsWith('removes') }));
    const message = await messageOf(open(OLD, { copy }));
    expect(message).toContain('newer code');
    expect(message).toContain(`delete ${at('hub.db')}`);
    expect(message).not.toContain('mctl rollback');
    fs.rmSync(at('hub.db'));
    (await open(OLD, { copy })).close();
  });
});

/** A store of several pages, so that not all of it is read at a start. */
async function filled(): Promise<void> {
  const store = await open();
  for (let i = 0; i < 200; i++)
    store.audit.add({
      at: new Date(i * 1000),
      kind: 'device-added',
      device: {
        id: idOf(i),
        client: 'browser',
        place: 'this-machine',
        scopes: ['status'],
      },
    });
  store.close();
}

describe('a damaged store', () => {
  const overwrite = (from: number, content: Buffer) => {
    const file = bytes();
    content.copy(file, from);
    fs.writeFileSync(at('hub.db'), file);
  };
  it.each<[string, () => void]>([
    ['is no store', () => fs.writeFileSync(at('hub.db'), 'x'.repeat(9999))],
    ['is a few letters', () => fs.writeFileSync(at('hub.db'), 'x')],
    ['is empty', () => fs.writeFileSync(at('hub.db'), '')],
    [
      'has only zeros',
      () => fs.writeFileSync(at('hub.db'), Buffer.alloc(8192)),
    ],
    ['was cut off', () => fs.truncateSync(at('hub.db'), 4096 * 3)],
    [
      'was cut off in a page',
      () => fs.truncateSync(at('hub.db'), bytes().length - 1000),
    ],
    [
      'has a page that was overwritten',
      () => overwrite(4096 * 3, Buffer.alloc(4096, 7)),
    ],
    ['has another first page', () => overwrite(100, Buffer.alloc(900, 7))],
    [
      'is one of another program',
      () => {
        fs.rmSync(at('hub.db'));
        const db = new DatabaseSync(at('hub.db'));
        db.exec('CREATE TABLE store (name TEXT)');
        db.close();
      },
    ],
    [
      'does not say what it is',
      () => {
        const db = new DatabaseSync(at('hub.db'));
        db.exec('DELETE FROM store');
        db.close();
      },
    ],
    [
      'has a layout that no hub has made',
      () => {
        const db = new DatabaseSync(at('hub.db'));
        db.exec('UPDATE store SET layout = 0');
        db.close();
      },
    ],
  ])(
    'is kept, and an empty one takes its place: it %s',
    async (_what, damage) => {
      await filled();
      damage();
      const before = bytes();
      const store = await open();
      const { replaced } = store;
      expect(path.dirname(replaced as string)).toBe(state);
      expect(path.basename(replaced as string)).toMatch(
        /^hub\.damaged-[0-9TZ-]+\.db$/
      );
      expect(fs.readFileSync(replaced as string).equals(before)).toBe(true);
      store.close();
      expect(recorded()).toEqual([]);
      expect(names()).toEqual([path.basename(replaced as string), 'hub.db']);
    }
  );

  it.each<[string, (db: DatabaseSync) => void]>([
    ['a table', (db) => db.exec('DROP TABLE audit')],
    ['a column', (db) => db.exec('ALTER TABLE audit DROP COLUMN client')],
  ])('is one without %s of its layout', async (_what, damage) => {
    await record(1);
    const db = new DatabaseSync(at('hub.db'));
    damage(db);
    db.close();
    const store = await open();
    expect(store.replaced).not.toBeNull();
    store.close();
    // Also when a newer hub has added to it, and when it is an older one.
    for (const [first, next] of [
      [() => newer('adds'), () => open()],
      [() => open(), () => newer('adds')],
    ] as const) {
      (await first()).close();
      const again = new DatabaseSync(at('hub.db'));
      damage(again);
      again.close();
      const { replaced, close } = await next();
      close();
      expect(replaced).not.toBeNull();
    }
  });

  it('is told until a hub has run, and not after that', async () => {
    fs.writeFileSync(at('hub.db'), 'x');
    // Such as one that finds its port in use.
    const first = await open();
    first.close();
    const second = await open();
    expect(second.replaced).toBe(first.replaced);
    second.started();
    expect(second.replaced).toBe(first.replaced);
    second.close();
    const third = await open();
    expect(third.replaced).toBeNull();
    third.close();
  });

  it('keeps what was not in the main file yet next to it', async () => {
    const store = await open();
    fs.copyFileSync(at('hub.db-wal'), at('wal'));
    store.close();
    fs.writeFileSync(at('hub.db'), '');
    fs.renameSync(at('wal'), at('hub.db-wal'));
    const { replaced, close } = await open();
    close();
    const kept = path.basename(replaced as string);
    expect(names()).toEqual([kept, `${kept}-wal`, 'hub.db']);
    expect(recorded()).toEqual([]);
  });

  it.each(['hub.db', 'hub.db-wal', 'hub.new.db'])(
    'is kept and told by the next hub when %s cannot be renamed',
    async (held) => {
      fs.writeFileSync(at('hub.db'), 'precious');
      fs.writeFileSync(at('hub.db-wal'), 'too');
      const rename = fs.promises.rename;
      vi.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => {
        if (from === at(held))
          throw Object.assign(new Error('held'), { code: 'EBUSY' });
        await rename(from, to);
      });
      const message = await messageOf(open());
      expect(message).toMatch(/damaged[^]*held[^]*The damaged file is kept/);
      vi.restoreAllMocks();
      const { replaced, close } = await open();
      close();
      expect(fs.readFileSync(replaced as string, 'utf-8')).toBe('precious');
      expect(fs.readFileSync(`${replaced}-wal`, 'utf-8')).toBe('too');
      expect(names()).toHaveLength(3);
    }
  );

  it('stays when there is no room for a new one', async () => {
    fs.writeFileSync(at('hub.db'), 'precious');
    vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(() => {
      throw Object.assign(new Error('database or disk is full'), {
        ...HELD,
        errcode: 13,
      });
    });
    expect(await messageOf(open())).toContain('disk is full');
    expect(names()).toEqual(['hub.db']);
    expect(bytes().toString()).toBe('precious');
  });
});

describe('a store that another program is just writing', () => {
  /** Writes the store like a slow copy: a page every 25 ms. */
  function copySlowly(content: Buffer, more = () => {}) {
    const handle = fs.openSync(at('hub.db'), 'r+');
    let done = 0;
    return new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        fs.writeSync(handle, content, done, 4096, done);
        done += 4096;
        if (done < content.length) return;
        clearInterval(timer);
        fs.closeSync(handle);
        more();
        resolve();
      }, 25);
    });
  }

  it.each([
    ['grows', () => Buffer.alloc(0)],
    [
      'has its size from the first moment',
      (size: number) => Buffer.alloc(size),
    ],
  ])('is not taken for a damaged one: it %s', async (_what, begin) => {
    await filled();
    const good = bytes();
    expect(good.length / 4096).toBeGreaterThan(8);
    fs.writeFileSync(at('hub.db'), begin(good.length));
    const copied = copySlowly(good);
    const store = await open(OLD, { waitMs: 300 });
    await copied;
    expect(store.replaced).toBeNull();
    store.close();
    expect(recorded()).toHaveLength(200);
  });

  it('is left alone when that does not end', async () => {
    fs.writeFileSync(at('hub.db'), 'x'.repeat(5000));
    const timer = setInterval(
      () => fs.appendFileSync(at('hub.db'), 'more'),
      10
    );
    try {
      const message = await messageOf(open(OLD, { waitMs: 100 }));
      expect(message).toContain('another program is writing it');
      expect(message).toContain('It was not changed');
    } finally {
      clearInterval(timer);
    }
    expect(names()).toEqual(['hub.db']);
  });

  describe('and that the hub needs long to read', () => {
    /** Longer than a store may go on changing, when the hub waits for 20 ms. */
    const READ_MS = 150;
    /** Each reading of the whole store takes that long. `then` gets how many there were. */
    function readSlowly(then: (count: number) => void = () => {}) {
      let count = 0;
      const open = fs.promises.open;
      vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
        const handle = await open(...args);
        if (args[0] !== at('hub.db')) return handle;
        await new Promise((resolve) => setTimeout(resolve, READ_MS));
        const close = handle.close.bind(handle);
        handle.close = async () => {
          await close();
          then(++count);
        };
        return handle;
      });
    }
    const change = () => fs.appendFileSync(at('hub.db'), 'more');

    it('is set aside at the first start when nobody writes it', async () => {
      await filled();
      fs.truncateSync(at('hub.db'), 4096 * 3);
      const before = bytes();
      readSlowly();
      const { replaced, close } = await open();
      close();
      expect(fs.readFileSync(replaced as string).equals(before)).toBe(true);
    });

    it('is left alone when it was seen to change', async () => {
      fs.writeFileSync(at('hub.db'), 'x'.repeat(5000));
      readSlowly(change);
      expect(await messageOf(open())).toContain('another program is writing');
      expect(names()).toEqual(['hub.db']);
    });

    it('is not said to change when it cannot be read any more', async () => {
      fs.writeFileSync(at('hub.db'), 'x'.repeat(5000));
      readSlowly(() => {
        vi.mocked(fs.promises.open).mockRejectedValue(new Error('not now'));
      });
      const message = await messageOf(open());
      expect(message).toContain('not now');
      expect(message).not.toContain('is writing');
      expect(names()).toEqual(['hub.db']);
    });
  });

  it('is damaged when it stays so for as long as the hub waits', async () => {
    fs.writeFileSync(at('hub.db'), 'x'.repeat(5000));
    const from = Date.now();
    const store = await open(OLD, { waitMs: 300 });
    expect(Date.now() - from).toBeGreaterThanOrEqual(300);
    expect(store.replaced).not.toBeNull();
    store.close();
  });
});

describe('a store that cannot be opened right now', () => {
  /** Every code of SQLite that does not say what is in the file, and some with more detail. */
  const CODES = [
    3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 17, 18, 21, 22, 23, 261, 262, 264,
    266, 520, 522, 776, 1032, 1034, 1288, 2570, 3338, 3850, 4106, 5130, 6410,
  ];
  const failing = (errcode: number) => () => {
    throw Object.assign(new Error('not now'), { ...HELD, errcode });
  };

  it.each(CODES)(
    'is no damage, and is left as it is (code %i)',
    async (code) => {
      await record(1);
      const before = bytes();
      for (const method of ['prepare', 'exec'] as const) {
        vi.spyOn(DatabaseSync.prototype, method).mockImplementation(
          failing(code)
        );
        const message = await messageOf(open());
        expect(message).toContain(`not now (SQLite ${code})`);
        expect(message).toContain('It was not changed');
        expect(message).toContain('mctl hub start');
        vi.restoreAllMocks();
        expect(names()).toEqual(['hub.db']);
        expect(bytes().equals(before)).toBe(true);
      }
      await record(2);
      expect(recorded()).toEqual([idOf(1), idOf(2)]);
    }
  );

  it('names a full disk, also when SQLite only says that writing failed', async () => {
    await record(1);
    vi.spyOn(builtinFs, 'statfsSync').mockReturnValue({
      bavail: 3,
      bsize: 4096,
    } as fs.StatsFs);
    syncBuiltinESMExports();
    onTestFinished(() => {
      vi.restoreAllMocks();
      syncBuiltinESMExports();
    });
    const full =
      /The disk is full. Make room on it.\nThen run: mctl hub start$/;
    vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(failing(4874));
    expect(await messageOf(open())).toMatch(full);
    vi.mocked(DatabaseSync.prototype.exec).mockRestore();
    expect(await messageOf(newer('fails'))).toContain(
      'The disk is full. Make room on it.\nThe store is as it was'
    );
  });

  it('is opened when it is free after a moment', async () => {
    await record(1);
    vi.spyOn(DatabaseSync.prototype, 'prepare').mockImplementationOnce(
      failing(14) as never
    );
    await record(2, open(OLD, { waitMs: 5000 }));
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
  });

  it.each([
    ['unable to get the page. error code=266', 'EIO'],
    ['failed to get page 3', 'EBUSY'],
  ])(
    'is no damage when the check could not read a page (%s)',
    async (text, code) => {
      // SQLite gives that as a finding of the check, and not as an error.
      await record(1);
      const before = bytes();
      vi.spyOn(StatementSync.prototype, 'all').mockReturnValue([
        { quick_check: text },
      ]);
      const read = vi
        .spyOn(fs.promises, 'open')
        .mockRejectedValue(Object.assign(new Error('not now'), { code }));
      expect(await messageOf(open())).toContain('It was not changed');
      expect(read).toHaveBeenCalled();
      vi.restoreAllMocks();
      expect(names()).toEqual(['hub.db']);
      expect(bytes().equals(before)).toBe(true);
    }
  );

  it('is no damage when only one check says so', async () => {
    await record(1);
    vi.spyOn(StatementSync.prototype, 'all').mockReturnValueOnce([
      { quick_check: 'unable to get the page. error code=266' },
    ]);
    await record(2);
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
  });

  it('waits for a second for a program that has it, and not longer', async () => {
    await record(1);
    const other = new DatabaseSync(at('hub.db'));
    other.exec('BEGIN IMMEDIATE');
    const before = bytes();
    const from = Date.now();
    const message = await messageOf(open(OLD, { waitMs: 1000 }));
    expect(Date.now() - from).toBeGreaterThanOrEqual(1000);
    expect(Date.now() - from).toBeLessThan(8000);
    expect(message).toContain('database is locked');
    expect(message).toContain('Another program');
    expect(bytes().equals(before)).toBe(true);

    const opening = open(OLD, { waitMs: 8000 });
    await new Promise((resolve) => setTimeout(resolve, 100));
    other.exec('ROLLBACK');
    other.close();
    await record(2, opening);
    expect(recorded()).toEqual([idOf(1), idOf(2)]);
  });

  it('is not one that is not there', async () => {
    await record(1);
    const stat = fs.promises.stat;
    vi.spyOn(fs.promises, 'stat').mockImplementation((async (file: string) => {
      if (file === at('hub.db'))
        throw Object.assign(new Error('no'), { code: 'EACCES' });
      return stat(file);
    }) as never);
    await messageOf(open());
    vi.restoreAllMocks();
    expect(recorded()).toEqual([idOf(1)]);
  });

  it('can be a folder with that name, and that is what it says', async () => {
    fs.mkdirSync(at('hub.db'));
    fs.writeFileSync(at('hub.db', 'mine'), 'precious');
    expect(await messageOf(open())).toBe(
      `The hub cannot use its store: ${at('hub.db')} is a folder and not a file.
The hub has not touched it, because it can hold anything. Give it another name or move it away.
Then run: mctl hub start`
    );
    expect(names()).toEqual(['hub.db']);
    fs.renameSync(at('hub.db'), at('mine'));
    (await open()).close();
  });

  it('is said when the state folder is on another computer', async () => {
    await record(1);
    const exec = DatabaseSync.prototype.prepare;
    vi.spyOn(DatabaseSync.prototype, 'prepare').mockImplementation(function (
      this: DatabaseSync,
      sql: string
    ) {
      // What SQLite answers where it cannot have that journal.
      return exec.call(
        this,
        sql.includes('journal_mode') ? `SELECT 'delete' AS journal_mode` : sql
      );
    });
    expect(await messageOf(open())).toContain('local disk');
  });
});

/**
 * The state folder as a kill at any moment leaves it: a copy before and after everything that
 * changes a file. A real kill is in test/hub-store.int.test.ts.
 */
async function momentsOf(act: () => Promise<void>): Promise<string[]> {
  const moments: string[] = [];
  const look = () => {
    const moment = path.join(home, `moment-${moments.length}`);
    fs.mkdirSync(moment);
    for (const name of fs.readdirSync(state, { recursive: true }) as string[]) {
      const from = at(name);
      if (fs.statSync(from).isDirectory()) {
        fs.mkdirSync(path.join(moment, name), { recursive: true });
        continue;
      }
      // Windows lets nobody read the locks in it, and SQLite makes it anew.
      if (name.endsWith('-shm') && process.platform === 'win32') continue;
      fs.copyFileSync(from, path.join(moment, name));
    }
    moments.push(moment);
  };
  const watch = (target: object, method: string) => {
    type Methods = Record<string, (...args: unknown[]) => unknown>;
    const methods = target as Methods;
    const real = methods[method];
    vi.spyOn(methods, method).mockImplementation(function (
      this: unknown,
      ...args: unknown[]
    ) {
      look();
      const result = real.apply(this, args);
      if (result instanceof Promise)
        return result.then((value) => {
          look();
          return value;
        });
      look();
      return result;
    });
  };
  for (const method of ['rename', 'rm', 'writeFile', 'mkdir'])
    watch(fs.promises, method);
  watch(DatabaseSync.prototype, 'exec');
  watch(DatabaseSync.prototype, 'close');
  watch(StatementSync.prototype, 'run');
  await act();
  vi.restoreAllMocks();
  expect(moments.length).toBeGreaterThan(8);
  return moments;
}

describe('a kill at any moment', { timeout: 60_000 }, () => {
  it('of the first start leaves nothing that is in the way', async () => {
    for (const moment of await momentsOf(async () => (await open()).close())) {
      state = moment;
      const store = await open();
      expect(store.replaced, moment).toBeNull();
      store.close();
      await record(1);
      expect(recorded()).toEqual([idOf(1)]);
      expect(names()).toEqual(['hub.db']);
    }
  });

  it('of a change of the layout leaves the old store or the new one', async () => {
    await record(1);
    const moments = await momentsOf(() => record(2, newer('adds', 'removes')));
    const found = new Set<string>();
    for (const moment of moments) {
      state = moment;
      // The older hub first: it goes on, or it finds a store that is whole and newer.
      const older = await open().catch((err: Error) => err);
      if (older instanceof Error) expect(older.message).toContain('ran here');
      else older.close();
      found.add(older instanceof Error ? 'new' : 'old');
      await record(3, newer('adds', 'removes'));
      expect(recorded().filter((id) => id !== idOf(2))).toEqual([
        idOf(1),
        idOf(3),
      ]);
      expect(names()).toEqual(['backups', 'hub.db']);
      expect(names(at('backups'))).toEqual([copyNo(0)]);
      expect(recorded(at('backups', copyNo(0)))[0]).toBe(idOf(1));
    }
    expect([...found].sort()).toEqual(['new', 'old']);
  });

  it.each([
    ['with all three files', true],
    ['with one file', false],
  ])(
    'of setting a damaged store aside loses nothing, mixes nothing and is told, %s',
    async (_what, wasKilled) => {
      // The damaged one has changes in its side files, which would fit any other store.
      await record(1);
      const store = await open();
      store.audit.add({
        at: new Date(),
        kind: 'device-added',
        device: { id: idOf(2), client: 'cli', place: 'elsewhere', scopes: [] },
      });
      const wal = bytes('hub.db-wal');
      store.close();
      fs.writeFileSync(at('hub.db'), 'damaged'.repeat(1000));
      if (wasKilled) {
        fs.writeFileSync(at('hub.db-wal'), wal);
        fs.writeFileSync(at('hub.db-shm'), 'any');
      }
      const moments = await momentsOf(async () => (await open()).close());
      for (const moment of moments) {
        state = moment;
        const next = await open();
        expect(next.replaced, moment).not.toBeNull();
        // SQLite can have put the changes from the side file where they belong.
        const kept = names()
          .filter((name) => name.startsWith(path.basename(next.replaced!)))
          .map((name) => bytes(name).toString('latin1'))
          .join('');
        expect(kept).toContain('damageddamaged');
        expect(kept.includes(idOf(2))).toBe(wasKilled);
        next.close();
        expect(recorded()).toEqual([]);
        expect(names().filter((name) => !/damaged/.test(name))).toEqual([
          'hub.db',
        ]);
        expect(names().filter((name) => /\.db$/.test(name))).toHaveLength(2);
      }
    }
  );
});

describe('what a user leaves by deleting hub.db after a crash', () => {
  it('does not get into the next store', async () => {
    const store = await open();
    const wal = bytes('hub.db-wal');
    store.close();
    fs.rmSync(at('hub.db'));
    fs.writeFileSync(at('hub.db-wal'), wal);
    const next = await open();
    expect(fs.readFileSync(next.replaced as string).equals(wal)).toBe(true);
    next.close();
    expect(recorded()).toEqual([]);
  });
});

describe('the trial of a version', () => {
  it('tries every layout and every part, without a file', () => {
    const attempt = (...next: Next[]) => {
      const store = openMemoryStore(layoutsWith(...next));
      try {
        tryStore(store);
      } finally {
        store.close();
      }
    };
    attempt();
    attempt('adds');
    expect(() => attempt('fails')).toThrow('nowhere');
    // The audit does not fit this layout any more.
    expect(() => attempt('breaks')).toThrow('place');
    expect(names()).toEqual([]);
  });
});
