import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { describeFault, openLog } from '../src/adapters/log';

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

describe('what the log has of a fault', () => {
  const MARK = 'MARKER';

  it('is its kind, its code and where it was, and never its message', () => {
    const inMessage = new TypeError(
      `bad ${MARK}\n    at ${MARK} (${MARK}.js:1:1)\nmore`
    );
    const parsed = (() => {
      try {
        return JSON.parse(`{"${MARK}": ${MARK}`);
      } catch (err) {
        return err;
      }
    })();
    const changed = new Error('first');
    changed.message = MARK;
    for (const err of [inMessage, parsed, changed, MARK, { [MARK]: 1 }]) {
      expect(JSON.stringify(describeFault(err))).not.toContain(MARK);
    }
    const { error, at } = describeFault(inMessage);
    expect(error).toBe('TypeError');
    expect((at as string[])[0]).toContain('log.test.ts');
  });

  it('has the code of a system error', () => {
    const err = Object.assign(new Error('x'), { code: 'ENOENT' });
    expect(describeFault(err)).toMatchObject({ code: 'ENOENT' });
  });
});
