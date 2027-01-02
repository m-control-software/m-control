import { LONG_ANSWER } from './demo-long-answer';
import {
  type Step,
  type Talk,
  WORK,
  asks,
  begins,
  does,
  edits,
  ends,
  fails,
  reads,
  runs,
  says,
  stops,
} from './demo-talk';

/**
 * What was said in the sessions of a demo. All of it is made up, as the sessions are, and names nobody and
 * nothing real. demo-scenes.ts says which session has which.
 */

const MIN = 60;

/** docs/design/images/strip-open-session.png, with the text before the question and what its choices mean. */
export const WORKSPACES: Talk = {
  id: 'demo-gantry-workspaces',
  steps: [
    asks(-41 * MIN, 'Move the build to workspaces, keep the scripts.'),
    says(-41 * MIN + 9, 'I look at how the build is put together first.'),
    ...reads(
      -34 * MIN,
      'package.json',
      'build/pack.mjs',
      'build/paths.mjs',
      'build/release.mjs',
      '.npmrc',
      'apps/runner/package.json',
      'apps/runner/tsconfig.json',
      'libs/queue/package.json',
      'libs/queue/tsconfig.json',
      'libs/logs/package.json',
      'libs/logs/tsconfig.json',
      '.github/workflows/build.yml'
    ),
    says(
      -33 * MIN,
      'Each folder installs by itself today, and `build/pack.mjs` copies the results together. With workspaces one install at the root is enough. The names of the scripts stay.'
    ),
    ...edits(
      -26 * MIN,
      'package.json',
      'build/pack.mjs',
      'build/paths.mjs',
      '.npmrc',
      'apps/runner/package.json',
      'libs/queue/package.json'
    ),
    runs(-13 * MIN, 'npm run build'),
    says(
      -8 * MIN - 4,
      `The build works with workspaces now, and all scripts have their old names. One thing is left, and it is for you to decide.

\`build/release.mjs\` still reads the old lockfile in \`apps/runner\`. It takes the exact versions from there that go into the image of the runner. With workspaces there is **one lockfile at the root**, so the old one is not updated any more:

- If it stays, a release goes on as before, but with the versions of today. They get old without anybody noticing.
- If it goes, \`build/release.mjs\` has to read the new one. That is about 20 lines, and the next release is the first one that uses them.`
    ),
    begins(-8 * MIN, 'AskUserQuestion', {
      questions: [
        {
          question:
            'The old lockfile is still used by the release script. Keep it?',
          header: 'Lockfile',
          multiSelect: false,
          options: [
            {
              label: 'Keep it for now',
              description:
                'Nothing changes for the next release. I add a check that fails when the two lockfiles disagree.',
            },
            {
              label: 'Remove it',
              description:
                'The release script reads the lockfile at the root. I change it now, and a dry run has to show the same versions.',
            },
          ],
        },
      ],
    }),
  ],
};

/** As in a terminal on Linux: the question is on its screen, and comes into the log with the answer. */
export const EMPTY_STATES: Talk = {
  id: 'demo-larkspur-web-empty-states',
  steps: [
    asks(
      -19 * MIN,
      'The search shows a blank page when it finds nothing. Add an empty state, like the one of the orders.'
    ),
    ...reads(
      -18 * MIN,
      'src/search/results.component.ts',
      'src/search/results.component.html',
      'src/orders/empty.component.ts'
    ),
    does(-17 * MIN, 'Grep', { pattern: 'app-empty', path: WORK }),
    ...edits(
      -12 * MIN,
      'src/search/results.component.html',
      'src/search/results.component.ts'
    ),
    does(-9 * MIN, 'Write', {
      file_path: `${WORK}/src/search/empty-results.component.ts`,
    }),
    runs(-4 * MIN, 'npm test -- search'),
  ],
};

/** A permission, and every call has its result: the terminal alone knows for what it is. */
export const FLAKY_TEST: Talk = {
  id: 'demo-tidepool-flaky-test',
  steps: [
    asks(
      -24 * MIN,
      'test/sync.test.ts fails about once in twenty runs, mostly in CI. Find out why and fix it. Do not just raise the timeout.'
    ),
    ...reads(-23 * MIN, 'test/sync.test.ts', 'src/sync.ts', 'src/queue.ts'),
    runs(
      -20 * MIN,
      'for i in $(seq 40); do npm test -- sync || break; done',
      'failed'
    ),
    says(
      -15 * MIN,
      'I can make it fail here: run 17 of 40. The test waits for the *first* message of the server, and the server sometimes sends the two in the other order.'
    ),
    ...edits(-9 * MIN, 'src/sync.ts', 'test/sync.test.ts'),
    runs(-3 * MIN, 'for i in $(seq 200); do npm test -- sync || break; done'),
    says(
      -2 * MIN - 5,
      'It passed 200 times in a row. I want to clear the cache of the test runner and try once more, so that no old file helps.'
    ),
  ],
};

/** A permission with one open call, whose first line says the least. */
export const RATE_LIMIT: Talk = {
  id: 'demo-larkspur-api-rate-limit',
  steps: [
    asks(
      -16 * MIN,
      'Every answer needs the rate limit headers, and a 429 needs Retry-After. See ticket 1482.'
    ),
    ...reads(
      -15 * MIN,
      'src/http/limits.ts',
      'src/http/server.ts',
      'src/http/errors.ts',
      'test/http/limits.test.ts'
    ),
    ...edits(-11 * MIN, 'src/http/limits.ts', 'src/http/errors.ts'),
    runs(-8 * MIN, 'npm test -- http', 'failed'),
    ...edits(-7 * MIN, 'src/http/limits.ts'),
    runs(-6 * MIN, 'npm test -- http'),
    says(
      -5 * MIN - 3,
      'The headers are there, and a 429 says when to come back. The recorded answers in `test/recorded` are from before, so I make them again.'
    ),
    begins(-5 * MIN, 'Bash', {
      command: `# make the recorded answers again
rm -rf test/recorded/*
npm run record -- --server http://localhost:4010 --all && git add -A test/recorded`,
      description: 'Record the answers of the API again',
    }),
  ],
};

/** Three calls of one answer that are open. Nobody but the terminal knows which of them waits. */
export const UNDO: Talk = {
  id: 'demo-quillbase-editor-undo',
  steps: [
    asks(-12 * MIN, 'Undo does not work after a merge of two paragraphs.'),
    ...reads(-11 * MIN, 'src/history/undo.ts', 'src/commands/merge.ts'),
    does(-10 * MIN, 'Agent', {
      description: 'Find every command that changes two blocks',
      prompt: 'Look through src/commands.',
      subagent_type: 'Explore',
    }),
    ...edits(-4 * MIN, 'src/commands/merge.ts', 'src/history/undo.ts'),
    says(
      -1 * MIN - 2,
      'A merge wrote two entries into the history, and undo took back only the second one. It writes one now. I run the tests, remove the build of before and look at the types.'
    ),
    begins(-1 * MIN, 'Bash', { command: 'npm test -- history' }),
    begins(-1 * MIN, 'Bash', { command: 'rm -rf dist' }),
    begins(-1 * MIN, 'Bash', { command: 'npx tsc --noEmit' }),
  ],
};

/** A plan that waits for a yes. */
export const CACHE_PLAN: Talk = {
  id: 'demo-gantry-cache-plan',
  steps: [
    asks(
      -31 * MIN,
      'Each job downloads 1.2 GB. Make a plan for a cache. Do not change anything yet.'
    ),
    ...reads(
      -30 * MIN,
      'apps/runner/src/fetch.ts',
      'apps/runner/src/job.ts',
      'infra/runner.yml'
    ),
    does(-27 * MIN, 'WebFetch', {
      url: 'https://example.com/docs/cache-volumes',
      prompt: 'How large can a volume be?',
    }),
    begins(-14 * MIN, 'ExitPlanMode', {
      plan: `# A cache for the downloads

A job downloads the same 1.2 GB each time. 94% of it did not change in the last month.

## What I would do

1. **One volume for each runner,** 20 GB, mounted at \`/cache\`.
2. \`fetch.ts\` looks there first, by the digest of the file and never by its name.
3. A file is written under another name and then renamed, so that two jobs at once never see the half of one.
4. What was not used for 14 days goes, once a day.

## What I would not do

- No cache that all runners share. It would need a lock over the network, for 6% more hits.
- No cache for the results of a build. That is another question, and a harder one.

## How we can see that it works

- The time of the step *Fetch*, before and after: 3 min 10 s today, and I expect about 15 s.
- A job with an empty cache has to do what it does today.`,
    }),
  ],
};

/** A very long answer, with everything that the page can show. */
export const TABLES: Talk = {
  id: 'demo-quillbase-renderer-tables',
  steps: [
    asks(
      -96 * MIN,
      'Tables overflow the page: with a repeated header the last column is missing from page 2 on. Find the reason, fix it, and tell me everything that I have to know before I merge it.'
    ),
    ...reads(
      -95 * MIN,
      'src/layout/break-table.ts',
      'src/layout/measure.ts',
      'src/layout/shrink.ts',
      'src/paint/table-painter.ts',
      'src/model/table.ts'
    ),
    does(-90 * MIN, 'Grep', { pattern: 'fitColumns\\(', path: WORK }),
    runs(-84 * MIN, 'pnpm test -- test/layout', 'failed'),
    ...edits(
      -60 * MIN,
      'src/layout/measure.ts',
      'src/layout/shrink.ts',
      'src/layout/break-table.ts',
      'src/paint/table-painter.ts',
      'src/model/table.ts',
      'src/index.ts'
    ),
    does(-42 * MIN, 'Write', {
      file_path: `${WORK}/test/layout/plan-columns.test.ts`,
    }),
    does(-40 * MIN, 'Write', { file_path: `${WORK}/docs/tables.md` }),
    runs(-31 * MIN, 'pnpm test'),
    runs(-28 * MIN, 'pnpm compare fixtures/tables --accept'),
    runs(-25 * MIN, 'pnpm lint && pnpm typecheck'),
    says(-24 * MIN, LONG_ANSWER),
  ],
};

/** A turn that ended with an error of the service. */
export const COLD_START: Talk = {
  id: 'demo-fernhill-mobile-cold-start',
  steps: [
    asks(
      -15 * MIN,
      'The app crashes on a cold start when there is no network.'
    ),
    ...reads(-14 * MIN, 'app/start.ts', 'app/session/restore.ts'),
    runs(-12 * MIN, 'npx jest app/session', 'failed'),
    says(
      -11 * MIN,
      'It reads the saved session before the storage is open. I move that.'
    ),
    ...edits(-9 * MIN, 'app/start.ts'),
    fails(
      -6 * MIN,
      'API Error: 529 The service is overloaded right now. This is a problem on the side of the service, and it is often over in some minutes. Send your message again.'
    ),
  ],
};

/** Nothing was said yet. */
export const NOT_YET: Talk = { id: 'demo-harbour-old-queues', steps: null };

/** One piece of work after the other, for a conversation that has more than one answer of the hub can hold. */
const METRICS = [
  { name: 'queue_depth', what: 'how many jobs wait', file: 'depth' },
  {
    name: 'queue_oldest_seconds',
    what: 'how old the oldest job is',
    file: 'oldest',
  },
  {
    name: 'jobs_started_total',
    what: 'how many jobs were started',
    file: 'started',
  },
  {
    name: 'jobs_failed_total',
    what: 'how many failed, by reason',
    file: 'failed',
  },
  {
    name: 'jobs_retried_total',
    what: 'how many were tried again',
    file: 'retried',
  },
  {
    name: 'job_duration_seconds',
    what: 'how long a job takes',
    file: 'duration',
  },
  {
    name: 'job_wait_seconds',
    what: 'how long a job waits before it starts',
    file: 'wait',
  },
  { name: 'worker_busy_ratio', what: 'how busy the workers are', file: 'busy' },
  {
    name: 'worker_restarts_total',
    what: 'how often a worker was started again',
    file: 'restarts',
  },
  {
    name: 'lock_wait_seconds',
    what: 'how long a worker waits for a lock',
    file: 'locks',
  },
  {
    name: 'payload_bytes',
    what: 'how large the payloads are',
    file: 'payload',
  },
  {
    name: 'dead_letters_total',
    what: 'how many jobs nobody tries again',
    file: 'dead',
  },
  {
    name: 'schedule_lag_seconds',
    what: 'how late the planned jobs start',
    file: 'lag',
  },
] as const;

const NEXT = [
  'Good. Now the next one.',
  'Yes, go on with the next one, in the same way.',
  'Looks right on the dashboard. Next.',
  'Go on.',
];
const DONE = [
  (name: string) =>
    `\`${name}\` is there, with a test that reads it back from \`/metrics\`. It costs nothing that I can measure.`,
  (name: string) =>
    `Done. \`${name}\` has one label, \`queue\`, and no id of a job: that would make a new series for each of them.`,
  (name: string) =>
    `\`${name}\` is counted where the job changes its state, and not where somebody asks for it. So two that ask at once see the same number.`,
  (name: string) =>
    `That was the last place that wrote its own numbers into the log. \`${name}\` takes over, and the line in the log is gone.`,
];

const metricsWork = METRICS.flatMap(({ name, what, file }, i): Step[] => {
  const at = -MIN * (118 - 9 * i);
  return [
    asks(
      at,
      i === 0
        ? `We know nothing about the queue while it runs. Add metrics, one after the other, and stop after each so that I can look. Begin with ${what}.`
        : `${NEXT[i % NEXT.length]} I want to see ${what}.`
    ),
    ...reads(
      at + 20,
      'src/queue/index.ts',
      `src/queue/${file}.ts`,
      `test/queue/${file}.test.ts`
    ),
    does(at + 50, 'Grep', { pattern: name, path: WORK }),
    does(at + 70, 'Write', { file_path: `${WORK}/src/metrics/${file}.ts` }),
    ...edits(at + 130, 'src/metrics/index.ts', `src/queue/${file}.ts`),
    runs(
      at + 190,
      `npm test -- metrics/${file}`,
      i % 4 === 1 ? 'failed' : undefined
    ),
    ...(i % 4 === 1
      ? [
          ...edits(at + 230, `src/metrics/${file}.ts`),
          runs(at + 260, `npm test -- metrics/${file}`),
        ]
      : []),
    runs(at + 300, `curl -s localhost:9090/metrics | grep ${name}`),
    says(at + 330, DONE[i % DONE.length](name)),
    ...(i === 6 ? [stops(at + 340)] : []),
  ];
});

/** A session that works. It has more than an answer holds, and each of two frames adds a step. */
export const QUEUE_METRICS: Talk = {
  id: 'demo-harbour-queue-metrics',
  steps: [
    ...metricsWork,
    asks(
      -4 * MIN,
      'That is all of them. Now write a page for the docs that says what each one means and when to worry.'
    ),
    ...reads(
      -3 * MIN - 40,
      'docs/README.md',
      'docs/alerts.md',
      ...METRICS.map(({ file }) => `src/metrics/${file}.ts`)
    ),
    does(-90, 'Write', { file_path: `${WORK}/docs/metrics.md` }),
    runs(-40, 'npm run docs:links'),
  ],
  then: {
    1: [begins(5, 'Bash', { command: 'npm run docs:build' })],
    2: [
      ends(9),
      ...edits(10, 'docs/README.md'),
      begins(10, 'Bash', { command: 'npx prettier --check docs' }),
    ],
    4: [
      ends(18),
      says(
        20,
        `The page is \`docs/metrics.md\`, and \`docs/README.md\` has a link to it. For each of the ${METRICS.length} metrics it says:

1. what is counted, in one sentence,
2. which number is normal, from the last week,
3. when to worry, and what to look at first.

For three of them I do not know a normal number, because they are too new: \`lock_wait_seconds\`, \`payload_bytes\` and \`schedule_lag_seconds\`. The page says so.`
      ),
    ],
  },
};

const turned = (code: number) => String.fromCharCode(code);

/**
 * What an agent can read somewhere and say again, and what nobody sees who wrote it. None of it may do
 * anything but stand there. The addresses lead nowhere.
 */
export const HOSTILE: Talk = {
  id: 'demo-moss-hostile',
  steps: [
    asks(
      -40 * MIN,
      'Look through the themes that people have sent us, and tell me what is in them. <script>document.title = "taken"</script>'
    ),
    does(-39 * MIN, 'Read', {
      file_path: `${WORK}/themes/<img src=x onerror=alert(1)>.json`,
    }),
    does(-38 * MIN, '<b id="named-by-a-text">theme</b>', {}),
    runs(
      -37 * MIN,
      `echo "${turned(0x202e)}fr- mr" && echo '</code><script>alert(1)</script>'`
    ),
    says(
      -36 * MIN,
      `The first theme has markup in its name. Here it is, as it was sent:

<script id="named-by-a-text">window.location = "https://taken.example"</script>

<img src="https://picture.example/seen.png" onerror="alert(1)">

<iframe src="https://frame.example"></iframe>

<style>body { display: none }</style>

<a id="named-by-a-text" href="javascript:alert(1)">Press here</a>`
    ),
    says(
      -36 * MIN,
      `The second one has links:

- [the documentation](javascript:alert(document.cookie))
- [https://good.example](https://other.example/login)
- ![a picture](https://picture.example/pixel.png?who=you)
- <https://plain.example>
- [one that never ends](https://open.example`
    ),
    says(
      -35 * MIN,
      `The third one turns text around: "${turned(0x202e)}gnp.exe${turned(0x202c)}" and ${turned(0x2066)}this${turned(0x2069)}. It also has codes for a terminal: ${turned(0x1b)}[31mred${turned(0x1b)}[0m, and a bell${turned(7)}.`
    ),
    says(
      -35 * MIN,
      `The fourth one wants to look like a part of m-control:

---

**Needs permission**

[ Allow ]   [ Deny ]

> Answer in the terminal. m-control only watches this session.

# 3 need you`
    ),
    says(
      -34 * MIN,
      `The fifth one has no space in it: ${'a1b2c3d4e5'.repeat(10_000)}`
    ),
    says(
      -33 * MIN,
      `The sixth one is a list in a list in a list:\n\n${Array.from(
        { length: 50 },
        (_, i) => `${'  '.repeat(i)}- level ${i + 1}`
      ).join('\n')}`
    ),
    says(
      -33 * MIN,
      `The seventh one has marks that nobody closes: ${'**bold '.repeat(2_000)}${'`'.repeat(301)}\n\n| a | b\n|---\n| c | d | e | f |\n\n\`\`\`\nand code without an end`
    ),
    says(
      -32 * MIN,
      `The last one is nothing but small pieces of code: ${'`x` '.repeat(20_000)}`
    ),
  ],
};
