import type { ConversationEntry, SessionStatus } from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Item, storyOf } from '../src/session/steps';
import {
  cutWords,
  fromWords,
  openWords,
  placeWords,
  promptWords,
  silentWords,
  waitWords,
} from '../src/session/words';
import { entriesFrom } from './entries';

let make = entriesFrom();
beforeEach(() => (make = entriesFrom()));

const texts = (items: readonly Item[]) =>
  items.map((one) =>
    one.is === 'step' ? one.says : `${one.said.by}: ${one.said.text}`
  );
const stepsOf = (
  entries: ConversationEntry[],
  status: SessionStatus = 'working'
) => texts(storyOf(entries, status).steps);

describe('calls become short steps', () => {
  it('twelve files in a row are one step', () => {
    const files = [
      'package.json',
      ...Array.from({ length: 11 }, (_, i) => `src/${i}.ts`),
    ];
    expect(stepsOf(files.flatMap((file) => make.did('read', file)))).toEqual([
      'Read package.json and 11 more files.',
    ]);
  });

  it('sixty commands, one of which failed, are three steps', () => {
    const all = Array.from({ length: 60 }, (_, i) =>
      make.did('run', `npm run ${i + 1}`, i === 9 ? 'failed' : 'ok')
    );
    expect(stepsOf(all.flat())).toEqual([
      'Ran npm run 1 and 8 more commands.',
      'Ran npm run 10. It failed.',
      'Ran npm run 11 and 49 more commands.',
    ]);
  });

  it.each([
    ['one line', 'npm test\n', 'Ran npm test.'],
    ['a comment first', '\n# clean up.\n\n  rm -r build\n', 'Ran rm -r build.'],
    [
      'several lines',
      '# clean up.\nrm -r build\nnpm run build',
      'Ran rm -r build (more lines follow).',
    ],
    ['one comment', '# nothing.', 'Ran # nothing.'],
    ['only comments', '# one.\n# two.', 'Ran # one. (more lines follow).'],
    [
      'some thousand lines of comment before it',
      `# one.\n${'#\n'.repeat(3000)}ls`,
      'Ran # one. (more lines follow).',
    ],
    ['a long line', `# x\n${'y'.repeat(299)}😀`, `Ran ${'y'.repeat(299)}…`],
  ])('a command: %s', (_, command, says) => {
    const call = make.run(command);
    expect(stepsOf([call, make.ended(call)])).toEqual([says]);
  });

  it('a command of several lines, and others after it', () => {
    const [a, b] = [make.run('cd app\nnpm test'), make.run('ls')];
    expect(stepsOf([a, b, make.ended(a), make.ended(b)])).toEqual([
      'Ran cd app (more lines follow) and 1 more command.',
    ]);
    const failed = make.run('# look\ncd app\nnpm test');
    expect(stepsOf([failed, make.ended(failed, 'failed')])).toEqual([
      'Ran cd app (more lines follow). It failed.',
    ]);
  });

  it('results can come later, and in another order', () => {
    const [a, b] = [make.call('read', 'a.ts'), make.call('read', 'b.ts')];
    expect(stepsOf([a, b, make.ended(b), make.ended(a)])).toEqual([
      'Read a.ts and 1 more file.',
    ]);
  });

  it('what the agent says between two calls is no step and ends none', () => {
    expect(
      stepsOf([
        ...make.did('read', 'a.ts'),
        make.answer('Now the next one.'),
        ...make.did('read', 'b.ts'),
      ])
    ).toEqual(['Read a.ts and 1 more file.']);
  });

  it.each([
    ['one file', 'read', ['a.ts'], 'Read a.ts.'],
    ['the same file twice', 'read', ['a.ts', 'a.ts'], 'Read a.ts.'],
    [
      'two files that were edited',
      'edit',
      ['a.ts', 'b.ts'],
      'Edited a.ts and b.ts.',
    ],
    [
      'six of them',
      'edit',
      ['a', 'b', 'c', 'd', 'e', 'f'],
      'Edited a, b and 4 more files.',
    ],
    ['a file without a name', 'read', [null], 'Read a file.'],
    ['three without a name', 'edit', [null, null, null], 'Edited 3 files.'],
    [
      'one of two without a name',
      'read',
      ['a.ts', null],
      'Read a.ts and 1 more file.',
    ],
    ['a command', 'run', ['npm test'], 'Ran npm test.'],
    [
      'the same command twice',
      'run',
      ['npm test', 'npm test'],
      'Ran npm test and 1 more command.',
    ],
    ['a search', 'search', ['lockfile'], 'Searched for lockfile.'],
    ['two searches', 'search', ['a', 'b'], 'Searched for a and 1 more thing.'],
    [
      'a page',
      'fetch',
      ['https://example.com/'],
      'Looked up https://example.com/.',
    ],
    [
      'a helper',
      'delegate',
      ['Find the callers'],
      'Started a helper: Find the callers.',
    ],
    [
      'two helpers',
      'delegate',
      ['Find the callers', 'b'],
      'Started a helper: Find the callers and 1 more.',
    ],
    ['a list of what to do', 'plan', [null, null], 'Updated its plan.'],
    ['an answered question', 'ask', ['Keep it?'], 'Asked you: “Keep it?”.'],
  ] as const)('%s', (_what, does, abouts, says) => {
    expect(stepsOf(abouts.flatMap((about) => make.did(does, about)))).toEqual([
      says,
    ]);
  });

  it('a tool without a word has its name, and another tool is another step', () => {
    const use = (tool: string) => make.did('other', null, 'ok', { tool });
    expect(
      stepsOf([
        ...Array.from({ length: 4 }, () => use('mcp__notes__find')).flat(),
        ...use('mcp__notes__add'),
      ])
    ).toEqual(['Used mcp__notes__find 4 times.', 'Used mcp__notes__add.']);
  });

  it.each([
    ['run', 'refused', 'Wanted to run x. It was not allowed.'],
    ['run', null, 'Ran x. How it ended is not known.'],
    ['edit', 'failed', 'Tried to edit x. It failed.'],
    ['edit', 'refused', 'Wanted to edit x. It was not allowed.'],
    ['read', 'failed', 'Tried to read x. It failed.'],
    ['other', 'failed', 'Tried to use Tool. It failed.'],
    ['ask', 'refused', 'Asked you: “x”. You turned it down.'],
  ] as const)('%s, %s', (does, outcome, says) => {
    expect(stepsOf(make.did(does, 'x', outcome))).toEqual([says]);
  });

  it('a call without a result says so, and that it gets none when the turn is over', () => {
    const entries = [make.prompt('Go.'), make.run('npm test')];
    expect(stepsOf(entries)[1]).toBe('Running npm test. No result yet.');
    expect(stepsOf(entries, 'done')[1]).toBe('Ran npm test. It has no result.');
    expect(stepsOf(entries, 'ended')[1]).toBe(
      'Ran npm test. It has no result.'
    );
  });

  it('notes are steps', () => {
    expect(
      stepsOf([
        make.note('summarised'),
        make.note('too-large'),
        make.note('interrupted'),
      ])
    ).toEqual([
      'The agent has summarised the conversation here.',
      'A part here is too large to show.',
      'You interrupted.',
    ]);
  });

  it('no step says how long something took', () => {
    const says = stepsOf([
      ...make.did('run', 'x'),
      ...make.did('read', 'y'),
    ]).join();
    expect(says).not.toMatch(/\d+ ?(s|min|h)\b/);
  });
});

describe('the last turn', () => {
  it('begins with the last prompt, which has 200 characters at most', () => {
    const story = storyOf(
      [
        make.prompt('The first one.'),
        ...make.did('read', 'old.ts'),
        make.prompt('Now\nthis.'),
        ...make.did('read', 'new.ts'),
      ],
      'working'
    );
    expect(texts(story.steps)).toEqual([
      'You asked: “Now this.”',
      'Read new.ts.',
    ]);
    expect(story.isStartMissing).toBe(false);
    expect(promptWords('a'.repeat(300))).toBe(
      `You asked: “${'a'.repeat(199)}…”`
    );
    expect(promptWords(`${'a'.repeat(198)}😀b${'c'.repeat(9)}`)).toBe(
      `You asked: “${'a'.repeat(198)}…”`
    );
    expect(promptWords('a'.repeat(200))).not.toContain('…');
    expect(promptWords(`a${' '.repeat(1000)}b`)).toContain('…');
  });

  it('says when its prompt is not there', () => {
    expect(storyOf(make.did('read', 'a'), 'working').isStartMissing).toBe(true);
    expect(storyOf([], 'working').isStartMissing).toBe(false);
  });

  it('the answer is every text since the last call that has a result', () => {
    const open = make.run('npm test');
    const story = storyOf(
      [
        make.prompt(),
        make.answer('First I look.'),
        ...make.did('read', 'a'),
        make.answer('One.'),
        open,
        make.answer('Two.'),
      ],
      'working'
    );
    expect(story.answer.map(({ text }) => text)).toEqual(['One.', 'Two.']);
  });

  it('there is none while the agent goes on after its last text', () => {
    const story = storyOf(
      [make.prompt(), make.answer('First I look.'), ...make.did('read', 'a')],
      'working'
    );
    expect(story.answer).toEqual([]);
  });

  it('has the files that were edited, each once, and none that was not', () => {
    const story = storyOf(
      [
        ...make.did('edit', 'old.ts'),
        make.prompt(),
        ...make.did('edit', 'a.ts'),
        ...make.did('edit', 'b.ts'),
        ...make.did('edit', 'a.ts'),
        ...make.did('edit', 'c.ts', 'refused'),
        ...make.did('edit', 'd.ts', 'failed'),
        ...make.did('read', 'e.ts'),
        make.call('edit', 'f.ts'),
      ],
      'working'
    );
    expect(story.files).toEqual(['a.ts', 'b.ts']);
  });
});

const KEEP = {
  text: 'The old lockfile is still used. Keep it?',
  heading: 'Lockfile',
  choices: [
    { label: 'Keep it', description: 'The script goes on as it is.' },
    { label: 'Delete it', description: null },
  ],
};

describe('what is lit', () => {
  it('a permission, and the log has nothing', () => {
    const { tail, steps } = storyOf(
      [make.prompt(), ...make.did('run', 'x')],
      'awaiting-permission'
    );
    expect(tail).toEqual({ waits: 'permission', open: [], asks: [] });
    expect(steps).toHaveLength(2);
  });

  it('a permission, and every call without a result in this turn, which is no step then', () => {
    const open = [
      make.run('a\nb\nc'),
      make.call('edit', 'x.ts'),
      make.ask(KEEP),
    ];
    const before = make.run('left behind');
    const { tail, steps, all } = storyOf(
      [before, make.prompt(), ...make.did('run', 'x'), ...open],
      'awaiting-permission'
    );
    expect(tail).toEqual({ waits: 'permission', open, asks: [] });
    expect(texts(steps)).toEqual([
      expect.stringContaining('You asked'),
      'Ran x.',
    ]);
    expect(texts(all)[0]).toBe('Ran left behind. It has no result.');
  });

  it('a question, with the text before it', () => {
    const ask = make.ask(KEEP);
    const { tail, answer, steps } = storyOf(
      [
        make.prompt(),
        ...make.did('read', 'a'),
        make.answer('One.'),
        make.answer('Two.'),
        ask,
      ],
      'awaiting-input'
    );
    expect(tail).toEqual({ waits: 'answer', open: [], asks: [ask] });
    expect(answer).toHaveLength(2);
    expect(steps).toHaveLength(2);
  });

  it('a question that is not in the log', () => {
    expect(storyOf(make.did('read', 'a'), 'awaiting-input').tail).toEqual({
      waits: 'answer',
      open: [],
      asks: [],
    });
  });

  it.each(['working', 'starting', 'stale', 'unknown'] as const)(
    'nothing while it is %s, and a question is there in full',
    (status) => {
      const ask = make.ask(KEEP);
      expect(storyOf([make.run('x')], status).tail).toBeNull();
      expect(storyOf([ask], status).tail).toEqual({
        waits: null,
        open: [],
        asks: [ask],
      });
    }
  );

  it.each(['idle', 'done', 'failed', 'ended'] as const)(
    'nothing when it is %s, and a question without an answer is a step',
    (status) => {
      const { tail, steps } = storyOf([make.ask(KEEP)], status);
      expect(tail).toBeNull();
      expect(texts(steps)).toEqual([
        `Asked you: “${KEEP.text}”. It has no result.`,
      ]);
    }
  );
});

it('the whole conversation has every text in full, with the steps in between', () => {
  const entries = [
    make.prompt('One\ntwo.'),
    make.answer('I look.'),
    ...make.did('read', 'a'),
    ...make.did('read', 'b'),
    make.answer('Done.'),
    make.prompt('And now?'),
    make.note('interrupted'),
  ];
  expect(texts(storyOf(entries, 'idle').all)).toEqual([
    'user: One\ntwo.',
    'agent: I look.',
    'Read a and 1 more file.',
    'agent: Done.',
    'user: And now?',
    'You interrupted.',
  ]);
});

describe('the sentences about a session', () => {
  const at = { surface: 'terminal', verified: true } as const;
  it.each([
    [
      { ...at, status: 'awaiting-permission' },
      'Needs permission.',
      'The terminal shows for what.',
    ],
    [
      { ...at, status: 'awaiting-input' },
      'Needs an answer.',
      'The terminal shows the question.',
    ],
    [
      { ...at, status: 'awaiting-permission', surface: 'vscode' },
      'Needs permission.',
      'VS Code shows for what.',
    ],
    [
      { ...at, status: 'awaiting-input', surface: 'desktop' },
      'Needs an answer.',
      'The desktop app shows the question.',
    ],
    [
      { ...at, status: 'awaiting-permission', surface: null, verified: false },
      'Probably needs permission.',
      'The place where it runs shows for what.',
    ],
  ] as const)('%o', (session, is, where) => {
    expect(waitWords(session)).toEqual({ is, where });
  });

  it('where to answer, and where it runs', () => {
    expect(placeWords('awaiting-input', at)).toEqual({
      is: 'Answer in the terminal',
      more: 'm-control only watches this session, so it cannot answer for you.',
    });
    expect(placeWords('working', { surface: 'vscode' }).is).toBe(
      'Runs in VS Code'
    );
    expect(placeWords('ended', { surface: 'desktop' }).is).toBe(
      'It ran in the desktop app'
    );
    expect(placeWords('working', { surface: null }).is).toBe(
      'Where it runs is not known'
    );
  });

  it('who it is, a text that is cut, and the hub that is away', () => {
    expect(
      fromWords({ agent: 'claude', profile: 'work', surface: 'terminal' })
    ).toBe('Claude · work · Terminal');
    expect(fromWords({ agent: 'codex', profile: null, surface: null })).toBe(
      'Codex'
    );
    expect(cutWords(1)).toBe('The end is missing: 1 more character.');
    expect(cutWords(12_345)).toBe(
      'The end is missing: 12,345 more characters.'
    );
    expect(silentWords(null, 0)).toBe('The hub does not answer.');
  });

  it('an open call says what it is, and its whole text stands below it', () => {
    expect(openWords(make.run('a\nb'))).toBe('Run a command');
    expect(openWords(make.call('edit', 'a.ts'))).toBe('Edit: a.ts');
    expect(openWords(make.call('other', null, { tool: 'x' }))).toBe('Use x');
    expect(openWords(make.call('plan', 'p', { whole: 'p' }))).toBe(
      'Go on with this plan'
    );
  });
});
