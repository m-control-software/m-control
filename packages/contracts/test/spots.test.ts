import { describe, expect, it } from 'vitest';
import { place, settle, shownAt, step } from '../src/spots';

const row = ['a', 'b', 'c', 'd', null];

describe('place', () => {
  it('swap trades two spots and moves nothing else', () => {
    expect(place(row, 0, 2, 'swap')).toEqual(['c', 'b', 'a', 'd', null]);
    expect(place(row, 0, 4, 'swap')).toEqual([null, 'b', 'c', 'd', 'a']);
  });

  it('insert moves those between the two spots by one', () => {
    expect(place(row, 0, 2, 'insert')).toEqual(['b', 'c', 'a', 'd', null]);
    expect(place(row, 3, 1, 'insert')).toEqual(['a', 'd', 'b', 'c', null]);
  });
});

it.each(['swap', 'insert'] as const)(
  'shownAt draws the others in %s where the drop leaves them',
  (mode) => {
    for (const from of row.keys()) {
      for (const to of row.keys()) {
        const after = place(row, from, to, mode);
        for (const spot of row.keys()) {
          if (spot === from || (mode === 'swap' && spot === to)) continue;
          expect(after[shownAt(spot, from, to, mode)]).toBe(row[spot]);
        }
      }
    }
  }
);

it('settle keeps the spots, empties one and fills the first empty one', () => {
  expect(settle(row, ['a', 'c', 'd', 'e'])).toEqual(['a', 'e', 'c', 'd', null]);
  expect(settle(row, ['a', 'b', 'c', 'd'])).toBe(row);
});

it('step stops at the edges', () => {
  expect(step(3, 'right', 8, 4)).toBe(3);
  expect(step(4, 'left', 8, 4)).toBe(4);
  expect(step(1, 'down', 8, 4)).toBe(5);
  expect(step(1, 'up', 8, 4)).toBe(1);
});
