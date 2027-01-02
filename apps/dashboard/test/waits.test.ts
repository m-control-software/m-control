import { describe, expect, it } from 'vitest';
import { rowsFor, waitsOf } from '../src/lane/waits';
import { moreWait, waitRow } from '../src/lane/words';
import { sessionOf } from './fake-hub';

const NOW = Date.parse('2026-12-30T14:32:00Z');
const MIN = 60_000;
const waiting = (
  n: number,
  min: number | null,
  more: Parameters<typeof sessionOf>[1] = {}
) =>
  sessionOf(n, {
    status: 'awaiting-input',
    statusSince: min === null ? null : new Date(NOW - min * MIN).toISOString(),
    ...more,
  });

describe('who waits', () => {
  it('only a session whose status needs the user, the oldest wait first', () => {
    const all = [
      waiting(1, 2),
      sessionOf(2, { status: 'done' }),
      waiting(3, 9, { status: 'awaiting-permission' }),
      sessionOf(4, { status: 'failed' }),
      waiting(5, 4),
    ];
    expect(waitsOf(all)).toEqual([all[2], all[4], all[0]]);
    expect(waitsOf([all[1]])).toEqual([]);
  });

  it('one that nobody knows the time of comes first, and equal ones keep their order', () => {
    const all = [
      waiting(1, 2),
      waiting(2, 2),
      waiting(3, null),
      waiting(4, null),
    ];
    expect(waitsOf(all)).toEqual([all[2], all[3], all[0], all[1]]);
  });
});

describe('which of them have a row', () => {
  const at = (room: number) => ({ room, row: 10, more: 5 });
  it.each([
    ['none', 0, 0, { is: 'all' }],
    ['one', 1, 10, { is: 'all' }],
    ['as many as fit', 5, 50, { is: 'all' }],
    ['one more than fits', 6, 50, { is: 'some', first: 3, hidden: 2 }],
    ['nine', 9, 50, { is: 'some', first: 3, hidden: 5 }],
    [
      'three in the room for two and the line',
      3,
      25,
      { is: 'some', first: 1, hidden: 1 },
    ],
    ['three in the room for two', 3, 24, { is: 'line' }],
    ['two in the room for one', 2, 19, { is: 'line' }],
    ['one without room', 1, 9, { is: 'line' }],
  ] as const)('%s', (_what, count, room, rows) => {
    expect(rowsFor(count, at(room))).toEqual(rows);
  });

  it('what is shown always fits, and every wait is shown or counted', () => {
    for (let count = 0; count < 30; count++)
      for (let room = 0; room < 120; room++) {
        const rows = rowsFor(count, at(room));
        if (rows.is === 'all') expect(count * 10).toBeLessThanOrEqual(room);
        if (rows.is !== 'some') continue;
        expect((rows.first + 1) * 10 + 5).toBeLessThanOrEqual(room);
        expect(rows.hidden).toBeGreaterThan(0);
        expect(rows.first + rows.hidden + 1).toBe(count);
      }
  });
});

describe('what a row says', () => {
  const one = waiting(1, 8, { project: 'gantry', title: 'Move the build' });
  it('the time, the project, and the status with its place', () => {
    expect(waitRow(one, [one], NOW)).toEqual({
      time: '8 min',
      name: 'gantry',
      says: [
        'Needs an answer · Terminal',
        'Needs an answer',
        'Question · Terminal',
        'Question',
      ],
      label: 'gantry, Needs an answer, Terminal, 8 min',
    });
  });

  it('the title too, where the project has more than one session', () => {
    const other = sessionOf(2, { project: 'gantry' });
    expect(waitRow(one, [one, other], NOW).name).toBe(
      'gantry (Move the build)'
    );
  });

  it('what is not known', () => {
    const bare = waiting(1, null, {
      project: null,
      surface: null,
      verified: false,
    });
    expect(waitRow(bare, [bare], NOW)).toMatchObject({
      time: '',
      name: 'A session without a name',
      says: ['Probably needs an answer', 'Question?'],
    });
  });

  it('the ones without a row', () => {
    expect([1, 3].map(moreWait)).toEqual([
      'and 1 more waits',
      'and 3 more wait',
    ]);
  });
});
