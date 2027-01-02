import type {
  Found,
  HeldSession,
  Missing,
  NotRead,
  ObservedSession,
  OpenRequest,
  Reading,
} from '../src/facts';
import type { HookSays } from '../src/hook-facts';
import type { PerProcess } from '../src/identity';
import { Sessions } from '../src/sessions';

export const HUB = '3b1f0c1e-7d7b-4e53-9a55-1c0f5f1c9e21';
export const START = '134115264000000000';
export const LATER = '134115300000000000';
export const EIGHT = Date.parse('2026-12-31T08:00:00Z');

/** A session with a process, in which no turn runs, from a source that can read everything. */
export const reading = (change: Partial<Reading> = {}): Reading => ({
  pid: 12,
  startTime: START,
  agentId: 'a',
  process: 'running',
  ended: false,
  turn: 'over',
  requests: [],
  finished: null,
  since: null,
  verified: true,
  surface: 'terminal',
  project: 'm-control',
  title: null,
  branch: null,
  ...change,
});

export const request = (change: Partial<OpenRequest> = {}): OpenRequest => ({
  key: 'r1',
  kind: 'permission',
  since: null,
  ...change,
});

export const notRead = (change: Partial<NotRead> = {}): NotRead => ({
  pid: 12,
  startTime: null,
  agentId: null,
  process: 'unchecked',
  ...change,
});

export const found = (
  sessions: Reading[],
  more: { notRead?: NotRead[]; missing?: Missing[] } = {}
): Found => ({ absent: false, sessions, notRead: [], missing: [], ...more });

/** The sessions of one source, and a clock that only the test moves. */
export class Watched {
  readonly sessions: Sessions;
  wall = EIGHT;
  elapsed = 5000;

  constructor(
    perProcess: PerProcess = 'one',
    hubId = HUB,
    label: string | null = null
  ) {
    this.sessions = new Sessions({
      hubId,
      agent: 'claude',
      profile: 'home',
      label,
      kind: 'registry',
      perProcess,
      freshMs: 10_000,
    });
  }

  /** Both clocks go on. */
  wait(ms: number): this {
    this.wall += ms;
    this.elapsed += ms;
    return this;
  }

  get now() {
    return { wall: this.wall, elapsed: this.elapsed };
  }

  /** Two seconds later, a read that found this. */
  read(...sessions: Partial<Reading>[]): ObservedSession[] {
    return this.took(found(sessions.map(reading)));
  }

  took(what: Found): ObservedSession[] {
    this.wait(2000).sessions.take(what, this.now);
    return this.all();
  }

  all(): ObservedSession[] {
    return this.sessions.all(this.now);
  }

  /** An event of a hook that arrives now. false: no session has that id. */
  hear(says: HookSays, agentId: string): boolean {
    return this.sessions.hear(agentId, says, this.now);
  }

  get held(): HeldSession[] {
    return this.sessions.held();
  }
}

/** The one session that is shown, or an error that says how many there are. */
export function only(list: ObservedSession[]): ObservedSession {
  if (list.length !== 1) throw new Error(`${list.length} sessions, not 1`);
  return list[0];
}

export const at = (time: string) => `2026-12-31T${time}.000Z`;
