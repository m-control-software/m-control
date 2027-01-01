import type { AgentSession, SessionStatus } from '@m-control/contracts';
import type { Process, RequestKind, Turn } from './facts';

/** A `dialog` is either a question of the agent, so `unknown`, or a `menu` of the user. */
export type KnownRequest = Exclude<RequestKind, 'dialog'> | 'menu';

/** All that decides the status. */
export interface Facts {
  readonly process: Process | null;
  readonly ended: boolean;
  /** Whether the reading is young enough to be told as what is now. */
  readonly fresh: boolean;
  readonly turn: Turn | null;
  readonly requests: readonly KnownRequest[] | null;
  /** The last turn came to its end, and nobody has seen its result. */
  readonly unread: boolean;
  readonly verified: boolean;
}

export interface Told {
  /** The row of the table that decided. */
  readonly row: number;
  readonly status: SessionStatus;
  readonly verified: boolean;
  readonly lastStatus: AgentSession['lastStatus'];
}

/** The process of the session is not there any more, whatever its file still says. */
export function isGone(process: Process | null): boolean {
  return process === 'gone' || process === 'replaced';
}

/**
 * The table of B-201: the first row that fits decides. An open request stands before every turn,
 * so that nothing hides a wait. A source that cannot see requests is `unknown` with a turn and
 * without one, because "working" and "idle" would say that it does not wait.
 *
 * `unknown` and `ended` claim nothing that could be a guess, so they are always verified.
 */
export function statusOf(facts: Facts): Told {
  const { requests, turn } = facts;
  const sure = facts.verified && facts.process !== 'unchecked';
  const tell = (
    row: number,
    status: SessionStatus,
    verified: boolean
  ): Told => ({ row, status, verified, lastStatus: null });

  if (!facts.fresh) {
    const last = statusOf({ ...facts, fresh: true });
    return {
      row: 2,
      status: 'stale',
      verified: last.verified,
      lastStatus: asLast(last.status),
    };
  }
  if (facts.ended || isGone(facts.process)) return tell(1, 'ended', true);

  if (requests?.includes('permission'))
    return tell(3, 'awaiting-permission', sure);
  if (requests?.includes('input')) return tell(4, 'awaiting-input', sure);
  if (requests?.includes('unknown')) return tell(5, 'awaiting-input', false);

  if (turn === 'failed') return tell(6, 'failed', sure);
  if (turn === 'starting') return tell(7, 'starting', sure);
  if (turn !== null && requests === null) return tell(8, 'unknown', true);
  if (requests?.includes('menu')) return tell(9, 'idle', false);
  if (turn === 'running') return tell(10, 'working', sure);
  if (turn === 'over')
    return facts.unread ? tell(11, 'done', sure) : tell(12, 'idle', sure);
  return tell(13, 'unknown', true);
}

/** What "stale" can name as the last status. The others say nothing that could be old. */
function asLast(status: SessionStatus): AgentSession['lastStatus'] {
  return status === 'stale' || status === 'unknown' || status === 'ended'
    ? null
    : status;
}
