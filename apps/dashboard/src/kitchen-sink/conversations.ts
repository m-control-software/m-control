import { signal } from '@angular/core';
import type {
  AgentSession,
  ConversationCall,
  ConversationEntry,
  ConversationQuestion,
  ConversationResult,
  ConversationSaid,
} from '@m-control/contracts';
import type { Act, Acted } from '../hub/act-on-session';
import type { Reason } from '../hub/conversation';
import type { OpenConversation } from '../session/open-session';
import { ago, session } from './sessions';

/** Made-up conversations for the kitchen sink: every sentence of the view of a session, and every form of a text. */

export interface MadeUpConversation {
  name: string;
  sessions: readonly AgentSession[];
  conversation: OpenConversation;
  isSilent?: boolean;
  /** It fills the window. */
  isWhole?: boolean;
  /** Its other side is shown. */
  isWholeStory?: boolean;
  /** One of the two buttons was pressed, and this came of it. null: nothing yet. */
  pressed?: [act: Act, acted: Acted | null];
}

let count = 0;
const entry = () => ({
  id: `made-up-entry-${++count}`,
  at: ago((60 - (count % 60)) * 60_000),
});
const said = (
  by: 'user' | 'agent',
  text: string,
  more: Partial<ConversationSaid> = {}
): ConversationSaid => ({
  kind: 'said',
  ...entry(),
  by,
  text,
  cut: 0,
  failed: false,
  ...more,
});
const call = (
  does: ConversationCall['does'],
  about: string | null,
  more: Partial<ConversationCall> = {}
): ConversationCall => ({
  kind: 'call',
  ...entry(),
  does,
  tool: 'mcp__notes__find',
  about,
  whole: null,
  cut: 0,
  questions: [],
  ...more,
});
function did(
  does: ConversationCall['does'],
  about: string | null,
  outcome: ConversationResult['outcome'] = 'ok',
  more: Partial<ConversationCall> = {}
): ConversationEntry[] {
  const one = call(does, about, more);
  return [one, { kind: 'result', ...entry(), of: one.id, outcome }];
}

const PROMPT = said('user', 'Move the build to workspaces, keep the scripts.');
const EVERY = [
  'read',
  'edit',
  'run',
  'search',
  'fetch',
  'delegate',
  'plan',
  'other',
  'ask',
] as const;
const OUTCOMES = ['ok', 'failed', 'refused', null] as const;
const STEPS: ConversationEntry[] = [
  PROMPT,
  ...EVERY.flatMap((does) =>
    OUTCOMES.flatMap((outcome) => did(does, 'package.json', outcome))
  ),
  ...['interrupted', 'summarised', 'too-large'].map((is) => ({
    kind: 'note' as const,
    ...entry(),
    is: is as 'interrupted',
  })),
  call('run', 'npm run build'),
];

const QUESTION: ConversationQuestion = {
  heading: 'Lockfile',
  text: 'The old lockfile is still used by the release script. Keep it?',
  choices: [
    {
      label: 'Keep it',
      description:
        'The release script goes on as it is. Two lockfiles have to be kept in step until it changes.',
    },
    { label: 'Delete it', description: 'I change the release script.' },
  ],
};
const ASK = call('ask', QUESTION.text, {
  questions: [QUESTION, { ...QUESTION, heading: null, choices: [] }],
  cut: 12_000,
});
const COMMAND = call('run', '# clean up', {
  whole:
    '# clean up\nrm -r build\nnpm run build && npm test -- storage --reporter=verbose',
  cut: 1,
});

const FORMS = `# Every form of a text

A paragraph with **bold**, *italic*, **bold with \`code\` in it** and \`code that is longer than it should be, as commands are\`.
Its second line. A link is [the docs](https://example.com/docs), and a picture is ![a](https://example.com/a.png).

## A table

| What | Before | After |
|---|---|---|
| The first drawing of everything that is on the page | 1,240 ms | 64 ms |
| One | **380 ms** | \`3 ms\` |

### Lists

1. The first one, which goes on
   in the next line:

   \`\`\`ts
   const everything = rows.map((row) => row.getBoundingClientRect().height).reduce((sum, one) => sum + one, 0);
   \`\`\`
2. The second one
   - with a point
     - and one in it
       - and the last

> A quote
> in two lines.

---

AWordThatNeverEnds${'AndGoesOn'.repeat(30)}

<button>Show the terminal</button>`;

const conversationOf = (
  entries: readonly ConversationEntry[],
  why: Reason | null = null,
  hasOlder = false
): OpenConversation => ({
  entries: signal(entries),
  why: signal(why),
  hasOlder: signal(hasOlder),
  isAskingOlder: signal(false),
  isAtEnd: true,
  askOlder: () => undefined,
  close: () => undefined,
});

const LONG = {
  project: 'quillbase-document-renderer-service',
  title: 'Tables overflow the page when a cell has more than one paragraph',
  branch: `feature/1482-rate-limit-headers-${'and-retry-after-'.repeat(4)}end`,
  profile: 'the second account of the print shop',
};
const asks = session({ status: 'awaiting-input', ...LONG });
const wants = (surface: AgentSession['surface']) =>
  session({ status: 'awaiting-permission', surface, project: 'gantry' });
const works = session({ status: 'working' });
const two = [
  session({
    status: 'awaiting-permission',
    statusSince: ago(1000),
    surface: 'desktop',
    verified: false,
    project: LONG.project,
  }),
  session({ status: 'awaiting-input', surface: 'vscode' }),
];
const WHY: Reason[] = [
  'reading',
  'no-conversation',
  'not-yet',
  'not-now',
  'fault',
  'not-allowed',
];

/** Every sentence below the two buttons. Of a program, the one with the longest name that it has. */
const PRESSED: NonNullable<MadeUpConversation['pressed']>[] = [
  ['window', null],
  ['folder', null],
  ...(
    [
      ...(['windows-terminal', 'vscode', 'desktop'] as const),
      ...(['console', 'file-manager'] as const),
    ] as const
  ).map((program): [Act, Acted] => [
    program === 'file-manager' ? 'folder' : 'window',
    { outcome: 'shown', program },
  ]),
  ...(['behind', 'asked'] as const).map((outcome): [Act, Acted] => [
    'window',
    { outcome, program: 'windows-terminal' },
  ]),
  ...(
    [
      ...([
        'not-found',
        'no-folder',
        'not-local',
        'ended',
        'not-here',
      ] as const),
      ...([
        'demo',
        'busy',
        'late',
        'failed',
        'unknown',
        'not-allowed',
      ] as const),
    ] as const
  ).map((outcome): [Act, Acted] => ['window', { outcome, program: null }]),
];

export const conversations: MadeUpConversation[] = [
  {
    name: 'question',
    sessions: [asks],
    conversation: conversationOf([
      PROMPT,
      ...did('read', 'package.json'),
      said('agent', 'The build runs in workspaces now.'),
      ASK,
    ]),
  },
  {
    name: 'question-elsewhere',
    sessions: [session({ status: 'awaiting-input', surface: null })],
    conversation: conversationOf([PROMPT]),
  },
  {
    name: 'permission',
    sessions: [wants('terminal')],
    conversation: conversationOf([PROMPT]),
  },
  {
    name: 'permission-open',
    sessions: [wants('desktop')],
    conversation: conversationOf([
      PROMPT,
      COMMAND,
      ...EVERY.map((does) => call(does, 'src/sync.ts')),
      call('plan', 'First', { whole: 'First **this**, then that.' }),
    ]),
  },
  {
    name: 'steps',
    sessions: [works],
    conversation: conversationOf(STEPS),
  },
  {
    name: 'earlier-steps',
    sessions: [works],
    conversation: conversationOf(did('run', 'npm test'), 'not-now', true),
  },
  {
    name: 'conversation',
    sessions: [session({ status: 'failed', surface: 'vscode' })],
    conversation: conversationOf(
      [
        PROMPT,
        said('agent', 'I look at it.', { cut: 1_234_567 }),
        ...did('read', 'a.ts'),
        said('agent', 'The service is overloaded.', { failed: true }),
      ],
      'fault',
      true
    ),
    isWholeStory: true,
  },
  {
    name: 'from-the-start',
    sessions: [session({ status: 'ended' })],
    conversation: conversationOf([PROMPT]),
    isWholeStory: true,
  },
  {
    name: 'forms',
    sessions: [session({ status: 'done' })],
    conversation: conversationOf([PROMPT, said('agent', FORMS)]),
  },
  ...WHY.map((why) => ({
    name: `why-${why}`,
    sessions: [works],
    conversation: conversationOf([], why),
  })),
  {
    name: 'nothing-in-the-newest-part',
    sessions: [works],
    conversation: conversationOf([], null, true),
  },
  {
    name: 'gone',
    sessions: [works],
    conversation: conversationOf([], 'gone'),
  },
  {
    name: 'silent',
    sessions: [asks],
    conversation: conversationOf([PROMPT, ASK]),
    isSilent: true,
  },
  {
    name: 'silent-before',
    sessions: [works],
    conversation: conversationOf([], 'reading'),
    isSilent: true,
  },
  {
    name: 'whole-window',
    sessions: [asks, ...two],
    conversation: conversationOf([PROMPT, ASK]),
    isWhole: true,
  },
  {
    name: 'whole-window-calm',
    sessions: [works],
    conversation: conversationOf([PROMPT]),
    isWhole: true,
  },
  {
    name: 'whole-window-silent',
    sessions: [works],
    conversation: conversationOf([PROMPT]),
    isWhole: true,
    isSilent: true,
  },
  ...PRESSED.map((pressed) => ({
    name: `pressed-${pressed[0]}-${pressed[1]?.outcome ?? 'waits'}-${pressed[1]?.program ?? ''}`,
    sessions: [asks],
    conversation: conversationOf([PROMPT, ASK]),
    pressed,
  })),
  {
    name: 'whole-window-pressed',
    sessions: [asks, ...two],
    conversation: conversationOf([PROMPT, ASK]),
    isWhole: true,
    pressed: ['window', { outcome: 'not-found', program: null }],
  },
  {
    name: 'whole-window-waits',
    sessions: [works],
    conversation: conversationOf([PROMPT]),
    isWhole: true,
    pressed: ['folder', null],
  },
];
