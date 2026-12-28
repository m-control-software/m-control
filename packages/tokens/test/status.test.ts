import { describe, expect, it } from 'vitest';
import {
  durationText,
  ICONS,
  readText,
  STATUSES,
  wordsOf,
} from '@m-control/tokens';

const looks = Object.values(STATUSES);
const distinct = (values: unknown[]) => new Set(values).size;

describe('a status', () => {
  it('can be told apart without its colour', () => {
    expect(looks).toHaveLength(10);
    expect(distinct(looks.map((l) => l.words))).toBe(10);
    expect(distinct(looks.map((l) => l.short))).toBe(10);
    expect(distinct(looks.map((l) => ICONS[l.icon]))).toBe(10);
  });

  it('has the strongest colour if, and only if, it needs you', () => {
    for (const l of looks) expect(l.surface === 'need').toBe(l.needsYou);
  });

  it('that is not known is hatched, and never looks idle', () => {
    expect(STATUSES.stale.look).toBe('hatched');
    expect(STATUSES.unknown.look).toBe('hatched');
    expect(looks.filter((l) => l.look === 'hatched')).toHaveLength(2);
  });

  it('that works or waits has its motion, and the others have none', () => {
    const moving = Object.entries(STATUSES)
      .filter(([, l]) => l.motion)
      .map(([id, l]) => [id, l.motion]);
    expect(Object.fromEntries(moving)).toEqual({
      working: 'spin',
      starting: 'spin',
      'awaiting-permission': 'arrive',
      'awaiting-input': 'arrive',
    });
  });

  it('that is inferred says so', () => {
    expect(wordsOf('working')).toBe('Working');
    expect(wordsOf('working', { inferred: true })).toBe('Probably working');
  });
});

describe('how long something has lasted', () => {
  it.each([
    [0, '0 s', 'read 0 s ago'],
    [59.9 / 60, '59 s', 'read 59 s ago'],
    [1, '1 min', 'read 1 min ago'],
    [59.9, '59 min', 'read 59 min ago'],
    [65, '1 h 05', 'read 1 h ago'],
    [599, '9 h 59', 'read 9 h ago'],
    [600, '10 h', 'read 10 h ago'],
    [47 * 60 + 59, '47 h', 'read 47 h ago'],
    [48 * 60, '2 d', 'read 2 d ago'],
  ])('is short for %s minutes', (minutes, duration, read) => {
    expect(durationText(minutes)).toBe(duration);
    expect(readText(minutes)).toBe(read);
  });
});
