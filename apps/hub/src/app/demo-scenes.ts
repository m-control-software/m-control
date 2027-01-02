import type { AgentSession } from '@m-control/contracts';
import {
  CACHE_PLAN,
  COLD_START,
  EMPTY_STATES,
  FLAKY_TEST,
  HOSTILE,
  NOT_YET,
  QUEUE_METRICS,
  RATE_LIMIT,
  TABLES,
  UNDO,
  WORKSPACES,
} from './demo-conversations';
import type { Talk } from './demo-talk';

/**
 * What a demo hub shows. Everything here is made up: the projects are those of the approved mockup
 * (docs/design/mockup.html). Nothing real gets in, and no client or employer is named.
 */

/** A session as a scene has it. Its hub, its id and its times come from demo.ts. */
export type MadeUp = Omit<
  AgentSession,
  'hubId' | 'id' | 'statusSince' | 'readAt'
> & {
  /** For how many seconds it has its status when the frame comes that brings it. null: not known. */
  age: number | null;
};

/**
 * What a frame changes: the place of a session in `first`, counted from 1, and what is new. null: it
 * is gone. Only the last ones may go: whoever comes back is the last on the board, and the order has
 * to be the same after every round.
 */
export type Frame = Record<number, Partial<MadeUp> | null>;

export interface Scene {
  first: readonly MadeUp[];
  /** What comes after it, in turn. */
  then?: readonly Frame[];
  /**
   * What was said in a session, by its place in `first`, counted from 1. One that is not here is of an
   * agent whose conversations nobody can read.
   */
  talks?: Readonly<Record<number, Talk>>;
}

const MIN = 60;

const working: MadeUp = {
  agent: 'claude',
  profile: null,
  surface: 'terminal',
  project: 'tidepool',
  title: 'Fix the flaky sync test',
  branch: 'main',
  status: 'working',
  statusSource: 'registry',
  verified: true,
  lastStatus: null,
  sensitivity: 'full',
  age: 0,
};
const like = (more: Partial<MadeUp>): MadeUp => ({ ...working, ...more });

/** The eight tiles of docs/design/images/strip-two-waiting.png. Two config folders of Claude Code have a label. */
const DAY = [
  like({ profile: 'private', status: 'awaiting-permission', age: 2 * MIN }),
  like({
    profile: 'private',
    title: 'Offline queue for uploads',
    branch: 'feature/offline-queue',
    age: 12 * MIN,
  }),
  like({
    agent: 'copilot',
    surface: 'vscode',
    project: 'larkspur-api',
    title: 'Rate limit headers',
    branch: 'feature/1482-rate-limit-headers-and-retry-after',
    statusSource: 'log',
    age: 7 * MIN,
  }),
  like({
    agent: 'copilot',
    project: 'larkspur-web',
    title: 'Empty states for search',
    branch: 'feature/empty-states',
    status: 'done',
    statusSource: 'log',
    age: 3 * MIN,
  }),
  like({
    agent: 'codex',
    project: 'gantry',
    title: 'Move the build to workspaces',
    branch: 'chore/workspaces',
    status: 'awaiting-input',
    statusSource: 'hooks',
    age: 8 * MIN,
  }),
  like({
    profile: 'work',
    surface: 'vscode',
    project: 'gantry',
    title: 'Smaller runner image',
    branch: 'infra/runner-image',
    status: 'stale',
    lastStatus: 'working',
    sensitivity: 'local-only',
    age: 9 * MIN,
  }),
  like({
    profile: 'work',
    surface: 'desktop',
    project: 'quillbase-document-renderer-service',
    title: 'Tables overflow the page',
    branch: 'fix/table-overflow',
    status: 'idle',
    age: 26 * MIN,
  }),
  like({
    agent: 'grok-build',
    project: 'moss',
    title: 'Theme switcher',
    status: 'unknown',
    statusSource: 'log',
    sensitivity: 'status-only',
    age: null,
  }),
];

/** Five seconds between them, so a whole round takes half a minute. */
const DAY_THEN: Frame[] = [
  // The permission is given.
  { 1: { status: 'working', age: 0 } },
  // Another one asks, and the process of the last one is gone.
  {
    2: { status: 'awaiting-input', age: 0 },
    8: { status: 'ended', verified: true, age: 0 },
  },
  { 3: { status: 'done', age: 0 }, 8: null },
  // The answer is given, and another one gets new work.
  { 4: { status: 'working', age: 0 }, 5: { status: 'working', age: 0 } },
  // That one fails, and the one that could not be read is read again.
  {
    4: { status: 'failed', age: 0 },
    6: { status: 'working', lastStatus: null, age: 0 },
  },
];

/** Twelve more than in DAY, which is all that the design has places for. */
const TWENTY = [
  ...DAY,
  like({ title: 'Release notes for 2.4', status: 'idle', age: 41 * MIN }),
  like({
    surface: 'vscode',
    project: 'larkspur-api',
    title: 'Pagination contract tests',
    age: 2 * MIN,
  }),
  like({
    surface: 'vscode',
    project: 'larkspur-web',
    title: 'Keyboard shortcuts',
    branch: 'feature/shortcuts',
    status: 'idle',
    age: 33 * MIN,
  }),
  like({
    agent: 'copilot',
    surface: 'vscode',
    project: 'quillbase-editor',
    title: 'Paste keeps the formatting',
    branch: 'fix/paste',
    statusSource: 'log',
    age: 5 * MIN,
  }),
  like({
    surface: 'desktop',
    project: 'quillbase-editor',
    title: 'Undo after a merge',
    branch: 'fix/undo',
    status: 'awaiting-permission',
    age: 1 * MIN,
  }),
  like({
    agent: 'grok-build',
    project: 'moss',
    title: 'Icon set clean-up',
    branch: 'chore/icons',
    statusSource: 'log',
    verified: false,
    age: 8 * MIN,
  }),
  like({
    agent: 'codex',
    project: 'fernhill-mobile',
    title: 'Crash on cold start',
    branch: 'fix/cold-start',
    status: 'failed',
    statusSource: 'hooks',
    age: 6 * MIN,
  }),
  like({
    agent: 'codex',
    project: 'harbour',
    title: 'Metrics for the queue',
    branch: 'feature/queue-metrics',
    status: 'starting',
    age: 6,
  }),
  like({
    project: 'harbour',
    title: 'Retry a failed job',
    branch: 'feature/retry',
    age: 65 * MIN,
  }),
  like({
    agent: 'copilot',
    project: 'fernhill-mobile',
    title: 'Dark mode for the settings',
    branch: 'feature/dark-settings',
    status: 'done',
    statusSource: 'log',
    age: 14 * MIN,
  }),
  like({
    project: 'harbour',
    title: 'Clean up old queues',
    branch: 'chore/old-queues',
    status: 'stale',
    lastStatus: 'idle',
    age: 3 * 60 * MIN,
  }),
  like({
    project: 'gantry',
    title: 'Cache the downloads',
    branch: 'infra/cache',
    status: 'awaiting-input',
    age: 24 * MIN,
  }),
];

/** Every value that a tile has to show, and each field that can be missing. */
const EVERY_STATUS = [
  like({ title: 'Starting', status: 'starting', age: 6 }),
  like({ title: 'Working', age: 12 * MIN }),
  like({
    title: 'Probably working',
    agent: 'grok-build',
    statusSource: 'log',
    verified: false,
    age: 8 * MIN,
  }),
  like({
    title: 'Needs permission',
    surface: 'vscode',
    status: 'awaiting-permission',
    age: 2 * MIN,
  }),
  like({
    title: 'Needs an answer',
    agent: 'codex',
    statusSource: 'hooks',
    status: 'awaiting-input',
    age: 8 * MIN,
  }),
  like({
    title: 'Idle',
    surface: 'desktop',
    status: 'idle',
    age: 26 * MIN,
  }),
  like({
    title: 'Done',
    agent: 'copilot',
    statusSource: 'log',
    status: 'done',
    age: 3 * MIN,
  }),
  like({ title: 'Failed', status: 'failed', age: 6 * MIN }),
  like({ title: 'Ended', status: 'ended', age: 2 * MIN }),
  like({
    title: 'Unknown',
    agent: 'grok-build',
    statusSource: 'log',
    status: 'unknown',
    age: null,
  }),
  ...(
    [
      'starting',
      'working',
      'awaiting-permission',
      'awaiting-input',
      'idle',
      'done',
      'failed',
      null,
    ] as const
  ).map((lastStatus) =>
    like({
      title: `Not read, and it was ${lastStatus ?? 'not known'} before`,
      status: 'stale',
      lastStatus,
      age: 9 * MIN,
    })
  ),
  like({
    title: null,
    branch: null,
    surface: null,
    project: null,
    age: null,
  }),
  like({
    profile: 'work',
    title: null,
    branch: null,
    status: 'awaiting-permission',
    sensitivity: 'status-only',
    age: 31 * MIN,
  }),
];

/** Names that do not fit: with places to break, without one, and with wide letters. */
const LONG_NAMES = [
  like({
    profile: 'the second account of the print shop',
    project: 'quillbase-document-renderer-service-for-print-and-web',
    title:
      'Tables that are wider than the page lose their last column when the header repeats on the next one',
    branch:
      'fix/4711-tables-overflow-the-page-when-the-header-row-repeats-on-the-next-page',
    status: 'awaiting-permission',
    age: 2 * MIN,
  }),
  like({
    project: 'larkspur-api',
    title: 'Rate limit headers',
    branch: 'feature/1482-rate-limit-headers-and-retry-after',
    age: 7 * MIN,
  }),
  like({
    project: 'fernhillmobileapplicationwithoutanyplacetobreakaline',
    title: 'Crashoncoldstartwithoutanyplacetobreakthelineeither',
    branch: 'averylongbranchwithoutaslashoradashthatnobodycouldbreak',
    status: 'failed',
    age: 26 * 60 * MIN,
  }),
  like({
    project: 'MWMWMWMWMWMWMWMWMWMWMWMWMWMW',
    title: 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    branch: 'MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM',
    status: 'stale',
    lastStatus: 'awaiting-permission',
    age: 11 * 60 * MIN,
  }),
  like({
    project: 'żółw-i-gęś',
    title: 'Übergrößenträger, naïve façade, smørrebrød og æbleskiver',
    branch: 'feature/zażółć-gęślą-jaźń',
    status: 'done',
    age: 72 * 60 * MIN,
  }),
  like({ project: 'a', title: 'b', branch: 'c', status: 'idle', age: 1 }),
];

/** For the view of an open session: one of everything that it has to show. Six of them wait. */
const OPEN_SESSION = [
  like({
    project: 'gantry',
    title: 'Move the build to workspaces',
    branch: 'chore/workspaces',
    status: 'awaiting-input',
    age: 8 * MIN,
  }),
  like({
    project: 'gantry',
    title: 'Cache the downloads',
    branch: 'infra/cache',
    status: 'awaiting-permission',
    age: 14 * MIN,
  }),
  like({
    project: 'larkspur-web',
    title: 'Empty states for search',
    branch: 'feature/empty-states',
    status: 'awaiting-input',
    age: 3 * MIN,
  }),
  like({
    profile: 'private',
    title: 'Fix the flaky sync test',
    status: 'awaiting-permission',
    age: 2 * MIN,
  }),
  like({
    surface: 'vscode',
    project: 'larkspur-api',
    title: 'Rate limit headers',
    branch: 'feature/1482-rate-limit-headers-and-retry-after',
    status: 'awaiting-permission',
    age: 5 * MIN,
  }),
  like({
    surface: 'desktop',
    project: 'quillbase-editor',
    title: 'Undo after a merge',
    branch: 'fix/undo',
    status: 'awaiting-permission',
    age: 1 * MIN,
  }),
  like({
    profile: 'work',
    project: 'quillbase-document-renderer-service',
    title: 'Tables overflow the page',
    branch: 'fix/table-overflow',
    status: 'done',
    age: 24 * MIN,
  }),
  like({
    project: 'harbour',
    title: 'Metrics for the queue',
    branch: 'feature/queue-metrics',
    age: 4 * MIN,
  }),
  like({
    project: 'fernhill-mobile',
    title: 'Crash on cold start',
    branch: 'fix/cold-start',
    status: 'failed',
    age: 6 * MIN,
  }),
  like({
    project: 'moss',
    title: 'Themes that people have sent',
    branch: 'chore/themes',
    status: 'idle',
    age: 32 * MIN,
  }),
  like({
    agent: 'copilot',
    surface: 'vscode',
    project: 'larkspur-web',
    title: 'Keyboard shortcuts',
    branch: 'feature/shortcuts',
    statusSource: 'log',
    age: 9 * MIN,
  }),
  like({
    project: 'harbour',
    title: 'Clean up old queues',
    branch: 'chore/old-queues',
    status: 'idle',
    age: 2 * MIN,
  }),
];

const OPEN_SESSION_THEN: Frame[] = [
  // Only the conversation of the one that works goes on, in the first two.
  {},
  {},
  // A wait that begins while another session is open.
  { 11: { status: 'awaiting-input', age: 0 } },
  { 8: { status: 'done', age: 0 } },
];

export const SCENES = {
  day: {
    first: DAY,
    then: DAY_THEN,
    talks: { 1: FLAKY_TEST, 5: WORKSPACES, 7: TABLES },
  },
  one: { first: DAY.slice(0, 1) },
  twenty: { first: TWENTY },
  empty: { first: [] },
  'every-status': { first: EVERY_STATUS },
  'long-names': { first: LONG_NAMES },
  'open-session': {
    first: OPEN_SESSION,
    then: OPEN_SESSION_THEN,
    talks: {
      1: WORKSPACES,
      2: CACHE_PLAN,
      3: EMPTY_STATES,
      4: FLAKY_TEST,
      5: RATE_LIMIT,
      6: UNDO,
      7: TABLES,
      8: QUEUE_METRICS,
      9: COLD_START,
      10: HOSTILE,
      12: NOT_YET,
    },
  },
} as const satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;
