import type { SessionProcess, Shown } from '@m-control/agents';
import { type KnownDevice, SessionActed } from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { Board } from '../src/app/board';
import {
  type ActedOnSession,
  SessionActions,
  type SessionActionsOptions,
} from '../src/app/session-actions';
import { HUB, deviceOf, idOf, knownOf, sessionOf } from './entities';

/** Who can have the hub show a window or open a folder, and what the helper gets then. */

const ID = idOf(1);
const MARK = 'okapi';
const FOLDER = `C:\\work\\${MARK}`;
const PROCESS: SessionProcess = { pid: 12, startTime: '134282370000000000' };
const SHOWN: Shown = { outcome: 'shown', program: 'windows-terminal' };
const browser: KnownDevice = {
  ...knownOf(5),
  scopes: ['status', 'content', 'control'],
};
const asBrowser = deviceOf(5, 'this-machine', 'status', 'content', 'control');
const asked = { idempotencyKey: idOf(9), session: ID };

let board: Board;
let known: KnownDevice[];
/** What the helper was given. */
let given: unknown[];
/** What it says. */
let says: () => Promise<Shown>;
let place: { process: SessionProcess | null; folder: string | null };
/** What happens while the folder is read. */
let meanwhile: () => void;
let told: ActedOnSession[];
let now: number;

beforeEach(() => {
  board = new Board();
  board.putSession(sessionOf(1));
  known = [browser];
  given = [];
  says = async () => SHOWN;
  place = { process: PROCESS, folder: FOLDER };
  meanwhile = () => undefined;
  told = [];
  now = 0;
});

const actions = (more: Partial<SessionActionsOptions> = {}) =>
  new SessionActions({
    board,
    devices: { hubId: HUB, known: () => known },
    places: {
      processOf: () => place.process,
      folderOf: async () => {
        await null;
        meanwhile();
        return place.folder;
      },
    },
    windows: {
      show: (process) => (given.push(process), says()),
      openFolder: (folder) => (given.push(folder), says()),
      stop: () => undefined,
    },
    elapsed: () => (now += 100),
    onActed: (what) => told.push(what),
    ...more,
  });

const BOTH = ['showWindow', 'openFolder'] as const;

it('shows the window of the process of the session', async () => {
  const answer = await actions().showWindow(asBrowser, asked);
  expect(answer).toEqual({ hubId: HUB, id: ID, ...SHOWN });
  expect(given).toEqual([PROCESS]);
  expect(told).toEqual([
    { what: 'session-window', ...SHOWN, pid: 12, ms: 100 },
  ]);
});

it('opens the folder of the session, and tells it to nobody but the helper', async () => {
  says = async () => ({ outcome: 'behind', program: 'file-manager' });
  const answer = await actions().openFolder(asBrowser, asked);
  expect(answer).toMatchObject({ outcome: 'behind', program: 'file-manager' });
  expect(given).toEqual([FOLDER]);
  expect(told).toEqual([
    {
      what: 'session-folder',
      outcome: 'behind',
      program: 'file-manager',
      pid: 12,
      ms: 100,
    },
  ]);
  expect(JSON.stringify([answer, told])).not.toContain(MARK);
});

it.each<Shown['outcome']>([
  ...(['shown', 'behind', 'asked', 'not-found', 'no-folder'] as const),
  ...(['not-local', 'ended', 'late', 'failed'] as const),
])('passes the word %s on, and the contract has it', async (outcome) => {
  says = async () => ({ outcome, program: null });
  for (const act of BOTH) {
    const answer = await actions()[act](asBrowser, asked);
    expect(SessionActed.parse(answer).outcome).toBe(outcome);
  }
});

describe('nothing is started', () => {
  it.each<[string, string, string, () => Partial<SessionActionsOptions>]>([
    ['in a demo', 'demo', 'demo', () => ({ places: 'demo' })],
    [
      'on a system without a way',
      'not-here',
      'not-here',
      () => ({ windows: null }),
    ],
    [
      'for a session that has ended',
      'ended',
      'ended',
      () => {
        board.putSession(sessionOf(1, { status: 'ended' }));
        return {};
      },
    ],
    [
      'when nobody knows its process',
      'not-found',
      'no-folder',
      () => {
        place.process = null;
        return {};
      },
    ],
  ])('%s', async (_, ofWindow, ofFolder, change) => {
    const its = actions(change());
    const answers = [
      await its.showWindow(asBrowser, asked),
      await its.openFolder(asBrowser, asked),
    ];
    expect(answers.map(({ outcome }) => outcome)).toEqual([ofWindow, ofFolder]);
    expect(answers.map(({ program }) => program)).toEqual([null, null]);
    expect(given).toEqual([]);
    expect(told).toHaveLength(2);
  });

  it('when nobody knows its folder', async () => {
    place.folder = null;
    const { outcome } = await actions().openFolder(asBrowser, asked);
    expect([outcome, given]).toEqual(['no-folder', []]);
  });
});

describe('there is no such session, and nothing is started', () => {
  const NOT_THERE = {
    code: 'NOT_FOUND',
    message: 'There is no such session. Load the list again.',
  };

  it.each<[string, Partial<KnownDevice>]>([
    ['the command line', { client: 'cli' }],
    ['a browser elsewhere', { place: 'elsewhere' }],
    ['a browser without content', { scopes: ['status', 'control'] }],
    ['a browser without control', { scopes: ['status', 'content'] }],
  ])('for %s, also when it is full', async (_, change) => {
    board.putSession(sessionOf(1, { sensitivity: 'full' }));
    known = [{ ...browser, ...change }];
    for (const act of BOTH)
      await expect(actions()[act](asBrowser, asked)).rejects.toMatchObject(
        NOT_THERE
      );
    expect([given, told]).toEqual([[], []]);
  });

  it('for an id that no session has, and for nobody', async () => {
    for (const act of BOTH)
      for (const asking of [
        actions()[act](asBrowser, { ...asked, session: idOf(2) }),
        actions()[act](null, asked),
      ])
        await expect(asking).rejects.toMatchObject(NOT_THERE);
    expect([given, told]).toEqual([[], []]);
  });

  it.each<[string, () => void]>([
    ['the device was removed', () => (known = [])],
    ['the session is gone', () => board.removeSession(HUB, ID)],
  ])('when %s while the folder was read', async (_, act) => {
    meanwhile = act;
    const its = actions();
    await expect(its.openFolder(asBrowser, asked)).rejects.toMatchObject(
      NOT_THERE
    );
    expect(given).toEqual([]);
    // It is no reason to be busy for ever.
    known = [browser];
    board.putSession(sessionOf(1));
    meanwhile = () => undefined;
    expect(await its.openFolder(asBrowser, asked)).toMatchObject(SHOWN);
  });
});

it('does one at a time, whatever the other one is', async () => {
  let done: (shown: Shown) => void = () => undefined;
  says = () => new Promise((resolve) => (done = resolve));
  const its = actions();
  const first = its.showWindow(asBrowser, asked);
  for (const act of BOTH)
    expect(await its[act](asBrowser, asked)).toMatchObject({
      outcome: 'busy',
      program: null,
    });
  expect(given).toHaveLength(1);
  done(SHOWN);
  expect(await first).toMatchObject(SHOWN);
  says = async () => SHOWN;
  expect(await its.openFolder(asBrowser, asked)).toMatchObject(SHOWN);
});
