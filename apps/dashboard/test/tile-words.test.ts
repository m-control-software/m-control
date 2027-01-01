import {
  type AgentSession,
  SETTING_DEFAULTS,
  type SessionStatus,
} from '@m-control/contracts';
import { STATUSES, WAIT_LIMITS } from '@m-control/tokens';
import { describe, expect, it } from 'vitest';
import { hiddenWords, tileWords } from '../src/tile/words';
import { sessionOf } from './fake-hub';

/** Everything that a tile says, from a session and the time. */

const NOW = Date.parse('2026-12-30T14:32:00Z');
const S = 1000;
const MIN = 60 * S;
const HOUR = 60 * MIN;
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const session = (more: Partial<AgentSession> = {}) =>
  sessionOf(1, {
    title: 'Fix the flaky sync test',
    branch: 'main',
    statusSince: ago(12 * MIN),
    readAt: ago(2 * S),
    ...more,
  });
const live = (more: Partial<AgentSession> = {}) =>
  tileWords(session(more), {
    now: NOW,
    silentSince: null,
    limits: WAIT_LIMITS,
  });
/** The hub was heard three minutes ago, and not since. */
const silent = (more: Partial<AgentSession> = {}, heard = NOW - 3 * MIN) =>
  tileWords(session(more), {
    now: NOW,
    silentSince: heard,
    limits: WAIT_LIMITS,
  });

describe('a session that the hub reads', () => {
  it('has its names, where it runs, and how old the reading is', () => {
    expect(live()).toMatchObject({
      status: 'working',
      from: ['Claude · Terminal', 'Claude'],
      read: 'read 2 s ago',
      project: 'tidepool',
      title: 'Fix the flaky sync test',
      branch: 'main',
      words: ['Working', 'Working'],
      last: ['Read from the registry'],
      time: '12 min',
    });
  });

  it.each<[AgentSession['agent'], AgentSession['surface'], string]>([
    ['claude', 'desktop', 'Claude · Desktop'],
    ['copilot', 'vscode', 'Copilot · VS Code'],
    ['codex', 'terminal', 'Codex · Terminal'],
    ['grok-build', null, 'Grok Build'],
  ])('says %s in %s as "%s"', (agent, surface, long) => {
    expect(live({ agent, surface }).from[0]).toBe(long);
  });

  it('says that it has no name, and leaves the other lines empty', () => {
    expect(live({ project: null, title: null, branch: null })).toMatchObject({
      project: ['Project unknown', 'No name', '?'],
      title: '',
      branch: '',
    });
  });

  it.each<[string | null, string | null, string]>([
    ['work', 'Fix the sync', 'work · Fix the sync'],
    ['work', null, 'work'],
    [null, 'Fix the sync', 'Fix the sync'],
    [null, null, ''],
  ])(
    'has with the label %j and the title %j the line "%s", for a screen reader too',
    (profile, title, line) => {
      for (const words of [live, silent]) {
        const { title: shown, label } = words({ profile, title });
        expect(shown).toBe(line);
        expect(label.split(', ')[1]).toBe(line || 'main');
      }
    }
  );

  it.each<[Partial<AgentSession>, string, string]>([
    [
      { status: 'awaiting-permission' },
      'Needs permission',
      'Answer in the terminal',
    ],
    [
      { status: 'awaiting-input', surface: 'vscode' },
      'Needs an answer',
      'Answer in VS Code',
    ],
    [
      { status: 'awaiting-input', surface: 'desktop' },
      'Needs an answer',
      'Answer in the desktop app',
    ],
    [
      { status: 'awaiting-permission', surface: null },
      'Needs permission',
      'Answer where it runs',
    ],
    [{ status: 'failed' }, 'Failed', 'Stopped with an error'],
    [{ status: 'done' }, 'Done, not read', 'Finished its turn'],
    [{ status: 'ended' }, 'Ended', 'The process is gone'],
    [{ status: 'starting' }, 'Starting', 'Read from the registry'],
    [{ statusSource: 'hooks' }, 'Working', 'Read from hooks'],
    [
      { status: 'idle', statusSource: 'log' },
      'Idle',
      'Read from the event log',
    ],
    [{ status: 'unknown' }, 'Status unknown', 'It cannot say if it waits'],
    [
      { status: 'stale', lastStatus: 'working' },
      'No reading',
      'Last seen: working',
    ],
    [
      { status: 'stale', lastStatus: 'awaiting-permission' },
      'No reading',
      'Last seen: needs permission',
    ],
    [{ status: 'stale' }, 'No reading', 'Nothing was read before'],
  ])('%o: "%s", "%s"', (more, words, last) => {
    const says = live(more);
    expect(says.words[0]).toBe(words);
    expect(says.last[0]).toBe(last);
    expect(says.was).toBe('');
  });

  it('says of an inferred status that it is one', () => {
    const inferred = (more: Partial<AgentSession>) => {
      const { words, last } = live({ verified: false, ...more });
      return [...words, last[0]];
    };
    expect(inferred({ statusSource: 'log' })).toEqual([
      'Probably working',
      'Working?',
      'Inferred from the log',
    ]);
    for (const statusSource of ['registry', 'hooks'] as const)
      expect(inferred({ statusSource })[2]).toBe('Not confirmed');
    // Where to answer is what somebody needs to know then.
    expect(inferred({ status: 'awaiting-permission' })).toEqual([
      'Probably needs permission',
      'Permission?',
      'Answer in the terminal',
    ]);
    // Nobody is probably unknown, and "No reading" is sure.
    expect(inferred({ status: 'unknown' })).toEqual([
      'Status unknown',
      'Unknown',
      'It cannot say if it waits',
    ]);
    expect(inferred({ status: 'stale', lastStatus: 'working' })).toEqual([
      'No reading',
      'No reading',
      'Last seen: probably working',
    ]);
  });

  it.each([
    [-5 * S, '1 s', 'read 1 s ago'],
    [0, '1 s', 'read 1 s ago'],
    [59 * S, '59 s', 'read 59 s ago'],
    [59 * MIN, '59 min', 'read 59 min ago'],
    [9 * HOUR + 59 * MIN, '9 h 59', 'read 9 h ago'],
    [2 * 24 * HOUR, '2 d', 'read 2 d ago'],
  ])('counts by the clock: %i ms', (ms, time, read) => {
    expect(live({ statusSince: ago(ms), readAt: ago(ms) })).toMatchObject({
      time,
      read,
    });
  });

  it('has no time when nobody knows since when', () => {
    expect(live({ statusSince: null }).time).toBe('');
  });

  it('fills the bar of a wait up to the takeover, and no other one', () => {
    const waited = (ms: number | null, status: SessionStatus) =>
      live({ status, statusSince: ms === null ? null : ago(ms) }).waited;
    expect(waited(0, 'awaiting-permission')).toBe(0);
    expect(waited(15 * MIN, 'awaiting-input')).toBe(50);
    expect(waited(30 * MIN, 'awaiting-input')).toBe(100);
    expect(waited(5 * HOUR, 'awaiting-input')).toBe(100);
    expect(waited(null, 'awaiting-input')).toBe(0);
    for (const status of ['working', 'failed', 'stale', 'unknown'] as const)
      expect(waited(15 * MIN, status)).toBeNull();
  });
});

describe('while the hub does not answer', () => {
  const KNOWN = (Object.keys(STATUSES) as SessionStatus[]).filter(
    (status) => status !== 'unknown' && status !== 'stale'
  );

  it.each(KNOWN)('%s is not read, and says so', (status) => {
    const says = silent({ status });
    expect(says).toMatchObject({
      status: 'stale',
      words: ['No reading', 'No reading'],
      read: 'read 3 min ago',
      time: '3 min',
      waited: null,
    });
    const { words, short } = STATUSES[status];
    const [first] = words;
    expect(says.last).toEqual([
      `Last seen: ${first.toLowerCase()}${words.slice(1)}`,
      `Was: ${short}`,
    ]);
    expect(says.was).toBe(`Was: ${short}`);
  });

  it('says that the last status was inferred', () => {
    const { last } = silent({ verified: false });
    expect(last).toEqual(['Last seen: probably working', 'Was: Working?']);
  });

  it('what was not read before keeps what it said, and its own, older time', () => {
    const more = {
      status: 'stale',
      lastStatus: 'working',
      statusSince: ago(9 * MIN),
      readAt: ago(9 * MIN),
    } as const;
    expect(silent(more)).toMatchObject({
      last: ['Last seen: working', 'Was: Working'],
      was: 'Was: Working',
      time: '9 min',
      read: 'read 9 min ago',
    });
    expect(silent({ status: 'stale' })).toMatchObject({
      last: ['Nothing was read before', 'Was: not known'],
      was: 'Was: not known',
    });
  });

  it('what was not read before gets no time when nobody knows since when', () => {
    expect(silent({ status: 'stale', statusSince: null }).time).toBe('');
  });

  it('what was unknown stays exactly as it is', () => {
    const more = {
      status: 'unknown',
      statusSince: null,
      readAt: ago(5 * MIN),
    } as const;
    expect(silent(more)).toEqual(live(more));
  });

  it('never says that a reading is fresher than it is', () => {
    // The hub was heard three minutes ago, and had read this one long before.
    expect(silent({ readAt: ago(20 * MIN) })).toMatchObject({
      read: 'read 20 min ago',
      time: '3 min',
    });
    // Not later than the last word of the hub either, whatever a session says.
    const late = { statusSince: ago(MIN), readAt: ago(MIN) };
    expect(silent(late).read).toBe('read 3 min ago');
    expect(silent({ ...late, status: 'stale' }).time).toBe('3 min');
  });

  it('counts from 1 s, like every time', () => {
    expect(silent({ readAt: ago(0) }, NOW)).toMatchObject({
      time: '1 s',
      read: 'read 1 s ago',
    });
  });
});

describe('the name that a screen reader says', () => {
  it('has the names in full, the status and the time', () => {
    expect(live().label).toBe(
      'tidepool, Fix the flaky sync test, main, Working, Read from the registry, 12 min'
    );
    expect(
      silent({ project: null, title: null, branch: null, status: 'failed' })
        .label
    ).toBe('Project unknown, No reading, Last seen: failed, 3 min');
  });
});

describe('the spot for those that are not shown', () => {
  it.each([
    [4, 0, '4 not shown', 'None of them needs you.'],
    [1, 0, '1 not shown', 'It does not need you.'],
    [1, 1, '1 not shown', 'It needs you.'],
    [4, 1, '4 not shown', '1 of them needs you.'],
    [4, 2, '4 not shown', '2 of them need you.'],
  ])('%i, of which %i wait', (hidden, waiting, is, more) => {
    expect(hiddenWords(hidden, { waiting, unclear: 0 })).toEqual({ is, more });
  });
  it('does not say that nobody needs you when it cannot tell', () => {
    expect(hiddenWords(4, { waiting: 0, unclear: 1 }).more).toBe(
      '1 of them cannot say if it waits.'
    );
    expect(hiddenWords(4, { waiting: 0, unclear: 2 }).more).toBe(
      '2 of them cannot say if they wait.'
    );
    // As the hub does not answer.
    expect(hiddenWords(4, null).more).toBe('');
  });
});

describe('the bar of a wait', () => {
  const waited = (minutes: number, alertMin: number, takeoverMin: number) => {
    const words = tileWords(
      session({
        status: 'awaiting-input',
        statusSince: ago(minutes * MIN),
      }),
      { now: NOW, silentSince: null, limits: { alertMin, takeoverMin } }
    );
    return [words.waited, Math.round(words.markAt * 10) / 10];
  };

  it.each([
    [15, 10, 30, [50, 33.3]],
    [15, 10, 60, [25, 16.7]],
    [15, 20, 60, [25, 33.3]],
    [70, 20, 60, [100, 33.3]],
    [0, 115, 120, [0, 95.8]],
  ])(
    'after %d min, with the limits %d and %d, is this full and has its mark there: %j',
    (minutes, alertMin, takeoverMin, is) => {
      expect(waited(minutes, alertMin, takeoverMin)).toEqual(is);
    }
  );

  it('begins with the limits of the design, and so does a hub', () => {
    expect(SETTING_DEFAULTS).toEqual(WAIT_LIMITS);
  });
});
