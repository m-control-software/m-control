import { describe, expect, it } from 'vitest';
import { nextLimit } from '../src/shell/settings/limits';

/** Which limit a press leads to. null: the button is at its end. */

describe('the next limit', () => {
  const ends = (alertMin: number, takeoverMin: number) => {
    const limits = { alertMin, takeoverMin };
    return (['alertMin', 'takeoverMin'] as const).map((name) => [
      nextLimit(limits, name, -1),
      nextLimit(limits, name, 1),
    ]);
  };

  it.each<[string, [number, number], (number | null)[][]]>([
    [
      'one step away',
      [10, 30],
      [
        [5, 15],
        [25, 35],
      ],
    ],
    [
      'not beyond the other limit',
      [25, 30],
      [
        [20, null],
        [null, 35],
      ],
    ],
    [
      'not below 5',
      [5, 30],
      [
        [null, 10],
        [25, 35],
      ],
    ],
    [
      'not above 120',
      [115, 120],
      [
        [110, null],
        [null, null],
      ],
    ],
    [
      'the next step from a value between two',
      [7, 33],
      [
        [5, 10],
        [30, 35],
      ],
    ],
    [
      'not one that the other limit is below',
      [30, 33],
      [
        [25, null],
        [null, 35],
      ],
    ],
    [
      'the highest one from a value above it',
      [10, 300],
      [
        [5, 15],
        [120, null],
      ],
    ],
    [
      'the lowest one from a value below it',
      [1, 30],
      [
        [null, 5],
        [25, 35],
      ],
    ],
  ])('is %s: %j', (_what, [alert, takeover], is) => {
    expect(ends(alert, takeover)).toEqual(is);
  });
});
