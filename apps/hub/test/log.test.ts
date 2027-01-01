import fs from 'fs';
import { syncBuiltinESMExports } from 'module';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MControlError } from '@m-control/core';
import { describeFault, openLog, placeOf } from '../src/adapters/log';

let state: string;
let file: string;
let older: string;

beforeEach(() => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub log-'));
  file = path.join(state, 'logs', 'hub.log');
  older = path.join(state, 'logs', 'hub.1.log');
});

afterEach(() => {
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

const lines = (from: string) =>
  fs
    .readFileSync(from, 'utf-8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));

describe('the log', () => {
  it('is one JSON object per line, with time, level and event', () => {
    const log = openLog(state);
    log.write('info', 'started', { port: 5 });
    log.write('error', 'fault', { at: ['a\nb'] });
    expect(lines(file)).toEqual([
      {
        time: expect.stringMatching(/^\d{4}-.*Z$/),
        level: 'info',
        event: 'started',
        port: 5,
      },
      {
        time: expect.any(String),
        level: 'error',
        event: 'fault',
        at: ['a\nb'],
      },
    ]);
  });

  it('goes on in the file of the hub before', () => {
    openLog(state).write('info', 'one');
    openLog(state).write('info', 'two');
    expect(lines(file).map((line) => line.event)).toEqual(['one', 'two']);
  });

  it('stays below its limit while somebody reads it, and loses no line', () => {
    const log = openLog(state, 2000);
    log.write('info', 'n', { n: 0 });
    // As an editor or `Get-Content -Wait` has it.
    const reader = fs.openSync(file, 'r');
    let n = 1;
    let turned = false;
    for (; n < 100; n++) {
      log.write('info', 'n', { n });
      expect(fs.statSync(file).size).toBeLessThanOrEqual(2000);
      if (fs.existsSync(older)) {
        turned = true;
        const both = [...lines(older), ...lines(file)].map((line) => line.n);
        const first = both[0];
        expect(both).toEqual(both.map((_, i) => first + i));
        expect(both.at(-1)).toBe(n);
      }
    }
    fs.closeSync(reader);
    expect(turned).toBe(true);
    expect(fs.statSync(older).size).toBeLessThanOrEqual(2000);
    expect(log.fault()).toBeNull();
  });

  it('keeps its limit when the older part cannot be written, and says so', () => {
    const log = openLog(state, 500);
    log.write('info', 'n');
    fs.mkdirSync(older);
    for (let n = 0; n < 50; n++) log.write('info', 'n', { n });
    expect(fs.statSync(file).size).toBeLessThanOrEqual(500);
    expect(lines(file)[0]).toMatchObject({ event: 'log-lost', level: 'warn' });
  });

  it('that cannot be written ends nothing, names the fault, and recovers', () => {
    fs.writeFileSync(path.join(state, 'logs'), 'a file');
    const log = openLog(state);
    log.write('info', 'lost');
    expect(log.fault()).toMatch(/^E[A-Z]+$/);
    fs.rmSync(path.join(state, 'logs'));
    log.write('info', 'back');
    expect(log.fault()).toBeNull();
    expect(lines(file).map((line) => line.event)).toEqual(['back']);
  });
});

describe('every line stays whole', () => {
  /** A disk that is full after `free` bytes: the last write gets only a part down. */
  function fullAfter(free: number): () => void {
    const write = fs.writeSync;
    const spy = vi.spyOn(fs, 'writeSync').mockImplementation(((
      handle: number,
      bytes: Buffer,
      from: number,
      length: number,
      at: number
    ) => {
      if (free <= 0) {
        throw Object.assign(new Error('full'), { code: 'ENOSPC' });
      }
      const part = Math.min(length, free);
      free -= part;
      return write(handle, bytes, from, part, at);
    }) as typeof fs.writeSync);
    syncBuiltinESMExports();
    return () => {
      spy.mockRestore();
      syncBuiltinESMExports();
    };
  }

  it('when a full disk has cut a write, and a shorter one follows', () => {
    const log = openLog(state);
    log.write('info', 'one');
    const again = fullAfter(150);
    try {
      log.write('info', 'long', { text: 'x'.repeat(300) });
      expect(log.fault()).toBe('ENOSPC');
    } finally {
      again();
    }
    // Nothing of it is left, also when the hub ends now.
    expect(lines(file).map((line) => line.event)).toEqual(['one']);
    log.write('info', 'two');
    expect(lines(file).map((line) => line.event)).toEqual(['one', 'two']);
    expect(log.fault()).toBeNull();
  });

  it('when a crash has cut the last line of the hub before', () => {
    openLog(state).write('info', 'one');
    fs.appendFileSync(file, '{"time":"2026-01-01T00:00:00.000Z","lev');
    openLog(state).write('info', 'two');
    expect(lines(file).map((line) => line.event)).toEqual(['one', 'two']);
  });

  it('when all there is was cut', () => {
    openLog(state).write('info', 'one');
    fs.writeFileSync(file, '{"time"');
    openLog(state).write('info', 'two');
    expect(lines(file).map((line) => line.event)).toEqual(['two']);
  });

  it('in the older part too, when there was no room for it', () => {
    const log = openLog(state, 500);
    log.write('info', 'one');
    const spy = vi.spyOn(fs, 'copyFileSync').mockImplementation((_from, to) => {
      fs.writeFileSync(to, '{"time":"20');
      throw Object.assign(new Error('full'), { code: 'ENOSPC' });
    });
    syncBuiltinESMExports();
    try {
      log.write('info', 'long', { text: 'x'.repeat(300) });
      log.write('info', 'long', { text: 'x'.repeat(300) });
    } finally {
      spy.mockRestore();
      syncBuiltinESMExports();
    }
    expect(fs.existsSync(older)).toBe(false);
    expect(lines(file)[0]).toMatchObject({ event: 'log-lost' });
  });
});

describe('a log that is deleted while the hub runs', () => {
  it('is made again by the next line, and says so', () => {
    const log = openLog(state);
    log.write('info', 'one');
    fs.rmSync(path.join(state, 'logs'), { recursive: true });
    log.write('info', 'two');
    expect(lines(file).map((line) => line.event)).toEqual(['log-gone', 'two']);
    expect(log.fault()).toBeNull();
  });

  it('is made again when somebody asks for its state', () => {
    const log = openLog(state);
    log.write('info', 'one');
    fs.rmSync(file);
    expect(log.fault()).toBeNull();
    expect(lines(file).map((line) => line.event)).toEqual(['log-gone']);
  });

  it('is a fault when it cannot be made again', () => {
    const log = openLog(state);
    log.write('info', 'one');
    fs.rmSync(path.join(state, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(state, 'logs'), 'a file');
    expect(log.fault()).toMatch(/^E[A-Z]+$/);
  });

  it('goes on in a new file that another program put there', () => {
    const log = openLog(state);
    log.write('info', 'one');
    fs.renameSync(file, `${file}.old`);
    fs.writeFileSync(file, '');
    log.write('info', 'two');
    expect(lines(file).at(-1)).toMatchObject({ event: 'two' });
  });
});

describe('a log that somebody empties while the hub runs', () => {
  it('goes on from its new end', () => {
    const log = openLog(state);
    log.write('info', 'one');
    fs.writeFileSync(file, '');
    log.write('info', 'two');
    expect(fs.readFileSync(file, 'utf-8')).not.toContain('\0');
    expect(lines(file).map((line) => line.event)).toEqual(['two']);
  });

  it('goes on behind the last whole line that was left', () => {
    const log = openLog(state);
    log.write('info', 'one');
    const { size } = fs.statSync(file);
    log.write('info', 'two');
    fs.truncateSync(file, size + 5);
    log.write('info', 'three');
    expect(lines(file).map((line) => line.event)).toEqual(['one', 'three']);
  });
});

describe('what the log has of a fault', () => {
  const MARK = 'MARKER';
  const error = (fields: object) => Object.assign(new Error('x'), fields);
  const stack = (...lines: string[]) => error({ stack: lines.join('\n') });
  const named = (name: string) => {
    const Named = { [name]: class extends Error {} }[name];
    return new Named('x');
  };

  it('is its kind, its code and where it was', () => {
    const {
      error: kind,
      code,
      at,
    } = describeFault(Object.assign(new TypeError('bad'), { code: 'ENOENT' }));
    expect([kind, code]).toEqual(['TypeError', 'ENOENT']);
    expect((at as string[])[0]).toMatch(/^test\/log\.test\.ts:\d+:\d+$/);
  });

  it.each([
    ['of the system', error({ code: 'ECONNRESET' }), 'ECONNRESET'],
    ['of Node', error({ code: 'ERR_INVALID_URL' }), 'ERR_INVALID_URL'],
    ['of our own', new MControlError('x', 'HUB_PORT'), 'HUB_PORT'],
  ])('has a code %s', (_what, err, code) => {
    expect(describeFault(err)).toMatchObject({ code });
  });

  const parsed = (() => {
    try {
      return JSON.parse(`{"${MARK}": ${MARK}`);
    } catch (err) {
      return err;
    }
  })();
  const own = path.resolve(__dirname, '..');
  const throwing = Object.defineProperties(new Error('x'), {
    code: {
      get: () => {
        throw new Error(MARK);
      },
    },
    stack: {
      get: () => {
        throw new Error(MARK);
      },
    },
    constructor: {
      get: () => {
        throw new Error(MARK);
      },
    },
  });

  it.each<[string, unknown]>([
    [
      'the message',
      new TypeError(`bad ${MARK}\n    at ${MARK} (${MARK}.js:1:1)`),
    ],
    ['a message of JSON.parse', parsed],
    ['a message that was changed', error({ message: MARK })],
    ['the code', error({ code: MARK })],
    ['a code that looks like one', error({ code: `E${MARK}` })],
    ['a code of Node with more', error({ code: `ERR_X ${MARK}` })],
    ['a code that is an object', error({ code: { [MARK]: 1 } })],
    ['the name', error({ name: MARK })],
    ['the name of the class', named(`${MARK} of a class`)],
    [
      'the name of the constructor',
      error({ constructor: { name: `/${MARK}` } }),
    ],
    ['a constructor that is none', error({ constructor: null })],
    ['a stack that is only text', stack(MARK)],
    ['a stack that is no text', error({ stack: { [MARK]: 1 } })],
    [
      'a function in the stack',
      stack('x', `    at ${MARK} (${own}/src/hub.ts:1:1)`),
    ],
    ['a file in the stack', stack('x', `    at f (/tmp/${MARK}.js:1:1)`)],
    [
      'a file in the stack that would be ours',
      stack('x', `    at f (${own}/${MARK}.js:1:1)`),
    ],
    ['a file of Node', stack('x', `    at f (node:${MARK}:1:1)`)],
    [
      'more behind the place',
      stack('x', `    at f (${own}/src/hub.ts:1:1) ${MARK}`),
    ],
    ['no error at all', MARK],
    ['an object', { [MARK]: 1 }],
    ['properties that throw', throwing],
  ])('has nothing of %s', (_what, err) => {
    expect(JSON.stringify(describeFault(err))).not.toContain(MARK);
  });

  // The hub does nothing else meanwhile. With a pattern that goes back and forth in the line,
  // this takes a minute, and now no time that can be measured.
  it('does not take long, whatever is in the stack', () => {
    const long = `    at ${' ('.repeat(256 * 1024)}`;
    expect(describeFault(stack('x', long, `${long}:1:1)`)).at).toEqual([]);
  });

  it('has a place in a folder with brackets in its name', () => {
    const hub = path.join(state, 'Files (x86)', 'apps', 'hub');
    expect(placeOf(`    at f (${hub}/a.js:1:2)`, hub)).toBeUndefined();
    fs.mkdirSync(hub, { recursive: true });
    fs.writeFileSync(path.join(hub, 'a.js'), '');
    expect(placeOf(`    at f (${hub}/a.js:1:2)`, hub)).toBe('a.js:1:2');
    expect(placeOf(`    at async ${hub}/a.js:1:2`, hub)).toBe('a.js:1:2');
  });

  it('has no long number from a stack either', () => {
    const err = stack('x', `    at f (${own}/src/hub.ts:4111111111111111:1)`);
    expect(describeFault(err).at).toEqual([]);
  });

  it('is short, and has places of Node too', () => {
    const lines = Array(50).fill('    at f (node:internal/fs/promises:12:3)');
    expect(describeFault(stack('x', ...lines)).at).toEqual(
      Array(10).fill('node:internal/fs/promises:12:3')
    );
  });
});
