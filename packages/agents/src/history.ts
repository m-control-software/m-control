import type { SessionStatus } from '@m-control/contracts';
import type { OpenRequest, Process, Reading, Turn } from './facts';
import { type Facts, isGone, type KnownRequest, statusOf } from './status';

// What only the model knows about a session, because it takes more than one reading.

/** One moment, by two clocks. */
export interface Moment {
  /** The clock of the day, in ms since 1970. People see it, and it can be set to any time. */
  readonly wall: number;
  /** A clock that only runs forward, in ms. It can stand still while the machine sleeps. */
  readonly elapsed: number;
}

export interface KnownOpenRequest {
  readonly key: string;
  readonly kind: KnownRequest;
  readonly since: number | null;
}

/** The last turn of which the source said anything. */
type LastTurn =
  | { readonly is: Exclude<Turn, 'over'> }
  | {
      readonly is: 'over';
      readonly since: number | null;
      /** It was not over yet at the first look at this session. */
      readonly seenToEnd: boolean;
      readonly finished: boolean | null;
    };

/** What is known of a session after its last good reading. */
export interface Seen {
  readonly at: Moment;
  readonly reading: Reading;
  readonly facts: Omit<Facts, 'fresh'>;
  readonly requests: readonly KnownOpenRequest[] | null;
  readonly lastTurn: LastTurn | null;
  readonly status: SessionStatus;
  readonly statusSince: number | null;
}

const ms = (time: string | null) => (time === null ? null : Date.parse(time));

/** The requests that wait for the user. A menu that he opened himself is none. */
export const waits = <R extends { readonly kind: KnownRequest }>(
  requests: readonly R[] | null
): R[] => requests?.filter((r) => r.kind !== 'menu') ?? [];

/** Takes one more reading. `before` is undefined at the first look. */
export function follow(
  before: Seen | undefined,
  reading: Reading,
  at: Moment
): Seen {
  const requests =
    reading.requests?.map((r) => known(before, r, reading, at)) ?? null;
  const lastTurn = turnAfter(before, reading, requests);
  const facts = {
    process: processOf(reading),
    ended: reading.ended,
    turn: reading.turn,
    requests: requests?.map((r) => r.kind) ?? null,
    unread: isUnread(lastTurn),
    verified: reading.verified,
  };
  const { status } = statusOf({ ...facts, fresh: true });
  return {
    at,
    reading,
    facts,
    requests,
    lastTurn,
    status,
    statusSince: sinceWhen(
      before,
      reading,
      facts.process,
      requests,
      status,
      at
    ),
  };
}

/** Without a start time to compare, a PID that is there can belong to any program. */
function processOf({ pid, startTime, process }: Reading): Process | null {
  if (pid === null) return null;
  return isGone(process) || (process === 'running' && startTime !== null)
    ? process
    : 'unchecked';
}

function known(
  before: Seen | undefined,
  request: OpenRequest,
  reading: Reading,
  at: Moment
): KnownOpenRequest {
  const { key } = request;
  const open = before?.requests?.find((r) => r.key === key);
  const firstSeen = open
    ? open.since
    : (ms(reading.since) ?? (before ? at.wall : null));
  return {
    key,
    kind: request.kind === 'dialog' ? dialogIs(before) : request.kind,
    since: ms(request.since) ?? firstSeen,
  };
}

/**
 * A dialog that opened while a turn ran stopped that turn, so the agent waits, for as long as it
 * is open. Any other one is a menu of the user.
 */
function dialogIs(before: Seen | undefined): KnownRequest {
  return before?.lastTurn?.is === 'running' ? 'unknown' : 'menu';
}

function turnAfter(
  before: Seen | undefined,
  { turn, since, finished }: Reading,
  requests: Seen['requests']
): LastTurn | null {
  const last = before?.lastTurn ?? null;
  // Whoever waits is in a turn, whatever the source says about that. So a dialog that stopped a
  // turn stays a question until it is closed.
  if (waits(requests).length > 0) return { is: 'running' };
  if (turn === null) return last;
  if (turn !== 'over') return { is: turn };

  // While a menu is open and after it was closed, the time of the reading is about the menu.
  const isMenuOpen = Boolean(requests?.length);
  const overSince = isMenuOpen ? null : ms(since);
  if (last?.is !== 'over')
    return {
      is: turn,
      since: overSince,
      // Not at the first look: what was over before is not news.
      seenToEnd: last !== null,
      finished,
    };
  if (last.since !== null && overSince !== null && last.since !== overSince)
    return { is: turn, since: overSince, seenToEnd: true, finished };
  return {
    is: turn,
    since: isMenuOpen ? null : (last.since ?? overSince),
    seenToEnd: last.seenToEnd,
    finished: finished ?? last.finished,
  };
}

/**
 * Whether the last turn finished and no prompt came after it. Whether anybody has read the answer is not
 * known, so no word on a screen says it (B-140).
 *
 * **Decided by the owner on 2026-12-31 (B-201):** the status `done` appears only when a source says
 * that the agent finished: a hook, or the end of the log. It goes with the next turn and with the
 * end of the session. "Not known" is not enough, because a turn also ends with Esc or an error.
 */
function isUnread(turn: LastTurn | null): boolean {
  return turn?.is === 'over' && turn.seenToEnd && turn.finished === true;
}

function sinceWhen(
  before: Seen | undefined,
  reading: Reading,
  process: Process | null,
  requests: Seen['requests'],
  status: SessionStatus,
  at: Moment
): number | null {
  // The time in the file of a killed session is from when it still lived.
  if (isGone(process)) return at.wall;
  const open = waits(requests);
  if (open.length > 0 && status !== 'ended') {
    const times = open.flatMap((r) => r.since ?? []);
    return times.length > 0 ? Math.min(...times) : null;
  }
  const said = ms(reading.since);
  if (said !== null || !before) return said;
  return before.status === status ? before.statusSince : at.wall;
}
