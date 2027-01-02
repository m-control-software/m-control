import realFs from 'fs';
import * as fs from 'fs';
import { syncBuiltinESMExports } from 'module';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type ForeignFile,
  readForeign,
  replaceForeign,
} from '../src/foreign-file';

/** A file of somebody else: what is refused, and that it is the old one or the new one whatever goes wrong. */

const WINDOWS = process.platform === 'win32';
const OLD = '{ "token": "secret" }\r\n';
const NEW = '{ "token": "secret", "more": 1 }\r\n';
const STAMP = String.raw`\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z`;
const BACKUP = new RegExp(`^settings\\.json\\.m-control-${STAMP}\\.bak$`);

let dir: string;
let file: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreign file-'));
  file = path.join(dir, 'settings.json');
  fs.writeFileSync(file, OLD);
});
afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
});

const text = (name = file) => fs.readFileSync(name, 'utf-8');
const names = () => fs.readdirSync(dir).sort();
const backups = () => names().filter((name) => BACKUP.test(name));
function read(): ForeignFile {
  const found = readForeign(file);
  if (typeof found === 'string') throw new Error(found);
  return found;
}
const modeOf = (name: string) => fs.statSync(path.join(dir, name)).mode & 0o777;

describe('a file that is read', () => {
  it('is given with every sign of it, also a mark at its start', () => {
    fs.writeFileSync(file, '\uFEFF{"a":"ł"}');
    expect(read().text).toBe('\uFEFF{"a":"ł"}');
  });

  it('may not be there, when its folder is', () => {
    fs.rmSync(file);
    expect(read()).toMatchObject({ text: null, bytes: null });
    expect(readForeign(path.join(dir, 'no', 'x.json'))).toBe('no-folder');
    expect(readForeign(path.join(file, 'x.json'))).not.toHaveProperty('text');
  });

  it.each([
    ['a folder', 'no-file', () => fs.mkdirSync(file)],
    [
      'more than a megabyte',
      'too-large',
      () => fs.writeFileSync(file, 'x'.repeat(1024 * 1024 + 1)),
    ],
    [
      'text of another kind, as PowerShell writes it',
      'no-text',
      () => fs.writeFileSync(file, '\uFEFF{}', 'utf16le'),
    ],
    [
      'a byte that would be lost',
      'no-text',
      () => fs.writeFileSync(file, Buffer.from([0x22, 0xff, 0x22])),
    ],
    [
      'a second name of a file',
      'link',
      () => {
        fs.writeFileSync(path.join(dir, 'own.json'), OLD);
        fs.linkSync(path.join(dir, 'own.json'), file);
      },
    ],
  ])('is not one that is %s', (_, why, make) => {
    fs.rmSync(file);
    make();
    expect(readForeign(file)).toBe(why);
  });

  it.skipIf(WINDOWS).each(['own.json', 'nowhere.json'])(
    'is not a link to %s',
    (target) => {
      fs.rmSync(file);
      fs.writeFileSync(path.join(dir, 'own.json'), OLD);
      fs.symlinkSync(path.join(dir, target), file);
      expect(readForeign(file)).toBe('link');
    }
  );

  it('can be in a folder that is a link', async () => {
    const link = `${dir}-link`;
    fs.symlinkSync(dir, link, 'junction');
    try {
      const found = readForeign(path.join(link, 'settings.json'));
      if (typeof found === 'string') throw new Error(found);
      expect(await replaceForeign(found, NEW)).toMatchObject({ is: 'written' });
      expect(text()).toBe(NEW);
      expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    } finally {
      fs.unlinkSync(link);
    }
  });
});

describe('a file that is replaced', () => {
  it('has the new text, and a copy of before is next to it', async () => {
    const written = await replaceForeign(read(), NEW);
    expect(text()).toBe(NEW);
    const [backup, ...more] = backups();
    expect(written).toEqual({ is: 'written', backup, isTooMany: false });
    expect(more).toEqual([]);
    expect(text(path.join(dir, backup))).toBe(OLD);
    expect(names()).toEqual(['settings.json', backup]);
  });

  it('is made when there was none, for this user alone, and without a copy', async () => {
    fs.rmSync(file);
    expect(await replaceForeign(read(), NEW)).toEqual({
      is: 'written',
      backup: null,
      isTooMany: false,
    });
    expect(names()).toEqual(['settings.json']);
    expect(text()).toBe(NEW);
    if (!WINDOWS) expect(modeOf('settings.json')).toBe(0o600);
  });

  it.skipIf(WINDOWS).each([0o600, 0o644, 0o660])(
    'keeps its rights, and gives them to the copy: %o',
    async (mode) => {
      fs.chmodSync(file, mode);
      await replaceForeign(read(), NEW);
      expect(modeOf('settings.json')).toBe(mode);
      expect(modeOf(backups()[0])).toBe(mode);
    }
  );

  it.runIf(!WINDOWS && process.getuid?.() === 0)(
    'keeps its owner, also when root does it',
    async () => {
      fs.chownSync(file, 1234, 2345);
      await replaceForeign(read(), NEW);
      for (const name of names())
        expect(fs.statSync(path.join(dir, name))).toMatchObject({
          uid: 1234,
          gid: 2345,
        });
    }
  );

  it('is left alone when nobody may write to it', async () => {
    fs.chmodSync(file, 0o444);
    expect(await replaceForeign(read(), NEW)).toEqual({ is: 'protected' });
    expect(names()).toEqual(['settings.json']);
    expect(text()).toBe(OLD);
    fs.chmodSync(file, 0o644);
  });

  it.each([
    ['another text', () => fs.writeFileSync(file, '{"theirs":1}')],
    ['none', () => fs.rmSync(file)],
    [
      'another file with the same text, which is a link',
      () => {
        if (WINDOWS) return fs.rmSync(file);
        fs.renameSync(file, path.join(dir, 'moved'));
        fs.symlinkSync(path.join(dir, 'moved'), file);
      },
    ],
  ])('is left as somebody else has made it: %s', async (_, change) => {
    const was = read();
    change();
    const before = names();
    expect(await replaceForeign(was, NEW)).toEqual({ is: 'changed' });
    expect(names()).toEqual(before);
    if (fs.existsSync(file)) expect(text()).not.toBe(NEW);
  });

  it('is left as it is when one has come up meanwhile', async () => {
    fs.rmSync(file);
    const was = read();
    fs.writeFileSync(file, '{"theirs":1}');
    expect(await replaceForeign(was, NEW)).toEqual({ is: 'changed' });
    expect(text()).toBe('{"theirs":1}');
    expect(names()).toEqual(['settings.json']);
  });
});

describe('the copies', () => {
  const named = (stamp: string) => `settings.json.m-control-${stamp}.bak`;
  const at = (day: string) => named(`2026-12-${day}T08-00-00-000Z`);
  const put = (name: string, content = name) =>
    fs.writeFileSync(path.join(dir, name), content);

  it('are three at most, and the oldest goes', async () => {
    for (const day of ['04', '01', '03', '02']) put(at(day));
    await replaceForeign(read(), NEW);
    expect(backups()).toEqual([at('03'), at('04'), expect.anything()]);
  });

  it('have the newest also when the clock was set back', async () => {
    for (const day of ['01', '02', '03']) put(at(day));
    vi.useFakeTimers({ now: Date.parse('2020-01-01T00:00:00Z') });
    await replaceForeign(read(), NEW);
    expect(backups()).toEqual([
      named('2020-01-01T00-00-00-000Z'),
      at('02'),
      at('03'),
    ]);
  });

  it('never are files that only look like them', async () => {
    const others = [
      'settings.json.agent-status.bak',
      'settings.json.m-control-mine.bak',
      `${at('01')}.txt`,
      `my-${at('01')}`,
      at('01').replace('settings', 'settings.local'),
      'settings.json.bak',
    ];
    for (const name of others) put(name);
    fs.mkdirSync(path.join(dir, at('02')));
    for (const day of ['03', '04', '05']) put(at(day));
    await replaceForeign(read(), NEW);
    expect(names()).toEqual(expect.arrayContaining([...others, at('02')]));
    expect(names()).not.toContain(at('03'));
  });

  it('do not get in the way of one of the same moment', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-01T08:00:00Z') });
    put(at('01'), 'of somebody else');
    expect(await replaceForeign(read(), NEW)).toEqual({
      is: 'no-backup',
      code: 'EEXIST',
    });
    expect(text()).toBe(OLD);
    expect(text(path.join(dir, at('01')))).toBe('of somebody else');
  });

  it('take away what a run has left that was ended, and not that of one that runs', async () => {
    const left = at('01').replace('.bak', '.tmp');
    const young = at('02').replace('.bak', '.tmp');
    put(left);
    put(young);
    const old = new Date(Date.now() - 61_000);
    fs.utimesSync(path.join(dir, left), old, old);
    await replaceForeign(read(), NEW);
    expect(names()).not.toContain(left);
    expect(names()).toContain(young);
  });
});

describe('whatever goes wrong', () => {
  const CALLS = [
    'lstatSync',
    'accessSync',
    'openSync',
    'writeFileSync',
    'fstatSync',
    'fchmodSync',
    'fsyncSync',
    'closeSync',
    'readFileSync',
    'renameSync',
    'readdirSync',
    'rmSync',
  ] as const;
  type Call = (typeof CALLS)[number];

  /** Runs `act` while the call number `n`, and as many after it as `times` says, ends with an error. */
  async function failing<T>(
    { n, times, code }: { n: number; times: number; code: string },
    act: () => Promise<T>
  ): Promise<{ result: T; failed: Call[]; calls: number }> {
    const real = Object.fromEntries(CALLS.map((name) => [name, realFs[name]]));
    const failed: Call[] = [];
    let calls = 0;
    for (const name of CALLS)
      Object.assign(realFs, {
        [name]: (...args: unknown[]) => {
          const isHit = calls >= n && calls < n + times;
          calls++;
          const run = real[name] as (...all: unknown[]) => unknown;
          if (!isHit) return run(...args);
          failed.push(name);
          // A disk that gets full has taken a part of it.
          if (name === 'writeFileSync')
            run(args[0], (args[1] as Buffer).subarray(0, 5));
          // Node gives the handle back all the same.
          if (name === 'closeSync') run(...args);
          throw Object.assign(new Error(`/home/you: ${code}`), { code });
        },
      });
    syncBuiltinESMExports();
    try {
      return { result: await act(), failed, calls };
    } finally {
      Object.assign(realFs, real);
      syncBuiltinESMExports();
    }
  }

  const reset = (isThere: boolean) => {
    for (const name of names()) fs.rmSync(path.join(dir, name));
    if (isThere) fs.writeFileSync(file, OLD);
  };
  const now = () => (fs.existsSync(file) ? text() : null);

  it.each([
    ['ENOSPC', true],
    ['EIO', true],
    ['ENOSPC', false],
  ])(
    'a single error, %s, leaves the old file or the new one, and says which',
    async (code, isThere) => {
      reset(isThere);
      const was = read();
      const { calls } = await failing({ n: 0, times: 0, code }, () =>
        replaceForeign(was, NEW)
      );
      expect(calls).toBeGreaterThan(10);
      for (let n = 0; n < calls; n++) {
        reset(isThere);
        const again = read();
        const { result, failed } = await failing({ n, times: 1, code }, () =>
          replaceForeign(again, NEW)
        );
        const where = `${failed[0]}, call ${n}`;
        const isNew = result.is === 'written' || result.is === 'not-kept';
        expect(now(), where).toBe(isNew ? NEW : isThere ? OLD : null);
        // Nothing is left of a change that did not happen.
        if (!isNew)
          expect(names(), where).toEqual(isThere ? ['settings.json'] : []);
        else if (isThere)
          expect(text(path.join(dir, backups()[0])), where).toBe(OLD);
        expect(JSON.stringify(result), where).not.toMatch(/home|secret/);
      }
    }
  );

  it('the end of the process at any call leaves the old file or the new one', async () => {
    const was = read();
    const { calls } = await failing({ n: 0, times: 0, code: '' }, () =>
      replaceForeign(was, NEW)
    );
    for (let n = 0; n < calls; n++) {
      reset(true);
      const again = read();
      // Nothing works after it, as if nobody was there any more.
      await failing({ n, times: Infinity, code: 'END' }, () =>
        replaceForeign(again, NEW)
      );
      expect([OLD, NEW]).toContain(now());
      if (now() === NEW) expect(text(path.join(dir, backups()[0]))).toBe(OLD);
      // And the next run is not in its way.
      await new Promise((resolve) => setTimeout(resolve, 2));
      expect(await replaceForeign(read(), NEW)).toMatchObject({
        is: 'written',
      });
    }
  });

  it.each(['EPERM', 'EBUSY', 'EACCES'])(
    'a program that has the file open for a moment, %s, is waited for',
    async (code) => {
      vi.spyOn(realFs, 'renameSync').mockImplementationOnce(() => {
        throw Object.assign(new Error('x'), { code });
      });
      syncBuiltinESMExports();
      try {
        expect(await replaceForeign(read(), NEW)).toMatchObject({
          is: 'written',
        });
        expect(realFs.renameSync).toHaveBeenCalledTimes(2);
      } finally {
        vi.restoreAllMocks();
        syncBuiltinESMExports();
      }
      expect(text()).toBe(NEW);
    }
  );

  it('a program that keeps the file open is not waited for without an end, and what it writes meanwhile stays', async () => {
    const rename = vi.spyOn(realFs, 'renameSync').mockImplementation(() => {
      throw Object.assign(new Error('x'), { code: 'EPERM' });
    });
    syncBuiltinESMExports();
    try {
      expect(await replaceForeign(read(), NEW)).toEqual({
        is: 'not-replaced',
        code: 'EPERM',
      });
      expect(names()).toEqual(['settings.json']);
      expect(text()).toBe(OLD);
      rename.mockClear();
      rename.mockImplementationOnce(() => {
        fs.writeFileSync(file, '{"theirs":1}');
        throw Object.assign(new Error('x'), { code: 'EPERM' });
      });
      expect(await replaceForeign(read(), NEW)).toEqual({ is: 'changed' });
      expect(rename).toHaveBeenCalledTimes(1);
    } finally {
      vi.restoreAllMocks();
      syncBuiltinESMExports();
    }
    expect(text()).toBe('{"theirs":1}');
  });

  it('says so when the file is another one right after it was written', async () => {
    const real = realFs.renameSync;
    vi.spyOn(realFs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      fs.writeFileSync(to, '{"theirs":1}');
    });
    syncBuiltinESMExports();
    try {
      const [is, backup] = ['not-kept', expect.stringMatching(BACKUP)];
      expect(await replaceForeign(read(), NEW)).toEqual({ is, backup });
    } finally {
      vi.restoreAllMocks();
      syncBuiltinESMExports();
    }
  });

  it('two at once do not lose the file or mix it', async () => {
    const [one, two] = [read(), read()];
    const results = await Promise.all([
      replaceForeign(one, NEW),
      replaceForeign(two, NEW + ' '),
    ]);
    const done = results.filter(({ is }) => is === 'written');
    expect(done).toHaveLength(1);
    expect([NEW, NEW + ' ']).toContain(text());
    expect(text(path.join(dir, backups()[0]))).toBe(OLD);
  });
});
