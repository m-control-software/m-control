import type {
  AgentSession,
  Device,
  KnownDevice,
  Scope,
} from '@m-control/contracts';

/** Sessions and devices for the tests of the stream. */

export const HUB = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';

/** A UUID for a number, so that a test can name what it means. */
export const idOf = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const sessionOf = (
  n: number,
  more: Partial<AgentSession> = {}
): AgentSession => ({
  hubId: HUB,
  id: idOf(n),
  agent: 'claude',
  profile: 'work',
  surface: 'terminal',
  project: 'tidepool',
  title: 'Fix the flaky sync test',
  branch: 'main',
  status: 'working',
  statusSince: '2026-12-29T10:00:00.000Z',
  statusSource: 'registry',
  verified: true,
  readAt: '2026-12-29T10:00:00.000Z',
  lastStatus: null,
  sensitivity: 'local-only',
  ...more,
});

export const deviceOf = (
  n: number,
  place: Device['place'],
  ...scopes: Scope[]
): Device => ({ hubId: HUB, id: idOf(n), place, scopes });

export const knownOf = (n: number): KnownDevice => ({
  ...deviceOf(n, 'this-machine', 'status'),
  client: 'browser',
  createdAt: '2026-12-29T10:00:00.000Z',
});
