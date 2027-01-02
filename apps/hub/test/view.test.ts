import type { AgentSession, Device, Scope } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import { mayReadConversation, viewOf } from '../src/domain/view';
import { HUB, deviceOf, knownOf, sessionOf } from './entities';

/** Who may see what: the tables of the design of B-115, decision 4, row by row. */

type Place = Device['place'];
type Sensitivity = AgentSession['sensitivity'];

describe('a session', () => {
  it.each<[Place, Sensitivity, boolean, 'whole' | 'without content' | 'not']>([
    ['this-machine', 'local-only', true, 'whole'],
    ['this-machine', 'status-only', true, 'whole'],
    ['this-machine', 'full', true, 'whole'],
    ['this-machine', 'local-only', false, 'without content'],
    ['this-machine', 'status-only', false, 'without content'],
    ['this-machine', 'full', false, 'without content'],
    ['elsewhere', 'local-only', true, 'not'],
    ['elsewhere', 'local-only', false, 'not'],
    ['elsewhere', 'status-only', true, 'without content'],
    ['elsewhere', 'status-only', false, 'without content'],
    ['elsewhere', 'full', true, 'whole'],
    ['elsewhere', 'full', false, 'without content'],
  ])('for a device %s, %s, content: %s', (place, sensitivity, has, sees) => {
    const session = sessionOf(1, { sensitivity });
    const scopes: Scope[] = has ? ['status', 'content'] : ['status'];
    // `project` goes with the status, always.
    const hidden = {
      ...session,
      profile: null,
      title: null,
      branch: null,
    };
    expect(viewOf(deviceOf(9, place, ...scopes), 'sessions', session)).toEqual(
      { whole: session, 'without content': hidden, not: undefined }[sees]
    );
  });

  it.each<Place>(['this-machine', 'elsewhere'])(
    'is not for a device %s without the scope status, whatever else it has',
    (place) => {
      const device = deviceOf(
        9,
        place,
        'content',
        'approve',
        'control',
        'admin',
        'ingest'
      );
      const session = sessionOf(1, { sensitivity: 'full' });
      expect(viewOf(device, 'sessions', session)).toBeUndefined();
    }
  );

  it('stays here with a sensitivity that nobody knows', () => {
    const session = sessionOf(1, { sensitivity: 'secret' as never });
    const device = deviceOf(9, 'elsewhere', 'status', 'content');
    expect(viewOf(device, 'sessions', session)).toBeUndefined();
  });

  it('is not changed by hiding a part of it', () => {
    const session = Object.freeze(sessionOf(1));
    viewOf(deviceOf(9, 'this-machine', 'status'), 'sessions', session);
    expect(session.title).not.toBeNull();
    expect(session.profile).not.toBeNull();
  });
});

describe('a device', () => {
  it.each<[Scope[], boolean]>([
    [['admin'], true],
    [['status', 'content', 'approve', 'control', 'ingest'], false],
    [[], false],
  ])('for one with the scopes %j: %s', (scopes, sees) => {
    for (const place of ['this-machine', 'elsewhere'] as const)
      expect(
        viewOf(deviceOf(9, place, ...scopes), 'devices', knownOf(1))
      ).toEqual(sees ? knownOf(1) : undefined);
  });
});

describe('the settings', () => {
  const settings = { hubId: HUB, alertMin: 10, takeoverMin: 30 };
  it.each<[string, Scope[], boolean]>([
    ['with status', ['status'], true],
    ['with everything else', ['content', 'control', 'admin'], false],
  ])('are for a device %s: %#', (_what, scopes, sees) => {
    for (const place of ['this-machine', 'elsewhere'] as const)
      expect(viewOf(deviceOf(9, place, ...scopes), 'settings', settings)).toBe(
        sees ? settings : undefined
      );
  });
});

describe('the conversation of a session', () => {
  const browser = {
    ...knownOf(9),
    scopes: ['status', 'content'] as Scope[],
  };
  const local = sessionOf(1, { sensitivity: 'local-only' });
  const full = sessionOf(1, { sensitivity: 'full' });

  it('is for a browser on this machine that sees the content', () => {
    expect(mayReadConversation(browser, local)).toBe(true);
    expect(mayReadConversation(browser, full)).toBe(true);
  });

  it.each([
    ['the command line, which has every scope', { client: 'cli' as const }],
    ['a kind that nobody knows', { client: 'other' as const }],
    ['a browser elsewhere', { place: 'elsewhere' as const }],
    ['one without content', { scopes: ['status'] as Scope[] }],
    ['one that gets no session', { scopes: ['content'] as Scope[] }],
  ])('is not for %s', (_, change) => {
    expect(mayReadConversation({ ...browser, ...change }, local)).toBe(false);
    expect(mayReadConversation({ ...browser, ...change }, full)).toBe(false);
  });
});
