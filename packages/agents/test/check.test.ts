import { describe, expect, it } from 'vitest';
import { checked } from '../src/check';
import type { Reading } from '../src/facts';
import { found, notRead, reading, request } from './readings';

const ID = '00000000-0000-8000-8000-000000000000';
/** As if a reader had a bug that the compiler does not see, such as a cast. */
const wrong = (change: Record<string, unknown>) =>
  ({ ...reading(), ...change }) as unknown as Reading;

describe('what a source gave', () => {
  it('is taken as it is, but as a copy', () => {
    const given = found([reading({ requests: [request()] })], {
      notRead: [notRead()],
      missing: [{ id: ID, process: null }],
    });
    const { found: taken, faults } = checked(given);
    expect(taken).toEqual(given);
    expect(faults).toEqual([{ reason: 'unreadable', pid: 12, field: null }]);
    if (taken.absent || given.absent) throw new Error('it is not absent');
    expect(taken.sessions[0]).not.toBe(given.sessions[0]);
    expect(taken.sessions[0].requests).not.toBe(given.sessions[0].requests);
    expect(taken.sessions[0].requests![0]).not.toBe(
      given.sessions[0].requests![0]
    );
  });

  it('can have two requests, or none that it could see', () => {
    const given = found([
      reading({ requests: [request(), request({ key: 'r2' })] }),
      reading({ requests: null }),
    ]);
    expect(checked(given)).toEqual({ found: given, faults: [] });
  });

  it('has only the fields of a reading', () => {
    const { found: taken } = checked(found([wrong({ token: 'x' })]));
    expect(JSON.stringify(taken)).not.toContain('token');
  });

  it('can be that nothing is set up', () => {
    const missing = [{ id: ID, process: 'gone' } as const];
    expect(checked({ absent: true, missing })).toEqual({
      found: { absent: true, missing },
      faults: [],
    });
  });

  it('can have 1000 sessions and requests', () => {
    const list = (n: number) =>
      found([reading({ requests: [request()] })], {
        notRead: Array(n).fill(notRead()),
      });
    expect(checked(list(998)).faults).toHaveLength(998);
    expect(() => checked(list(999))).toThrow('1000');
  });

  it('can name 1000 missing ones on top of those it was asked about', () => {
    const missing = (n: number) => ({
      absent: true,
      missing: Array(n).fill({ id: ID, process: null }),
    });
    expect(checked(missing(1000)).found.missing).toHaveLength(1000);
    expect(checked(missing(1007), 7).found.missing).toHaveLength(1007);
    expect(() => checked(missing(1008), 7)).toThrow('1000');
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['null', null],
    ['a text', 'sessions'],
    ['a list', [reading()]],
    [
      'no word on whether it is there',
      { sessions: [], notRead: [], missing: [] },
    ],
    ['no list of sessions', { absent: false, notRead: [], missing: [] }],
    [
      'no list of what was not read',
      { absent: false, sessions: [], missing: [] },
    ],
    [
      'no list of what is missing',
      { absent: false, sessions: [], notRead: [] },
    ],
    ['the same, when nothing is set up', { absent: true }],
  ])('is refused as a whole when it is %s', (_what, given) => {
    expect(() => checked(given)).toThrow(
      expect.objectContaining({
        code: 'AGENT_SOURCE_INVALID',
        message: expect.stringMatching(
          /not `Found`.*packages\/agents\/src\/facts\.ts/
        ),
      })
    );
  });
});

describe('one entry that is no reading', () => {
  const ID_TEXT = 'a';
  it.each<[string, unknown]>([
    ['startTime', 134115264],
    ['startTime', ''],
    ['agentId', 7],
    ['process', 'alive'],
    ['process', undefined],
    ['ended', null],
    ['turn', 'busy'],
    ['turn', undefined],
    ['requests', undefined],
    ['requests', 'none'],
    ['requests', [null]],
    ['requests', [{ ...request(), key: '' }]],
    ['requests', [{ ...request(), kind: 'menu' }]],
    ['requests', [{ ...request(), since: 'today' }]],
    ['requests', [request(), request({ kind: 'input' })]],
    ['finished', 'yes'],
    ['since', '2026-12-31'],
    ['since', '2026-12-31T08:00:00+01:00'],
    ['since', '2026-13-31T08:00:00Z'],
    ['since', 'at 2026-12-31T08:00:00Z'],
    ['since', '2026-12-31T08:00:00Z or so'],
    ['since', 1798704000000],
    ['verified', undefined],
    ['surface', 'browser'],
    ['project', ''],
    ['title', undefined],
    ['branch', 1],
  ])('with a wrong %s: %j', (field, value) => {
    const { found: taken, faults } = checked(
      found([wrong({ [field]: value }), reading({ pid: 13 })])
    );
    expect(faults).toEqual([{ reason: 'invalid', pid: 12, field }]);
    // It is there and could not be read, with the parts of it that are right.
    expect(taken).toMatchObject({
      sessions: [{ pid: 13 }],
      notRead: [
        {
          pid: 12,
          agentId: field === 'agentId' ? null : ID_TEXT,
          process: field === 'process' ? null : 'running',
        },
      ],
    });
  });

  it.each([0, -1, 1.5, NaN, '12', undefined])('with a wrong PID: %j', (pid) => {
    const { found: taken, faults } = checked(found([wrong({ pid })]));
    expect(faults).toEqual([{ reason: 'invalid', pid: null, field: 'pid' }]);
    expect(taken).toMatchObject({ sessions: [], notRead: [{ pid: null }] });
  });

  it.each([null, undefined, 'a session'])('that is %j', (entry) => {
    const { faults } = checked({
      absent: false,
      sessions: [entry],
      notRead: [entry],
      missing: [entry],
    });
    expect(faults).toEqual([
      { reason: 'invalid', pid: null, field: 'pid' },
      { reason: 'unreadable', pid: null, field: null },
      { reason: 'invalid', pid: null, field: 'missing' },
    ]);
  });

  it.each([
    { id: 1, process: 'gone' },
    { id: ID, process: 'dead' },
    { id: ID },
  ])('says nothing about a missing session: %j', (entry) => {
    const { found: taken, faults } = checked({
      absent: true,
      missing: [entry, { id: ID, process: 'gone' }],
    });
    expect(taken.missing).toEqual([{ id: ID, process: 'gone' }]);
    expect(faults).toEqual([
      { reason: 'invalid', pid: null, field: 'missing' },
    ]);
  });
});

it.each(['2026-12-31T08:00:00Z', '2026-12-31T08:00:00.1234567Z'])(
  'takes the time %s',
  (since) => {
    expect(checked(found([reading({ since })])).faults).toEqual([]);
  }
);
