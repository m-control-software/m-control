import type { AgentSession, SessionStatus } from '@m-control/contracts';
import { SPOTS, STATUSES } from '@m-control/tokens';

/**
 * Made-up sessions for the kitchen sink: every status, and the texts that are the hardest to fit, next to
 * the longest times. The projects are those of the approved mockup. Nothing real gets in.
 */

/** The time stands still there, so that a picture is the same every time. */
export const NOW = Date.parse('2026-12-30T14:32:00Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
export const ago = (ms: number) => new Date(NOW - ms).toISOString();
/** The widest times that a tile shows. */
const LONGEST = 9 * HOUR + 59 * MIN;
export const LAST_HOUR = NOW - 59 * MIN;
export const LAST_NIGHT = NOW - LONGEST;

let count = 0;
type Part = Partial<AgentSession>;
export const session = (more: Part): AgentSession => ({
  hubId: 'made-up',
  id: `made-up-${++count}`,
  agent: 'claude',
  profile: null,
  surface: 'terminal',
  project: 'tidepool',
  title: 'Fix the flaky sync test',
  branch: 'main',
  status: 'working',
  statusSince: ago(LONGEST),
  statusSource: 'registry',
  verified: true,
  readAt: ago(59 * MIN),
  lastStatus: null,
  sensitivity: 'full',
  ...more,
});

const ALL = Object.keys(STATUSES) as SessionStatus[];
const WAITING = ALL.filter((status) => STATUSES[status].needsYou);
const AGENTS = ['claude', 'copilot', 'codex', 'grok-build'] as const;
const PLACES = ['terminal', 'vscode', 'desktop', null] as const;
const SOURCES = ['registry', 'hooks', 'log'] as const;
const WAS = [
  'starting',
  'working',
  'awaiting-permission',
  'awaiting-input',
  'idle',
  'done',
  'failed',
  null,
] as const;
const PROJECTS = [
  'tidepool',
  'gantry',
  'larkspur-api',
  'moss',
  'larkspur-web',
  'harbour',
];
const DOUBTS = [true, false] as const;

/** As a day looks: each status once, with short and long times. */
export const EVERY_STATUS = ALL.map((status, i) =>
  session({
    status,
    agent: AGENTS[i % 4],
    surface: PLACES[i % 3],
    project: PROJECTS[i % PROJECTS.length],
    branch: i % 3 ? 'feature/offline-queue' : 'main',
    statusSince: ago([8, 2, 6, 26][i % 4] * MIN),
    readAt: ago(2000),
    ...(status === 'unknown' && { statusSince: null }),
    // Longer than the hub is silent on the stages of a silent one: it keeps its own time there.
    ...(status === 'stale' && {
      statusSince: ago(3 * HOUR),
      readAt: ago(3 * HOUR),
      lastStatus: 'working',
    }),
  })
);

/** Everything that a tile can say, each text beside the longest one that can stand next to it. */
export const HARDEST = [
  ...ALL.map((status) => ({ status })),
  ...ALL.map((status) => ({ status, verified: false })),
  ...AGENTS.flatMap((agent) => PLACES.map((surface) => ({ agent, surface }))),
  ...WAITING.flatMap((status) =>
    PLACES.map((surface) => ({ status, surface }))
  ),
  ...SOURCES.flatMap((statusSource) =>
    DOUBTS.map((verified) => ({ statusSource, verified }))
  ),
  ...WAS.flatMap((lastStatus) =>
    DOUBTS.map((verified) => ({
      status: 'stale' as const,
      lastStatus,
      verified,
    }))
  ),
  // Nobody knows anything, and nobody knows since when.
  { project: null, title: null, branch: null, surface: null },
  {
    status: 'awaiting-permission',
    verified: false,
    project: null,
    title: null,
    branch: null,
    surface: null,
    statusSince: null,
  },
  // Names without an end.
  {
    project: 'quillbase-document-renderer-service',
    title: 'Tables overflow the page when a cell has more than one paragraph',
    branch: 'feature/1482-rate-limit-headers-and-retry-after',
  },
  {
    status: 'idle',
    project: 'atlas-of-small-and-of-large-things',
    title: 'Import from CSV with a header that nobody has written down',
  },
  // The label of a profile, in the line of the title.
  {
    profile: 'the second account of the print shop',
    title: 'Tables overflow the page when a cell has more than one paragraph',
  },
  { profile: 'work', title: null },
  // Letters of more than one sign.
  { project: '🚀'.repeat(24), branch: '👩‍💻'.repeat(24) },
  { project: 'zażółć-gęślą-jaźń-zażółć-gęślą-jaźń' },
  // Other times.
  { statusSince: ago(59_000), readAt: ago(59_000) },
  { statusSince: ago(59 * MIN), readAt: ago(9 * HOUR) },
  { statusSince: ago(47 * HOUR), readAt: ago(47 * HOUR) },
  { statusSince: ago(88 * 24 * HOUR), readAt: ago(88 * 24 * HOUR) },
].map((more) => session(more as Part));

/** What differs while the hub does not answer: what a session was, and the names. */
export const HARDEST_SILENT = HARDEST.filter(
  ({ surface, agent, project, profile }, i) =>
    i < 2 * ALL.length ||
    project !== 'tidepool' ||
    profile !== null ||
    (agent === 'grok-build' && surface === 'terminal')
);

/** As boards of as many as fit on one. The last one is filled up from the start. */
export function boardsOf(all: readonly AgentSession[], size: number) {
  const boards: AgentSession[][] = [];
  for (let from = 0; from < all.length; from += size)
    boards.push(
      Array.from({ length: size }, (_, i) => all[(from + i) % all.length])
    );
  return boards;
}

const many = (length: number) =>
  Array.from({ length }, (_, i) =>
    session({
      project: PROJECTS[i % PROJECTS.length],
      status: ALL[i % ALL.length],
      statusSince: ago(8 * MIN),
    })
  );
export const ONE = [session({ statusSince: ago(12 * MIN) })];
export const MOST = many(SPOTS.many);
/** One of those that have no spot waits, and nobody can say it of the ones after it. */
export const TOO_MANY = many(SPOTS.many + 1);
export const FAR_TOO_MANY = many(SPOTS.many * 5);

/** More waits than the lane has room for, with the longest words beside the longest times. */
export const WAITS = Array.from({ length: 9 }, (_, i) =>
  session({
    project: i % 2 ? 'quillbase-document-renderer-service' : 'gantry',
    title: 'Move the build to workspaces',
    status: WAITING[i % WAITING.length],
    surface: PLACES[i % PLACES.length],
    verified: i % 3 !== 0,
    statusSince: ago(LONGEST - i * MIN),
  })
);

/** The lane, in each of its cases. */
const calm = (...more: Part[]) => [
  ...many(2).map((one) => ({ ...one, status: 'working' as const })),
  session({ status: 'idle', project: 'harbour' }),
  session({ status: 'done', project: 'gantry' }),
  ...more.map(session),
];
const LONG = 'quillbase-document-renderer-service';
export const LANES: { name: string; sessions: readonly AgentSession[] }[] = [
  { name: 'Some wait', sessions: EVERY_STATUS },
  { name: 'One waits', sessions: calm({ status: 'awaiting-input' }) },
  {
    name: 'As many as there can be',
    sessions: Array.from({ length: 100 }, () =>
      session({ status: 'awaiting-input' })
    ),
  },
  { name: 'Nothing waits', sessions: calm() },
  {
    name: 'Nothing waits, and three cannot say',
    sessions: calm(
      { status: 'unknown', project: 'moss' },
      { status: 'stale', project: 'gantry', title: 'Smaller runner image' },
      { status: 'stale', project: LONG }
    ),
  },
  {
    name: 'Nothing waits, and more than three cannot say',
    sessions: calm(
      { status: 'unknown', project: 'moss' },
      { status: 'stale', project: 'gantry' },
      { status: 'stale', project: 'gantry' },
      { status: 'stale', project: null }
    ),
  },
  {
    name: 'Nobody can be read',
    sessions: [
      session({ status: 'stale' }),
      session({ status: 'unknown', project: 'moss' }),
    ],
  },
];
