import type { SessionStatus } from '@m-control/contracts';
import type { Parts, Process, Reading } from '../src/facts';

/**
 * The six situations of B-201, and two requests at once, as facts and what a tile has to show for
 * them. **Every item that brings a reader runs this table on its recording** (B-109 and B-203 for
 * Claude, then B-204 to B-206): what the reader makes of a recorded situation has to be shown as
 * the column of its kind of source says. That is where "for every agent" becomes true.
 */

/**
 * - `everything`: it sees the process and the requests, as Claude's registry.
 * - `blind`: it cannot see requests, as Grok Build 2.x.
 * - `no process`: it knows only what the agent says, as hooks or a session in the cloud.
 */
export const KINDS = ['everything', 'blind', 'no process'] as const;
export type Kind = (typeof KINDS)[number];

export interface Shown {
  status: SessionStatus;
  /** null: the source cannot see requests. */
  open: number | null;
  lastStatus?: SessionStatus;
}

export interface Step {
  /**
   * What the source says of the session, on top of a process that runs and no turn. A process
   * alone: the session is not in the list any more, and this is what is left of its process.
   */
  says: Partial<Omit<Reading, keyof Parts>> | { missing: Process };
  /** One for all kinds, or one for each. */
  shows: Shown | Record<Kind, Shown>;
}

const permission = {
  key: 'p',
  kind: 'permission',
  since: '2026-12-31T07:55:00.000Z',
} as const;
const question = {
  key: 'q',
  kind: 'input',
  since: '2026-12-31T07:58:00.000Z',
} as const;

const unknown: Shown = { status: 'unknown', open: null };
const seen = (shown: Shown): Record<Kind, Shown> => ({
  everything: shown,
  blind: unknown,
  'no process': shown,
});
const working = seen({ status: 'working', open: 0 });
const waiting = seen({ status: 'awaiting-permission', open: 1 });

const ended: Shown = { status: 'ended', open: 0 };
/** Nobody tells a source without a process that one was killed, so its reading gets old. */
const endedFrom = (
  lastStatus: SessionStatus,
  open: number
): Record<Kind, Shown> => ({
  everything: ended,
  blind: ended,
  'no process': { status: 'stale', lastStatus, open },
});

export const SITUATIONS: Record<string, Step[]> = {
  working: [{ says: { turn: 'running' }, shows: working }],
  waiting: [
    { says: { turn: 'running', requests: [permission] }, shows: waiting },
  ],
  idle: [{ says: { turn: 'over' }, shows: seen({ status: 'idle', open: 0 }) }],
  'killed, and its file is gone': [
    { says: { turn: 'running' }, shows: working },
    { says: { missing: 'gone' }, shows: endedFrom('working', 0) },
  ],
  'killed, and its file still says that it works': [
    { says: { turn: 'running' }, shows: working },
    {
      says: { turn: 'running', process: 'gone' },
      shows: endedFrom('working', 0),
    },
  ],
  'reused PID': [
    { says: { turn: 'running', requests: [permission] }, shows: waiting },
    {
      says: { turn: 'running', requests: [permission], process: 'replaced' },
      shows: endedFrom('awaiting-permission', 1),
    },
  ],
  // A helper works and the session waits for it: its source hands the work in as a running turn.
  subagent: [{ says: { turn: 'running' }, shows: working }],
  'a request of a subagent': [
    { says: { turn: 'running', requests: [permission] }, shows: waiting },
  ],
  'two requests': [
    {
      says: { turn: 'running', requests: [permission, question] },
      shows: seen({ status: 'awaiting-permission', open: 2 }),
    },
    {
      says: { turn: 'running', requests: [question] },
      shows: seen({ status: 'awaiting-input', open: 1 }),
    },
  ],
};
