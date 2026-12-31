import { describe, expect, it } from 'vitest';
import type { Reading } from '../src/facts';
import { found, only, reading, Watched } from './readings';
import { type Kind, KINDS, SITUATIONS, type Step } from './situations';

/** What a source of this kind would say, with only what it can see. */
const saidBy = (kind: Kind, facts: Partial<Reading>): Reading => {
  const all = reading(facts);
  if (kind === 'blind') return { ...all, requests: null };
  if (kind === 'no process')
    return { ...all, pid: null, startTime: null, process: null };
  return all;
};

function play(watched: Watched, kind: Kind, { says }: Step) {
  const isMissing = 'missing' in says;
  // Nobody says anything more to a source without a process, when that was killed.
  const isKilled =
    isMissing || says.process === 'gone' || says.process === 'replaced';
  if (kind === 'no process' && isKilled) {
    watched.wait(60_000);
    return;
  }
  watched.took(
    isMissing
      ? found([], {
          missing: watched.held.map(({ id }) => ({
            id,
            process: says.missing,
          })),
        })
      : found([saidBy(kind, says)])
  );
}

describe.each(KINDS)('a source that sees: %s', (kind) => {
  it.each(Object.entries(SITUATIONS))('%s', (_name, steps) => {
    const watched = new Watched();
    for (const step of steps) {
      play(watched, kind, step);
      const { status, open, lastStatus } =
        'status' in step.shows ? step.shows : step.shows[kind];
      expect(only(watched.all())).toMatchObject({
        status,
        openRequests: open,
        lastStatus: lastStatus ?? null,
        verified: true,
      });
    }
  });

  it('two requests: the wait is counted since the older one, then since the one that is left', () => {
    if (kind === 'blind') return;
    const watched = new Watched();
    const since = SITUATIONS['two requests'].map((step) => {
      play(watched, kind, step);
      return only(watched.all()).statusSince;
    });
    expect(since).toEqual([
      '2026-12-31T07:55:00.000Z',
      '2026-12-31T07:58:00.000Z',
    ]);
  });
});

it('a session without a process ends when its source says so', () => {
  const watched = new Watched();
  watched.took(found([saidBy('no process', { turn: 'running' })]));
  watched.took(found([saidBy('no process', { ended: true })]));
  expect(only(watched.all()).status).toBe('ended');
});
