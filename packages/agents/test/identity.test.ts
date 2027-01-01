import { Id } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import type { Parts } from '../src/facts';
import {
  idOf,
  isSame,
  isSameAsEnded,
  nameOf,
  type PerProcess,
} from '../src/identity';

const START = '134115264000000000';
const LATER = '134115300000000000';

const parts = (
  pid: number | null,
  startTime: string | null = null,
  agentId: string | null = null
): Parts => ({ pid, startTime, agentId });

describe('the parts that name a session', () => {
  it.each<[PerProcess, string, Parts, Parts | null]>([
    // The agent's id is left out: a new chat in the same terminal is the same tile.
    ['one', 'PID and start', parts(12, START), parts(12, START)],
    ['one', 'PID, start, id', parts(12, START, 'a'), parts(12, START)],
    ['one', 'PID', parts(12), parts(12)],
    ['one', 'PID and id', parts(12, null, 'a'), parts(12, null, 'a')],
    ['one', 'id', parts(null, null, 'a'), parts(null, null, 'a')],
    ['one', 'nothing', parts(null), null],

    ['many', 'PID and start', parts(12, START), null],
    ['many', 'PID, start, id', parts(12, START, 'a'), parts(12, START, 'a')],
    ['many', 'PID', parts(12), null],
    ['many', 'PID and id', parts(12, null, 'a'), parts(12, null, 'a')],
    ['many', 'id', parts(null, null, 'a'), parts(null, null, 'a')],
    ['many', 'nothing', parts(null), null],
  ])('%s session in a process, with %s', (per, _what, given, expected) => {
    expect(nameOf(per, given)).toEqual(expected);
  });

  it('has no start time without a PID that it could belong to', () => {
    expect(nameOf('one', parts(null, START, 'a'))).toEqual(
      parts(null, null, 'a')
    );
    expect(nameOf('one', parts(null, START))).toBeNull();
  });
});

describe('a reading and a session that is held', () => {
  it.each<[PerProcess, string, Parts, Parts, boolean]>([
    ['one', 'all the same', parts(12, START, 'a'), parts(12, START, 'a'), true],
    ['one', 'another PID', parts(12, START), parts(13, START), false],
    ['one', 'another start', parts(12, START), parts(12, LATER), false],
    ['one', 'no start now', parts(12, START, 'a'), parts(12, null, 'a'), true],
    [
      'one',
      'a start at last',
      parts(12, null, 'a'),
      parts(12, START, 'a'),
      true,
    ],
    ['one', 'only the PID now', parts(12, START, 'a'), parts(12), true],
    // The tile is the place where you answer.
    ['one', 'a new chat', parts(12, START, 'a'), parts(12, START, 'b'), true],
    [
      'one',
      'a new chat, no start',
      parts(12, START, 'a'),
      parts(12, null, 'b'),
      true,
    ],
    // Without a start time, the id is part of the name.
    ['one', 'another id', parts(12, null, 'a'), parts(12, null, 'b'), false],
    [
      'one',
      'another id, a start at last',
      parts(12, null, 'a'),
      parts(12, START, 'b'),
      false,
    ],
    ['one', 'an id at last', parts(12), parts(12, null, 'a'), true],

    [
      'many',
      'all the same',
      parts(12, START, 'a'),
      parts(12, START, 'a'),
      true,
    ],
    [
      'many',
      'another chat',
      parts(12, START, 'a'),
      parts(12, START, 'b'),
      false,
    ],
    ['many', 'no start now', parts(12, START, 'a'), parts(12, null, 'a'), true],
    [
      'many',
      'another chat, no start',
      parts(12, START, 'a'),
      parts(12, null, 'b'),
      false,
    ],
    [
      'many',
      'no id: it can be this one',
      parts(12, START, 'a'),
      parts(12),
      true,
    ],

    [
      'one',
      'no process, the same id',
      parts(null, null, 'a'),
      parts(null, null, 'a'),
      true,
    ],
    [
      'one',
      'no process, another id',
      parts(null, null, 'a'),
      parts(null, null, 'b'),
      false,
    ],
    [
      'one',
      'a PID and none',
      parts(12, START, 'a'),
      parts(null, null, 'a'),
      false,
    ],
  ])('%s session in a process, %s', (per, _what, held, now, same) => {
    expect(isSame(per, held, now)).toBe(same);
  });
});

describe('a reading and a session that has ended', () => {
  it.each<[PerProcess, string, Parts, Parts, boolean]>([
    [
      'one',
      'its file is still there',
      parts(12, START, 'a'),
      parts(12, START, 'a'),
      true,
    ],
    [
      'one',
      'its file, with another chat',
      parts(12, START, 'a'),
      parts(12, START, 'b'),
      true,
    ],
    [
      'one',
      'its file, with an id at last',
      parts(12, START),
      parts(12, START, 'a'),
      true,
    ],
    [
      'one',
      'its file, without the start',
      parts(12, START, 'a'),
      parts(12, null, 'a'),
      true,
    ],
    [
      'one',
      'its file, with a start at last',
      parts(12, null, 'a'),
      parts(12, START, 'a'),
      true,
    ],
    ['one', 'its file cannot be read', parts(12, START, 'a'), parts(12), true],
    ['one', 'it never had a start or an id', parts(12), parts(12), true],
    [
      'one',
      'another process',
      parts(12, START, 'a'),
      parts(12, LATER, 'a'),
      false,
    ],
    ['one', 'another PID', parts(12, START, 'a'), parts(13, START, 'a'), false],
    // A tile that is over must not swallow one that lives and that it knows less about.
    [
      'one',
      'more is known than of it',
      parts(12),
      parts(12, START, 'a'),
      false,
    ],
    ['one', 'a start that it never had', parts(12), parts(12, START), false],
    ['one', 'an id that it never had', parts(12), parts(12, null, 'a'), false],
    [
      'one',
      'an id that it never had, no start now',
      parts(12, START),
      parts(12, null, 'a'),
      false,
    ],
    [
      'one',
      'another chat with the old PID',
      parts(12, START, 'a'),
      parts(12, null, 'b'),
      false,
    ],

    [
      'one',
      'its id is gone, and it has a start that it never had',
      parts(12, null, 'a'),
      parts(12, START),
      false,
    ],
    [
      'many',
      'its entry, without the id',
      parts(12, START, 'a'),
      parts(12, START),
      true,
    ],
    [
      'many',
      'its entry is still there',
      parts(12, START, 'a'),
      parts(12, START, 'a'),
      true,
    ],
    [
      'many',
      'another chat of its process',
      parts(12, START, 'a'),
      parts(12, START, 'b'),
      false,
    ],
  ])('%s session in a process, %s', (per, _what, ended, now, same) => {
    expect(isSameAsEnded(per, ended, now)).toBe(same);
  });
});

describe('the id for the clients', () => {
  const HUB = '3b1f0c1e-7d7b-4e53-9a55-1c0f5f1c9e21';
  const OTHER_HUB = '9a4de0a7-61a5-4d0c-8a6b-0e4a3c1f7b10';
  const owner = { hubId: HUB, agent: 'claude', profile: 'home' } as const;
  const id = idOf(owner, parts(4711, START));

  it('is the same after a restart, also in another version of Node', () => {
    expect(idOf({ ...owner }, parts(4711, START))).toBe(id);
    // Made once by another program, from the rule in design.md.
    expect(id).toBe('a29b6100-1746-8d20-ba7e-1d2335311192');
  });

  it('is an id of the contract, marked as version 8', () => {
    for (let pid = 1; pid <= 300; pid += 1) {
      const one = idOf(owner, parts(pid, START));
      expect(Id.parse(one)).toBe(one);
      expect(one).toMatch(/^.{8}-.{4}-8.{3}-[89ab].{3}-.{12}$/);
    }
  });

  it.each([
    ['another hub', { ...owner, hubId: OTHER_HUB }, parts(4711, START)],
    ['another profile', { ...owner, profile: 'work' }, parts(4711, START)],
    [
      'another agent',
      { ...owner, agent: 'codex' as const },
      parts(4711, START),
    ],
    ['a reused PID', owner, parts(4711, LATER)],
    ['another PID', owner, parts(4712, START)],
    ['no start time', owner, parts(4711)],
    ['another chat', owner, parts(4711, START, 'a')],
    ['the start time as an id', owner, parts(4711, null, START)],
  ])('is another one for %s', (_what, who, key) => {
    expect(idOf(who, key)).not.toBe(id);
  });

  it('does not run two parts together', () => {
    expect(idOf({ ...owner, profile: 'a","b' }, parts(1))).not.toBe(
      idOf({ ...owner, profile: 'a' }, parts(1))
    );
    expect(idOf(owner, parts(1, '23', '4'))).not.toBe(
      idOf(owner, parts(1, '2', '34'))
    );
  });

  it('shows no part of what it was made from', () => {
    const digits = idOf(owner, parts(471147, START, 'abcdef12')).replace(
      /-/g,
      ''
    );
    for (const part of ['471147', START, 'abcdef12', (471147).toString(16)])
      expect(digits).not.toContain(part);
  });
});
