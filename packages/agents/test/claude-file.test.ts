import { describe, expect, it } from 'vitest';
import { checked } from '../src/check';
import { parseFile, readingOf, type SessionFile } from '../src/claude-file';
import { found, START } from './readings';

const HOME = '/home/somebody';
const SINCE = Date.parse('2026-12-31T07:59:00Z');

/** What Claude Code writes, with the fields that nobody may take. */
const file = (change: Record<string, unknown> = {}) => ({
  pid: 12,
  sessionId: 'a1',
  cwd: '/work/shop',
  version: '2.1.358',
  kind: 'interactive',
  entrypoint: 'cli',
  startedAt: SINCE + 85,
  promptedAt: SINCE + 90,
  sessionSince: SINCE + 80,
  updatedAt: SINCE + 95,
  procStart: START,
  status: 'busy',
  statusUpdatedAt: SINCE,
  name: 'shop-3',
  nameSource: 'derived',
  ...change,
});
const parsed = (change: Record<string, unknown> = {}, home = HOME) =>
  parseFile(JSON.stringify(file(change)), [home]);
const read = (change: Record<string, unknown> = {}, home = HOME) => {
  const its = parsed(change, home);
  if (its === null) throw new Error('not readable');
  const reading = readingOf(12, 'running', its);
  // Nothing that the model would refuse.
  expect(checked(found([reading])).faults).toEqual([]);
  return reading;
};

describe('the text of a session file', () => {
  it('gives only what is on the list', () => {
    expect(parsed()).toEqual<SessionFile>({
      agentId: 'a1',
      startTime: START,
      status: 'busy',
      waitingFor: 'other',
      since: '2026-12-31T07:59:00.000Z',
      promptedAt: '2026-12-31T07:59:00.090Z',
      chatSince: '2026-12-31T07:59:00.080Z',
      startedAt: '2026-12-31T07:59:00.085Z',
      surface: 'terminal',
      project: 'shop',
      title: null,
    });
  });

  it('has nothing of a text that is in every other value and in every key', () => {
    const MARK = 'zebra-secret';
    const everywhere: Record<string, unknown> = {
      [MARK]: MARK,
      [`${MARK}Token`]: { [MARK]: [MARK] },
      __proto__x: MARK,
    };
    for (const key of Object.keys(file())) everywhere[key] = MARK;
    everywhere.cwd = `/${MARK}/work/${MARK}/shop`;
    everywhere.sessionId = 'a1';
    const its = parseFile(JSON.stringify(everywhere), [HOME]);
    expect(its).toMatchObject({ status: 'other', project: 'shop' });
    expect(JSON.stringify(its)).not.toContain('zebra');
    expect(JSON.stringify(readingOf(12, 'running', its!))).not.toContain(
      'zebra'
    );
  });

  it.each([
    ['half of it', '{"status":"busy","token":"zebra'],
    ['nothing', ''],
    ['a list', '["zebra"]'],
    ['a number', '7'],
    ['a text', '"zebra"'],
    ['null', 'null'],
    ['no JSON', 'zebra'],
  ])('is not readable when it is %s, and says nothing more', (_what, text) => {
    expect(parseFile(text, [HOME])).toBeNull();
  });

  it('has nothing to say in fields of the wrong kind', () => {
    const wrong = Object.fromEntries(
      Object.keys(file()).map((key) => [key, { zebra: 1 }])
    );
    expect(parsed({ ...wrong, nameSource: 'user' })).toEqual<SessionFile>({
      agentId: null,
      startTime: null,
      status: 'other',
      waitingFor: 'other',
      since: null,
      promptedAt: null,
      chatSince: null,
      startedAt: null,
      surface: null,
      project: null,
      title: null,
    });
    expect(parsed({ sessionId: '', cwd: '' })).toMatchObject({
      agentId: null,
      project: null,
    });
  });
});

describe('what a file says, as facts', () => {
  const permission = (kind: string) => [
    {
      key: `${kind} 2026-12-31T07:59:00.000Z`,
      kind,
      since: '2026-12-31T07:59:00.000Z',
    },
  ];
  it.each([
    [{ status: undefined }, 'starting', [], true],
    [{ status: 'busy' }, 'running', [], true],
    [{ status: 'shell' }, 'running', [], false],
    [{ status: 'idle' }, 'over', [], true],
    [
      { status: 'waiting', waitingFor: 'permission prompt' },
      'running',
      permission('permission'),
      true,
    ],
    [
      { status: 'waiting', waitingFor: 'input needed' },
      'running',
      permission('input'),
      true,
    ],
    [
      { status: 'waiting', waitingFor: 'dialog open' },
      null,
      permission('dialog'),
      true,
    ],
    [
      { status: 'waiting', waitingFor: 'sandbox request' },
      'running',
      permission('unknown'),
      true,
    ],
    [{ status: 'waiting' }, 'running', permission('unknown'), true],
    [{ status: 'resting' }, null, null, true],
    [{ status: '' }, null, null, true],
    [{ status: null }, null, null, true],
    // Words that every object has.
    [{ status: 'constructor' }, null, null, true],
    [
      { status: 'waiting', waitingFor: 'toString' },
      'running',
      permission('unknown'),
      true,
    ],
  ] as const)('%j', (change, turn, requests, verified) => {
    expect(read(change)).toMatchObject({ turn, requests, verified });
  });

  it('has the process, what names it, and what no file says', () => {
    expect(readingOf(12, 'unchecked', parsed()!)).toMatchObject({
      pid: 12,
      startTime: START,
      agentId: 'a1',
      process: 'unchecked',
      ended: false,
      finished: null,
      branch: null,
      since: '2026-12-31T07:59:00.000Z',
    });
  });

  it('gives two waits in a row two keys, and one wait always the same', () => {
    const waits = { status: 'waiting', waitingFor: 'permission prompt' };
    const key = (more = {}) => read({ ...waits, ...more }).requests?.[0].key;
    expect(key({ updatedAt: 1 })).toBe(key());
    expect(key({ statusUpdatedAt: SINCE + 70 })).not.toBe(key());
    expect(key({ waitingFor: 'input needed' })).not.toBe(key());
    // Without a time it still has one.
    expect(key({ statusUpdatedAt: undefined })).toBeTruthy();
  });

  it.each([
    ['cli', 'terminal'],
    ['claude-vscode', 'vscode'],
    ['claude-desktop', 'desktop'],
    ['claude-desktop-3p', 'desktop'],
    ['my-claude-desktop', null],
    ['sdk-ts', null],
    [undefined, null],
  ])('runs in the place that the word %s stands for', (entrypoint, surface) => {
    expect(read({ entrypoint }).surface).toBe(surface);
  });

  it.each([
    ['/work/shop', 'shop'],
    ['/work/shop/', 'shop'],
    ['C:\\work\\shop', 'shop'],
    ['c:/work\\my shop\\', 'my shop'],
    ['/', null],
    [HOME, '~'],
    [`${HOME}/`, '~'],
    [`${HOME}/shop`, 'shop'],
    ['/home/someone', 'someone'],
  ])('names the folder %s as %s', (cwd, project) => {
    expect(read({ cwd }).project).toBe(project);
  });

  it.each([
    ['C:\\Users\\Somebody'],
    ['c:\\users\\somebody\\'],
    ['C:/Users/Somebody'],
  ])('knows the home folder on Windows as %s', (cwd) => {
    expect(read({ cwd }, 'C:\\Users\\Somebody').project).toBe('~');
  });

  it('knows the home folder by each of its names', () => {
    const its = (cwd: string) =>
      parseFile(JSON.stringify(file({ cwd })), [HOME, '/data/somebody']);
    expect(its(HOME)?.project).toBe('~');
    expect(its('/data/somebody')?.project).toBe('~');
  });

  it.each([
    ['user', 'the till', 'the till'],
    ['derived', 'the till', null],
    ['model', 'the till', null],
    [undefined, 'the till', null],
    ['user', '', null],
    ['user', undefined, null],
    ['user', 'x'.repeat(300), 'x'.repeat(200)],
    // Never half a character.
    ['user', '🦓'.repeat(300), '🦓'.repeat(200)],
  ])('with a name from %s', (nameSource, name, title) => {
    expect(read({ nameSource, name }).title).toBe(title);
  });

  const Y2000 = Date.UTC(2000, 0);
  const Y2100 = Date.UTC(2100, 0);
  it.each([
    [Y2000, '2000-01-01T00:00:00.000Z'],
    [Y2100 - 1, '2099-12-31T23:59:59.999Z'],
    [Y2000 - 1, null],
    [Y2100, null],
    [9e15, null],
    [0, null],
    [-1, null],
    ['2026-12-31T08:00:00Z', null],
    [undefined, null],
  ])('since %s is %s, as every other time', (time, since) => {
    expect(read({ statusUpdatedAt: time }).since).toBe(since);
    expect(
      parsed({ promptedAt: time, sessionSince: time, startedAt: time })
    ).toMatchObject({ promptedAt: since, chatSince: since, startedAt: since });
  });

  it.each([
    [START, START],
    ['7', '7'],
    ['1'.repeat(20), '1'.repeat(20)],
    ['1'.repeat(21), null],
    ['12a', null],
    ['a12', null],
    ['', null],
    // Rounded already: a FILETIME has more digits than a number holds.
    [134115264000000000, null],
    [undefined, null],
  ])('has %s as the start time %s', (procStart, startTime) => {
    expect(read({ procStart }).startTime).toBe(startTime);
  });
});
