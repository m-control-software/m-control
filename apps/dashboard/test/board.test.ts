import { describe, expect, it } from 'vitest';
import { EMPTY, apply } from '../src/hub/board';
import { deviceOf, sessionOf, settingsOf } from './fake-hub';

/** What a message does to what the page has. */

const { hubId } = sessionOf(1);
const full = apply(EMPTY, {
  type: 'snapshot',
  cursor: 'a',
  sessions: [sessionOf(1), sessionOf(2)],
  devices: [deviceOf(1)],
  settings: settingsOf(10, 30),
});

describe('apply', () => {
  it('replaces everything with a snapshot', () => {
    const next = apply(full, {
      type: 'snapshot',
      cursor: 'b',
      sessions: [sessionOf(3)],
      devices: [],
      settings: null,
    });
    expect(next).toEqual({
      sessions: [sessionOf(3)],
      devices: [],
      settings: null,
      cursor: 'b',
    });
  });

  it('has the settings as a message says them, and keeps the rest', () => {
    expect(EMPTY.settings).toBeNull();
    const entity = settingsOf(15, 30);
    expect(
      apply(full, { type: 'changed', topic: 'settings', cursor: 'b', entity })
    ).toEqual({ ...full, settings: entity, cursor: 'b' });
  });

  it('puts what changed in the place of the one that is there', () => {
    const entity = sessionOf(1, { status: 'idle' });
    expect(
      apply(full, { type: 'changed', topic: 'sessions', cursor: 'b', entity })
    ).toEqual({ ...full, sessions: [entity, sessionOf(2)], cursor: 'b' });
  });

  it('adds what is not there', () => {
    const next = apply(full, {
      type: 'changed',
      topic: 'devices',
      cursor: 'b',
      entity: deviceOf(2),
    });
    expect(next.devices).toEqual([deviceOf(1), deviceOf(2)]);
    expect(next.sessions).toEqual(full.sessions);
  });

  it('takes the same id of another hub for another one', () => {
    const elsewhere = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e12';
    const entity = { ...sessionOf(1), hubId: elsewhere };
    const both = apply(full, {
      type: 'changed',
      topic: 'sessions',
      cursor: 'b',
      entity,
    });
    expect(both.sessions).toHaveLength(3);
    const gone = apply(both, {
      type: 'gone',
      topic: 'sessions',
      cursor: 'c',
      hubId: elsewhere,
      id: entity.id,
    });
    expect(gone.sessions).toEqual(full.sessions);
  });

  it('removes what is gone, and ignores that for what it does not have', () => {
    const gone = (n: number, cursor: string) =>
      ({
        type: 'gone',
        topic: 'sessions',
        cursor,
        hubId,
        id: sessionOf(n).id,
      }) as const;
    expect(apply(full, gone(1, 'b'))).toEqual({
      ...full,
      sessions: [sessionOf(2)],
      cursor: 'b',
    });
    expect(apply(full, gone(9, 'b'))).toEqual({ ...full, cursor: 'b' });
  });

  it('removes a device that is gone, and no session with the same id', () => {
    const { id } = deviceOf(1);
    expect(id).toBe(sessionOf(1).id);
    expect(
      apply(full, { type: 'gone', topic: 'devices', cursor: 'b', hubId, id })
    ).toEqual({ ...full, devices: [], cursor: 'b' });
  });
});
