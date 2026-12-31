import type { AgentSession, SessionStatus } from '@m-control/contracts';
import {
  STATUSES,
  WAIT_LIMITS,
  durationText,
  readText,
  wordsOf,
} from '@m-control/tokens';

/** Every sentence that a tile says, and nothing else has one. */

const AGENT: Record<AgentSession['agent'], string> = {
  claude: 'Claude',
  copilot: 'Copilot',
  codex: 'Codex',
  'grok-build': 'Grok Build',
};
type Place = NonNullable<AgentSession['surface']>;
const PLACE: Record<Place, string> = {
  terminal: 'Terminal',
  vscode: 'VS Code',
  desktop: 'Desktop',
};
const ANSWER: Record<Place, Forms> = {
  terminal: ['Answer in the terminal'],
  vscode: ['Answer in VS Code'],
  desktop: ['Answer in the desktop app', 'Answer in the app'],
};
const SOURCE: Record<AgentSession['statusSource'], string> = {
  registry: 'Read from the registry',
  hooks: 'Read from hooks',
  log: 'Read from the event log',
};
/** What a status means, where that says more than what it was read from. */
const MEANS: Partial<Record<SessionStatus, string>> = {
  done: 'Finished its turn',
  failed: 'Stopped with an error',
  ended: 'The process is gone',
};

/**
 * A text of the page is never cut. These are its forms, each one shorter than the one before, and the
 * tile takes the first one that has room. The last one always has: `pnpm look` checks that.
 */
export type Forms = readonly [string, ...string[]];

export interface TileWords {
  /** The one that the tile shows. While the hub does not answer, that is not the one of the session. */
  status: SessionStatus;
  from: Forms;
  read: string;
  /** A name of the user, or what the tile says when there is none. */
  project: string | Forms;
  title: string;
  branch: string;
  words: Forms;
  /** The last line of a large tile. */
  last: Forms;
  /** For a compact tile, which has no last line: what the session was, while the hub does not answer. */
  was: string;
  /** Empty: nobody knows since when. */
  time: string;
  /** How much of the way to a takeover a wait has gone, in per cent. null: it does not wait. */
  waited: number | null;
  /** All of it, for a screen reader. */
  label: string;
}

/** What a tile needs to know besides its session. */
export interface Moment {
  now: number;
  /** When the hub was heard, if it does not answer now. null: it does. */
  silentSince: number | null;
}

const NO_PROJECT: Forms = ['Project unknown', 'No name', '?'];

const MIN_MS = 60_000;
const lower = (words: string) => words[0].toLowerCase() + words.slice(1);

/** "Last seen: probably working": what `stale` says, with `verified` about the status before it. */
function lastSeen(was: SessionStatus | null, verified: boolean): Forms {
  if (was === null) return ['Nothing was read before', 'Was: not known'];
  const inferred = !verified;
  return [
    `Last seen: ${lower(wordsOf(was, { inferred }))}`,
    `Was: ${STATUSES[was].short}${inferred ? '?' : ''}`,
  ];
}

/** The last line of a session that is read. */
function lastLine(session: AgentSession): Forms {
  const { status, surface, verified, statusSource, lastStatus } = session;
  if (status === 'stale') return lastSeen(lastStatus, verified);
  if (status === 'unknown')
    return ['It cannot say if it waits', 'Cannot say if it waits'];
  if (STATUSES[status].needsYou)
    return surface ? ANSWER[surface] : ['Answer where it runs'];
  if (!verified)
    return [statusSource === 'log' ? 'Inferred from the log' : 'Not confirmed'];
  return [MEANS[status] ?? SOURCE[statusSource]];
}

export function tileWords(session: AgentSession, moment: Moment): TileWords {
  const { now, silentSince } = moment;
  // Nobody knows now what it does. What was unknown before says that already.
  const isLost = silentSince !== null && session.status !== 'unknown';
  const status = isLost ? 'stale' : session.status;
  const { needsYou } = STATUSES[status];
  const inferred =
    !session.verified && status !== 'stale' && status !== 'unknown';
  const last =
    isLost && session.status !== 'stale'
      ? lastSeen(session.status, session.verified)
      : lastLine(session);

  /** In minutes, and never less than a second: a clock can be set back. */
  const since = (time: number) => Math.max(1000, now - time) / MIN_MS;
  const statusSince =
    session.statusSince === null ? null : Date.parse(session.statusSince);
  // No time is fresher than what it is about. What was not read before the hub went silent goes on from its
  // own time, and a reading is as old as it is, also when the hub was heard after it.
  const older = (time: number) => Math.min(time, silentSince ?? time);
  const isOwn = !isLost || session.status === 'stale';
  const own = statusSince === null ? null : older(statusSince);
  const timed = isOwn ? own : silentSince;
  const time = timed === null ? '' : durationText(since(timed));

  const words: Forms = [
    wordsOf(status, { inferred }),
    `${STATUSES[status].short}${inferred ? '?' : ''}`,
  ];
  const project = session.project ?? NO_PROJECT;
  const title = session.title ?? '';
  const branch = session.branch ?? '';
  const agent = AGENT[session.agent];
  const { surface } = session;
  return {
    status,
    from: surface ? [`${agent} · ${PLACE[surface]}`, agent] : [agent],
    read: readText(since(older(Date.parse(session.readAt)))),
    project,
    title,
    branch,
    words,
    last,
    was: isLost ? last.at(-1)! : '',
    time,
    waited: needsYou ? waitedPart(statusSince, now) : null,
    label: [
      typeof project === 'string' ? project : project[0],
      title,
      branch,
      words[0],
      last[0],
      time,
    ]
      .filter(Boolean)
      .join(', '),
  };
}

function waitedPart(since: number | null, now: number): number {
  if (since === null) return 0;
  const part = (now - since) / MIN_MS / WAIT_LIMITS.takeoverMin;
  return Math.floor(Math.min(1, Math.max(0, part)) * 100);
}

/** How many sessions of some kind there are among those that are not shown. */
export interface Hidden {
  waiting: number;
  unclear: number;
}

/** The last spot, when there are more sessions than spots. `hidden`: null while nobody can say. */
export function hiddenWords(count: number, hidden: Hidden | null) {
  return { is: `${count} not shown`, more: hidden ? about(count, hidden) : '' };
}
function about(count: number, { waiting, unclear }: Hidden): string {
  if (count === 1) {
    if (waiting) return 'It needs you.';
    return unclear ? 'It cannot say if it waits.' : 'It does not need you.';
  }
  if (waiting) return `${waiting} of them need${waiting === 1 ? 's' : ''} you.`;
  if (unclear)
    return `${unclear} of them cannot say if ${unclear === 1 ? 'it waits' : 'they wait'}.`;
  return 'None of them needs you.';
}
