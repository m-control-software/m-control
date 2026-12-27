import { describe, expect, it } from 'vitest';
import { ICONS, STATUSES, wordsOf } from '@m-control/tokens';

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

  it('that is inferred says so', () => {
    expect(wordsOf('working')).toBe('Working');
    expect(wordsOf('working', { inferred: true })).toBe('Probably working');
  });
});
