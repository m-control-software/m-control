import type { AgentSession } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import { type Change, Ring, newsFor } from '../src/domain/changes';
import { deviceOf, knownOf, sessionOf } from './entities';

/** What the hub remembers of its changes, and what one of them means for one device. */

const elsewhere = deviceOf(9, 'elsewhere', 'status', 'content');
const here = deviceOf(9, 'this-machine', 'status', 'content');
const change = (
  before: AgentSession | undefined,
  after: AgentSession | undefined
): Change => ({ topic: 'sessions', before, after });

const hidden = sessionOf(1);
const shown = sessionOf(1, { sensitivity: 'full' });

describe('one change for one device', () => {
  it.each<[string, Change, object | undefined]>([
    [
      'hidden, and hidden',
      change(hidden, { ...hidden, status: 'idle' }),
      undefined,
    ],
    ['nothing, and hidden', change(undefined, hidden), undefined],
    ['hidden, and nothing', change(hidden, undefined), undefined],
    [
      'nothing, and shown',
      change(undefined, shown),
      { type: 'changed', topic: 'sessions', entity: shown },
    ],
    [
      'hidden, and shown',
      change(hidden, shown),
      { type: 'changed', topic: 'sessions', entity: shown },
    ],
    [
      'shown, and hidden',
      change(shown, hidden),
      { type: 'gone', topic: 'sessions', hubId: shown.hubId, id: shown.id },
    ],
    [
      'shown, and nothing',
      change(shown, undefined),
      { type: 'gone', topic: 'sessions', hubId: shown.hubId, id: shown.id },
    ],
    [
      'shown, and different',
      change(shown, { ...shown, status: 'idle' }),
      {
        type: 'changed',
        topic: 'sessions',
        entity: { ...shown, status: 'idle' },
      },
    ],
    ['shown, and the same', change(shown, { ...shown }), undefined],
  ])('was %s', (_what, what, expected) => {
    expect(newsFor(elsewhere, what)).toEqual(expected);
  });

  it('is none when only what is hidden from it has changed', () => {
    const after = { ...shown, profile: 'w', title: 'x', branch: 'y' };
    const status = deviceOf(9, 'elsewhere', 'status');
    expect(newsFor(status, change(shown, after))).toBeUndefined();
    expect(newsFor(elsewhere, change(shown, after))).toBeDefined();
  });

  it('is about devices only for a device with admin', () => {
    const added: Change = {
      topic: 'devices',
      before: undefined,
      after: knownOf(1),
    };
    expect(newsFor(here, added)).toBeUndefined();
    expect(newsFor(deviceOf(9, 'this-machine', 'admin'), added)).toEqual({
      type: 'changed',
      topic: 'devices',
      entity: knownOf(1),
    });
    const gone: Change = { ...added, before: knownOf(1), after: undefined };
    expect(newsFor(here, gone)).toBeUndefined();
    expect(newsFor(deviceOf(9, 'this-machine', 'admin'), gone)).toEqual({
      type: 'gone',
      topic: 'devices',
      hubId: knownOf(1).hubId,
      id: knownOf(1).id,
    });
  });
});

describe('the ring', () => {
  const at = (n: number) => change(undefined, sessionOf(n));

  it('gives what came after a number, in order', () => {
    const ring = new Ring(3);
    expect(ring.since(0)).toEqual([]);
    for (const n of [1, 2]) ring.push(at(n));
    expect(ring.last).toBe(2);
    expect(ring.since(0)?.map(({ number }) => number)).toEqual([1, 2]);
    expect(ring.since(1)).toEqual([{ ...at(2), number: 2 }]);
    expect(ring.since(2)).toEqual([]);
  });

  it('says so when it does not have all of it any more', () => {
    const ring = new Ring(3);
    for (const n of [1, 2, 3, 4, 5]) ring.push(at(n));
    // The third is the oldest that it has, so whoever has the second misses nothing.
    expect(ring.since(1)).toBeUndefined();
    expect(ring.since(2)?.map(({ number }) => number)).toEqual([3, 4, 5]);
  });

  it('knows nothing of a number that it has not given yet', () => {
    const ring = new Ring(3);
    ring.push(at(1));
    expect(ring.since(2)).toBeUndefined();
    expect(ring.since(-1)).toBeUndefined();
  });

  it('never keeps more than its size', () => {
    const ring = new Ring(3);
    for (let n = 0; n < 5000; n += 1) ring.push(at(n));
    expect(ring.length).toBe(3);
  });
});
