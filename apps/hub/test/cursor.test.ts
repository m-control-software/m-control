import { describe, expect, it } from 'vitest';
import { newCursors } from '../src/adapters/cursor';
import { deviceOf } from './entities';

/** A cursor: a number that only this run of the hub can read, for one device. */

const device = deviceOf(1, 'this-machine', 'status');

describe('a cursor', () => {
  it('gives its number back', () => {
    const cursors = newCursors();
    for (const number of [0, 1, 1000, 2 ** 40])
      expect(cursors.open(cursors.seal(number, device), device)).toBe(number);
  });

  it('says nothing: every one looks different, and none is longer', () => {
    const cursors = newCursors();
    const all = [0, 0, 1, 2, 99_999, 2 ** 40].map((n) =>
      cursors.seal(n, device)
    );
    expect(new Set(all).size).toBe(all.length);
    expect(all.map((text) => text.length)).toEqual(all.map(() => 46));
  });

  it('is not good for another run', () => {
    const cursor = newCursors().seal(5, device);
    expect(newCursors().open(cursor, device)).toBeUndefined();
  });

  it.each([
    ['another device', deviceOf(2, 'this-machine', 'status')],
    ['one with more scopes', deviceOf(1, 'this-machine', 'status', 'content')],
    ['one elsewhere', deviceOf(1, 'elsewhere', 'status')],
  ])('is not good for %s', (_what, other) => {
    const cursors = newCursors();
    expect(cursors.open(cursors.seal(5, device), other)).toBeUndefined();
  });

  it('is not good when any character of it is another one', () => {
    const cursors = newCursors();
    const cursor = cursors.seal(5, device);
    for (let i = 0; i < cursor.length; i += 1) {
      const other = cursor[i] === 'A' ? 'Q' : 'A';
      const damaged = cursor.slice(0, i) + other + cursor.slice(i + 1);
      expect(cursors.open(damaged, device), `character ${i}`).toBeUndefined();
    }
  });

  it.each([
    '',
    'x',
    '5',
    'null',
    '__proto__',
    'A'.repeat(46),
    'A'.repeat(4000),
    '\u0000€\ud800',
  ])('is not %j, and that is no fault', (text) => {
    expect(newCursors().open(text, device)).toBeUndefined();
  });

  it('is not good with something around it', () => {
    const cursors = newCursors();
    const cursor = cursors.seal(5, device);
    for (const text of [cursor + 'AAAA', ` ${cursor}`, cursor.slice(0, -1)])
      expect(cursors.open(text, device)).toBeUndefined();
  });
});
