import type { AgentSession } from '@m-control/contracts';

// What a source says about a session. `null` always means that the
// source cannot say, and never "no" or "none".

/**
 * - `running`: the PID is there, and its start time is the one of the session.
 * - `unchecked`: the PID is there, and the start time could not be compared.
 * - `gone`: the PID is not there.
 * - `replaced`: the PID is there with another start time, so it is another program.
 */
export const PROCESS = ['running', 'unchecked', 'gone', 'replaced'] as const;
export type Process = (typeof PROCESS)[number];

/** `failed`: the last turn ended in a failure, and none runs. */
export const TURN = ['starting', 'running', 'over', 'failed'] as const;
export type Turn = (typeof TURN)[number];

/**
 * - `unknown`: the session waits, and the source does not know for what.
 * - `dialog`: something is open that can be a question of the agent or a menu of the user.
 */
export const REQUEST = ['permission', 'input', 'unknown', 'dialog'] as const;
export type RequestKind = (typeof REQUEST)[number];

export interface OpenRequest {
  /** Its own in the session, and the same in every read. */
  readonly key: string;
  readonly kind: RequestKind;
  /** ISO 8601 in UTC, as every time here. */
  readonly since: string | null;
}

/** What tells a session from every other one of its source. */
export interface Parts {
  readonly pid: number | null;
  /** As text, because a FILETIME has more digits than a number holds. Compared, never read. */
  readonly startTime: string | null;
  /** The id that the agent gives its session. */
  readonly agentId: string | null;
}

/** What a source says about one session in one read that worked. */
export interface Reading extends Parts {
  /** null: the source knows no process, as for a session in the cloud. */
  readonly process: Process | null;
  /** The source itself says that the session is over. Only this ends one without a process. */
  readonly ended: boolean;
  /** Also `running` while a helper of the agent works: its work is part of the session. */
  readonly turn: Turn | null;
  /** Empty: none is open. null: the source cannot see requests. */
  readonly requests: readonly OpenRequest[] | null;
  /** Whether the last turn came to its end by itself. */
  readonly finished: boolean | null;
  /** Since when the session is as it is. */
  readonly since: string | null;
  /** false: the source infers what it says, such as from a log. */
  readonly verified: boolean;
  // Only passed on.
  readonly surface: AgentSession['surface'];
  readonly project: string | null;
  readonly title: string | null;
  readonly branch: string | null;
}

/** "This one is there, and I could not read it", with the parts that the source has. */
export interface NotRead extends Parts {
  readonly process: Process | null;
}
