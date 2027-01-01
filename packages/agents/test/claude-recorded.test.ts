import { describe, expect, it } from 'vitest';
import { checked } from '../src/check';
import type { ObservedSession } from '../src/facts';
import { Sessions } from '../src/sessions';
import { HUB } from './readings';
import { Played, Recording } from './recording';
import { SITUATIONS } from './situations';

/** The reader of Claude's session files on what Claude Code really wrote, on Windows. */

const RECORDINGS = {
  terminal: new Recording('claude-code-sessions-windows-terminal'),
  apps: new Recording('claude-code-sessions-windows-apps'),
  'reused PID': new Recording(
    'claude-code-sessions-windows-reused-pid.made-up'
  ),
};
type Name = keyof typeof RECORDINGS;

/** What a tile says. `?`: probably. */
const says = ({ status, verified }: ObservedSession) =>
  status + (verified ? '' : '?');

interface Look {
  time: number;
  sessions: ObservedSession[];
}

/** One look a second, from `offset` on. */
async function looks(name: Name, offset: number, lag = 0): Promise<Look[]> {
  const recording = RECORDINGS[name];
  const played = new Played(recording, offset, lag);
  const { sources, after, faults } = played.watched();
  const all: Look[] = [];
  while (played.time < recording.changes.at(-1)! + 3000) {
    const { time } = played;
    // A dialog that has just opened is looked at again after 400 ms, in the same read.
    await after(500);
    all.push({ time, sessions: sources.sessions() });
    await after(500);
  }
  expect(faults).toEqual([]);
  return all;
}

/**
 * What the newest tile says during each situation, one after the other. In brackets: it lasts
 * less than a second, so a look every second can miss it. Such is `idle` before `done`, because a log is
 * later than its session file, and after it, because a prompt is in the file before its turn runs.
 */
const SHOWN: Record<string, string[]> = {
  'new-session': ['nothing', 'idle'],
  turn: ['idle', '(working)', 'done'],
  'esc-in-answer': ['done', '(idle)', 'working', 'idle'],
  'esc-at-once': ['idle', '(working)', 'idle'],
  'permission-given': [
    'idle',
    'working',
    'awaiting-permission',
    '(working)',
    '(idle)',
    'done',
  ],
  'permission-denied': [
    'done',
    '(idle)',
    'working',
    'awaiting-permission',
    'idle',
  ],
  'esc-at-permission': ['idle', 'working', 'awaiting-permission', 'idle'],
  question: [
    'idle',
    'working',
    'awaiting-input',
    '(working)',
    '(idle)',
    'done',
  ],
  // Two calls of one turn: the first is answered, and then the second one asks.
  'two-requests': [
    'done',
    '(idle)',
    'working',
    'awaiting-permission',
    'working',
    '(awaiting-permission)',
    '(working)',
    '(idle)',
    'done',
  ],
  // The command runs on, which is `shell`. Its end starts a turn.
  'background-command': [
    'done',
    '(idle)',
    'working',
    '(idle)',
    'done',
    '(working)',
    '(idle)',
    'done',
  ],
  helper: ['done', '(idle)', 'working', '(idle)', 'done'],
  'helper-permission': [
    'done',
    '(idle)',
    'working',
    'awaiting-permission',
    'working',
    '(idle)',
    'done',
  ],
  menu: ['done'],
  'menu-in-turn': ['done', '(idle)', 'working', 'done'],
  'new-chat': ['done', 'idle'],
  'normal-end': ['idle', 'ended'],
  'failed-turn': ['ended', 'idle', '(working)', '(idle)', 'failed', 'ended'],
  'window-closed': ['ended', 'idle', 'working', 'ended'],
  'forced-end': ['ended', 'idle', 'working', 'ended'],
  // The first process never gets a status. The hub leaves its end out.
  'desktop-app': [
    'nothing',
    'starting',
    '(ended)',
    '(starting)',
    'working',
    'awaiting-permission',
    'working',
    'done',
    'ended',
  ],
  vscode: [
    'ended',
    'idle',
    'working',
    'awaiting-permission',
    'working',
    '(idle)',
    'done',
    'ended',
  ],
};

const withoutTwice = (list: string[]) =>
  list.filter((word, i) => word !== list[i - 1]);

/** With a log that is later still, more looks come before the end of a turn is in it. */
const ifLate = (list: string[]) =>
  list.flatMap((word) =>
    word === 'done' || word === 'failed' ? ['(idle)', word] : word
  );

/** Every way to see this, as one text each. */
function waysToSee(expected: string[]): Set<string> {
  let ways: string[][] = [[]];
  for (const word of expected) {
    const with_ = ways.map((way) => [...way, word.replace(/[()]/g, '')]);
    ways = word.startsWith('(') ? [...ways, ...with_] : with_;
  }
  return new Set(ways.map((way) => withoutTwice(way).join(' > ')));
}

describe.each(['terminal', 'apps'] as const)('the recording of: %s', (name) => {
  const { situations, changes } = RECORDINGS[name];

  it.each([
    ['as they were', 0],
    ['300 ms later', 300],
  ])(
    'says what happened in each situation, whenever the looks begin, with the logs %s',
    async (_when, lag) => {
      for (let offset = 0; offset < 1000; offset += 100) {
        const all = await looks(name, offset, lag);
        for (const { name: situation, from, to } of situations) {
          // A look comes up to a second after the last change.
          const during = all.filter(
            ({ time }) => time >= from && time < to + 900
          );
          const newest = during.map(({ sessions }) => {
            const session = sessions.at(-1);
            // There is one terminal at a time, so everything before it is over.
            for (const s of sessions.slice(0, -1))
              expect(s.status).toBe('ended');
            return session ? says(session) : 'nothing';
          });
          const seen = withoutTwice(newest).join(' > ');
          expect(
            [
              ...waysToSee(
                lag > 0 ? ifLate(SHOWN[situation]) : SHOWN[situation]
              ),
            ],
            `${situation} at ${offset}`
          ).toContain(seen);
        }
      }
    }
  );

  /** What the table of the design allows for each word in a file. */
  const ALLOWED: Record<string, string[]> = {
    none: ['starting'],
    busy: ['working'],
    shell: ['idle', 'done'],
    idle: ['idle', 'done', 'failed'],
    'permission prompt': ['awaiting-permission'],
    'input needed': ['awaiting-input'],
    // The second one: this read fell into the 15 ms of line 200, when something worked after the turn.
    'dialog open': ['done', 'awaiting-input?'],
  };
  it('says at every change only what the file says', async () => {
    const played = new Played(RECORDINGS[name], 0);
    const source = played.source();
    const sessions = new Sessions({ ...source, hubId: HUB });
    const signal = new AbortController().signal;
    for (const time of changes) {
      // The read before this one took longer.
      if (time < played.time) continue;
      await played.clock.pass(time - played.time);
      const { folder, running } = played;
      const isThen = (pid: number) => Object.hasOwn(running, pid);
      const held = sessions.held();
      const now = {
        wall: played.clock.wall(),
        elapsed: played.clock.elapsed(),
      };
      const reading = source.read(signal, held);
      await played.clock.pass(0);
      if (played.clock.waiting > 0) await played.clock.pass(400);
      const found = await reading;
      expect(sessions.take(checked(found, held.length).found, now)).toEqual([]);
      const shown = sessions.all(now);
      for (const { pid, ...session } of shown) {
        const file = folder?.[`${pid}.json`] as
          | { status?: string; waitingFor?: string }
          | undefined;
        const isThere = isThen(pid as number);
        expect(session.status === 'ended', `${pid} at ${time}`).toBe(!isThere);
        if (!isThere || !file) continue;
        const word = file.waitingFor ?? file.status ?? 'none';
        expect(ALLOWED[word], `${word} at ${time}`).toContain(
          says(session as ObservedSession)
        );
      }
    }
  });
});

it('a menu changes nothing on the tile, in an idle session and after a turn', async () => {
  for (let offset = 50; offset < 1000; offset += 100) {
    const all = await looks('terminal', offset);
    const during = (from: number, to: number) =>
      new Set(
        all
          .filter(({ time }) => time >= from && time < to)
          .map(({ sessions }) => says(sessions.at(-1)!))
      );
    // Lines 185 to 187, and 202 to 205.
    expect(during(270_492, 305_496)).toEqual(new Set(['done']));
    expect(during(322_539, 328_628)).toEqual(new Set(['done']));
  }
});

it('the answer of an old turn is no result when the looks begin after it', async () => {
  // Line 27 and 44: the looks begin in between.
  const all = await looks('terminal', 22_000);
  const before = all.filter(({ time }) => time < 27_208);
  expect(before.length).toBeGreaterThan(3);
  for (const { sessions } of before)
    expect(sessions.map(says)).toEqual(['idle']);
});

it('names the place and the folder of each session', async () => {
  const places = async (name: Name) =>
    (await looks(name, 0))
      .at(-1)!
      .sessions.map(({ surface, project, title }) => [surface, project, title]);
  expect(await places('terminal')).toEqual(
    Array(4).fill(['terminal', 'play', null])
  );
  expect(await places('apps')).toEqual([
    ['desktop', 'play', null],
    ['desktop', 'play', null],
    ['vscode', 'play', null],
  ]);
});

/** Where each situation of the table is in a recording: a time for each of its steps. */
const TABLE: Record<string, [Name, ...number[]]> = {
  working: ['terminal', 30_000],
  waiting: ['terminal', 70_000],
  idle: ['terminal', 16_000],
  'killed, and its file is gone': ['terminal', 398_000, 403_000],
  'killed, and its file still says that it works': [
    'terminal',
    426_000,
    430_000,
  ],
  'reused PID': ['reused PID', 426_000, 430_000],
  subagent: ['terminal', 205_000],
  'a request of a subagent': ['terminal', 258_000],
};

describe('the table of situations', () => {
  it('has a place in the recordings for each, but for two requests at once', () => {
    // Claude Code shows the second one only after the first: situations.test.ts has it.
    expect([...Object.keys(TABLE), 'two requests'].sort()).toEqual(
      Object.keys(SITUATIONS).sort()
    );
  });

  it.each(Object.entries(TABLE))('%s', async (situation, [name, ...times]) => {
    const all = await looks(name, 0);
    const shown = times.map((time) => {
      const { sessions } = all.find((look) => look.time >= time)!;
      const { status, openRequests, verified } = sessions.at(-1)!;
      return { status, open: openRequests, verified };
    });
    const expected = SITUATIONS[situation].map(({ shows }) => {
      const { status, open } = 'status' in shows ? shows : shows.everything;
      return { status, open, verified: true };
    });
    expect(shown).toEqual(expected);
  });
});
