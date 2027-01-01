import { describe, expect, it } from 'vitest';
import { isFileTime, processIs, startedIn } from '../src/processes';
import { LATER, START } from './readings';

const TICKS = '57033';

describe('what a process is', () => {
  it.each([
    [false, null, null, 'gone'],
    [false, START, START, 'gone'],
    [true, 'ended', START, 'gone'],
    [true, START, START, 'running'],
    [true, LATER, START, 'replaced'],
    [true, null, START, 'unchecked'],
    [true, START, null, 'unchecked'],
    [true, null, null, 'unchecked'],
  ] as const)(
    'there: %s, started: %s, in the file: %s',
    (isThere, started, inFile, is) => {
      for (const platform of ['win32', 'linux'] as const)
        expect(processIs({ isThere, started, inFile, platform })).toBe(is);
    }
  );

  it('compares the ticks of Linux as they are', () => {
    const its = { isThere: true, started: TICKS, platform: 'linux' } as const;
    expect(processIs({ ...its, inFile: TICKS })).toBe('running');
    expect(processIs({ ...its, inFile: '57034' })).toBe('replaced');
  });

  it.each([
    [START, TICKS],
    [TICKS, START],
    // In ms, and in the ticks of .NET.
    [START, '1798704000000'],
    [START, '639028224000000000'],
    [TICKS, TICKS],
  ])('ends nothing on Windows by %s and %s', (started, inFile) => {
    const its = { isThere: true, started, inFile, platform: 'win32' } as const;
    expect(processIs(its)).toBe('unchecked');
  });
});

it.each([
  ['125911584000000000', true],
  ['125911583999999999', false],
  ['157469183999999999', true],
  ['157469184000000000', false],
  ['0', false],
  ['', false],
])('%s is a time of Windows between 2000 and 2100: %s', (text, is) => {
  expect(isFileTime(text)).toBe(is);
});

describe('a line of /proc/<pid>/stat', () => {
  /** Fields 4 to 21, then the start time, then some more. */
  const line = (name: string, state = 'S', start = TICKS) =>
    `12 (${name}) ${state} ${Array.from({ length: 18 }, (_, i) => i + 4).join(' ')} ${start} 23 24\n`;

  it.each(['node', 'a b', 'x) S 1 2', ') (', ''])(
    'has the start time behind the name "%s"',
    (name) => {
      expect(startedIn(line(name))).toBe(TICKS);
    }
  );

  it.each(['Z', 'X'])('in the state %s it has ended', (state) => {
    expect(startedIn(line('node', state))).toBe('ended');
  });

  it.each([
    ['', 'nothing'],
    ['12 (node) S 1 2 3', 'too short'],
    ['12 node S 1 2 3', 'no name'],
    [line('node', 'S', 'x7'), 'no number'],
    [line('node', 'S', '7x'), 'no number'],
  ])('%j is %s, and says nothing', (text) => {
    expect(startedIn(text)).toBeNull();
  });
});
