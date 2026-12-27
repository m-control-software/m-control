/** One agent session, cut down to what a tile shows. The real model is B-104. */
export type Status =
  | 'starting'
  | 'working'
  | 'permission'
  | 'input'
  | 'idle'
  | 'done'
  | 'failed'
  | 'stale'
  | 'ended'
  | 'unknown';

export interface Session {
  readonly id: string;
  readonly repo: string;
  readonly branch: string;
  readonly title: string;
  readonly agent: string;
  readonly at: string;
  readonly status: Status;
  /** Minutes in this status. */
  readonly minutes: number | null;
  readonly sub: string;
  readonly read: string;
  readonly likely?: boolean;
}

/** Minutes: the wait bar runs from 0 to TAKE. */
export const TAKE = 30;

const WORD: Record<Status, string> = {
  starting: 'Starting',
  working: 'Working',
  permission: 'Needs permission',
  input: 'Needs an answer',
  idle: 'Idle',
  done: 'Done, not read',
  failed: 'Failed',
  stale: 'No reading',
  ended: 'Ended',
  unknown: 'Status unknown',
};

export const isNeed = (s: Session): boolean =>
  s.status === 'permission' || s.status === 'input';

export const word = (s: Session): string =>
  s.likely ? `Probably ${WORD[s.status].toLowerCase()}` : WORD[s.status];

export const age = (m: number | null): string =>
  m === null ? '' : m < 1 ? `${Math.round(m * 60)} s` : `${m} min`;

export const waitPercent = (m: number | null): number =>
  Math.min(100, ((m ?? 0) / TAKE) * 100);

export const byWait = (list: readonly Session[]): Session[] =>
  list.filter(isNeed).sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0));

export const count = (list: readonly Session[], status: Status): number =>
  list.filter((s) => s.status === status).length;

export const readClearly = (list: readonly Session[]): string =>
  `${list.length - count(list, 'stale') - count(list, 'unknown')} of ${list.length} read clearly`;

/** The classes of a tile, as in the mockup. */
export function tileClass(s: Session, join: boolean): string {
  const need = isNeed(s);
  return [
    'tile',
    `t-${s.status}`,
    need && 'need',
    need && (s.minutes ?? 0) < 3 && 'fresh',
    join && 'join',
  ]
    .filter(Boolean)
    .join(' ');
}
