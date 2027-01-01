import type { AgentSession, SessionStatus } from '@m-control/contracts';
import { STATUSES, durationText, wordsOf } from '@m-control/tokens';
import { type Forms, PLACE } from '../tile/words';

/** Every sentence that the lane says: about all sessions together, and about each one that waits. */

export interface LaneWords {
  /** How many wait for the user. With none, the heading says so. */
  waiting: number;
  head: string;
  more: readonly string[];
}

/** What a session does that needs nothing, in the order in which the lane names it. */
const DOES = ['working', 'starting', 'idle', 'done', 'failed'] as const;

const isUnclear = ({ status }: AgentSession) =>
  status === 'stale' || status === 'unknown';

/** Nothing is calm that nobody can read, so whoever cannot say if it waits is named. */
export function laneWords(all: readonly AgentSession[]): LaneWords {
  const waiting = all.filter(({ status }) => STATUSES[status].needsYou).length;
  const unclear = all.filter(isUnclear);
  const clearly = `${all.length - unclear.length} of ${all.length} read clearly`;
  if (waiting > 0)
    return {
      waiting,
      head: waiting === 1 ? 'needs you' : 'need you',
      more: [clearly],
    };
  if (unclear.length === all.length)
    return {
      waiting,
      head: 'Can’t tell',
      more: [
        all.length === 1
          ? 'The only session cannot be read.'
          : `None of ${all.length} sessions can be read.`,
      ],
    };
  const having = (status: SessionStatus) =>
    all.filter((one) => one.status === status).length;
  const does = DOES.filter(having)
    .map((status) => `${having(status)} ${status}`)
    .join(', ');
  return {
    waiting,
    head: 'Nothing needs you',
    more: [
      `${does && `${does}. `}${clearly}.`,
      ...(unclear.length > 0
        ? [
            `${asStart(listed(namesOf(unclear, all)))} cannot say if ${unclear.length === 1 ? 'it waits' : 'they wait'}. Look there yourself.`,
          ]
        : []),
    ],
  };
}

/** A name of the user is never written in another way. */
const asStart = (text: string) => text.replace(/^a session/, 'A session');

const listed = (names: readonly string[]) =>
  names.length === 1
    ? names[0]
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * By the project, and also by the title where the project has more than one session. More than three are
 * counted: "gantry (2)". docs/design/README.md, "Layout per screen".
 */
function namesOf(some: readonly AgentSession[], all: readonly AgentSession[]) {
  const countOf = (project: AgentSession['project']) =>
    some.filter((one) => one.project === project).length;
  if (some.length > 3)
    return [...new Set(some.map(({ project }) => project))].map((project) => {
      const count = countOf(project);
      if (project === null) return nameless(count);
      return count > 1 ? `${project} (${count})` : project;
    });
  return some.map((one) => nameOf(one, all));
}
function nameOf(
  { project, title }: AgentSession,
  all: readonly AgentSession[]
): string {
  const isOneOfMany = all.filter((one) => one.project === project).length > 1;
  if (project === null) return title ?? nameless(1);
  return isOneOfMany && title ? `${project} (${title})` : project;
}
const nameless = (count: number) =>
  count === 1 ? 'a session without a name' : `${count} sessions without a name`;

/** What the lane says of one session that waits. */
export interface WaitWords {
  time: string;
  /** A name of the user, which can lose its middle. */
  name: string;
  says: Forms;
  /** All of it, for a screen reader. */
  label: string;
}

export function waitRow(
  session: AgentSession,
  all: readonly AgentSession[],
  now: number
): WaitWords {
  const { status, verified, statusSince, surface } = session;
  const inferred = !verified;
  const time =
    statusSince === null
      ? ''
      : durationText(Math.max(1000, now - Date.parse(statusSince)) / 60_000);
  const name = asStart(nameOf(session, all));
  const words = wordsOf(status, { inferred });
  const short = `${STATUSES[status].short}${inferred ? '?' : ''}`;
  const place = surface && PLACE[surface];
  return {
    time,
    name,
    says: place
      ? [`${words} · ${place}`, words, `${short} · ${place}`, short]
      : [words, short],
    label: [name, words, place, time].filter(Boolean).join(', '),
  };
}

export const moreWait = (count: number) =>
  `and ${count} more ${count === 1 ? 'waits' : 'wait'}`;

/** "Newest · Needs permission · Terminal", and shorter: which of the waits it is always stays. */
export function lineForms(which: string, says: Forms): Forms {
  if (!which) return says;
  const [first, ...rest] = says.map((one) => `${which} · ${one}`);
  return [first, ...rest, which];
}
