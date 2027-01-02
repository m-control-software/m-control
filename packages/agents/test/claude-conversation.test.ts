import { CONVERSATION_LIMITS, ConversationEntry } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import { entriesIn, LIMITS, textOf } from '../src/claude-conversation';
import {
  added,
  calls,
  FOLDER,
  gave,
  ofAgent,
  ofUser,
  prompt,
  says,
  text,
  TIME,
} from './log-lines';
import { lineOf, MARK, Recording } from './recording';

/** What a line says. Every entry goes through the contract. */
const read = (line: string, place = 700) => {
  const entries = entriesIn(line, place);
  for (const entry of entries)
    expect(ConversationEntry.parse(entry)).toEqual(entry);
  return entries;
};
/** The one entry of a line, for a look at some of its fields. */
const one = (line: string) => {
  const entries = read(line);
  expect(entries).toHaveLength(1);
  return entries[0];
};
const words = (line: string) =>
  read(line).map((entry) => (entry.kind === 'said' ? entry.text : entry.kind));

it('has the limits of the contract', () => {
  expect(LIMITS).toEqual(CONVERSATION_LIMITS);
});

describe('what the agent says', () => {
  it('is a message of it, by its place in the log', () => {
    expect(read(says('Both are **done**.\n\nAnything else?'))).toEqual([
      {
        kind: 'said',
        id: '700.0',
        at: TIME,
        by: 'agent',
        text: 'Both are **done**.\n\nAnything else?',
        cut: 0,
        failed: false,
      },
    ]);
  });

  it('is there without its time when that is none', () => {
    for (const timestamp of [undefined, 'soon', 5, '1970-01-01T00:00:00Z'])
      expect(one(says('x', { timestamp }))).toMatchObject({ at: null });
  });

  it('is the error that ended a turn, and says so', () => {
    const line = says('API Error: 500', { isApiErrorMessage: true });
    expect(one(line)).toMatchObject({
      by: 'agent',
      text: 'API Error: 500',
      failed: true,
    });
  });

  // One line for each part, as Claude Code writes them.
  it('is an answer in three lines, of which the thinking is nothing', () => {
    const thinking = { type: 'thinking', thinking: MARK, signature: MARK };
    const lines = [
      ofAgent(thinking),
      says('I look at it.'),
      calls('Read', { file_path: `${FOLDER}/a.ts` }),
    ];
    const entries = lines.flatMap((line, i) => read(line, i * 1000));
    expect(entries.map(({ kind, id }) => [kind, id])).toEqual([
      ['said', '1000.0'],
      ['call', 'toolu_1'],
    ]);
    expect(JSON.stringify(entries)).not.toContain(MARK);
  });

  it('has each part of a line in its order, with an id of its own', () => {
    const content = [text('a'), { type: 'thinking' }, text('b'), text(' \n')];
    const line = ofAgent(null, { message: { content } });
    expect(read(line).map(({ id }) => id)).toEqual(['700.0', '700.2']);
  });

  it('can be one text and no list', () => {
    expect(words(ofAgent(null, { message: { content: 'x' } }))).toEqual(['x']);
  });
});

describe('what the agent calls', () => {
  const call = {
    kind: 'call',
    id: 'toolu_1',
    at: TIME,
    about: null,
    whole: null,
    cut: 0,
    questions: [],
  };
  const file = { file_path: `${FOLDER}/src/sync.ts` };
  const about = 'src/sync.ts';
  const rows: [string, object, object][] = [
    ['Read', file, { does: 'read', about }],
    ['Write', { ...file, content: MARK }, { does: 'edit', about }],
    [
      'Edit',
      { ...file, old_string: MARK, new_string: MARK, replace_all: false },
      { does: 'edit', about },
    ],
    [
      'NotebookEdit',
      { notebook_path: `${FOLDER}/a.ipynb`, new_source: MARK },
      { does: 'edit', about: 'a.ipynb' },
    ],
    [
      'Bash',
      { command: 'npm test', description: MARK },
      { does: 'run', about: 'npm test', whole: 'npm test' },
    ],
    [
      'PowerShell',
      { command: 'Get-Item .', description: MARK },
      { does: 'run', about: 'Get-Item .', whole: 'Get-Item .' },
    ],
    [
      'Grep',
      { pattern: 'retry\\(', path: MARK },
      { does: 'search', about: 'retry\\(' },
    ],
    ['Glob', { pattern: '**/*.ts' }, { does: 'search', about: '**/*.ts' }],
    [
      'WebFetch',
      { url: 'https://example.com/a', prompt: MARK },
      { does: 'fetch', about: 'https://example.com/a' },
    ],
    [
      'WebSearch',
      { query: 'angular signals' },
      { does: 'fetch', about: 'angular signals' },
    ],
    [
      'Agent',
      { description: 'Look around', prompt: MARK, subagent_type: MARK },
      { does: 'delegate', about: 'Look around' },
    ],
    [
      'Task',
      { description: 'Look around', prompt: MARK },
      { does: 'delegate', about: 'Look around' },
    ],
    [
      'ExitPlanMode',
      { plan: '# The plan\n\n1. One', planFilePath: MARK },
      { does: 'plan', about: '# The plan', whole: '# The plan\n\n1. One' },
    ],
    ['TodoWrite', { todos: [{ content: MARK }] }, { does: 'plan' }],
    ['mcp__notes__find', { query: MARK }, { does: 'other' }],
    // A name that every object has.
    ['constructor', { file_path: MARK }, { does: 'other' }],
  ];

  it.each(rows)(
    '%s: what it does, and nothing else of its input',
    (tool, input, right) => {
      const entry = one(calls(tool, { ...input, [MARK]: MARK }));
      expect(entry).toEqual({ ...call, tool, ...right });
    }
  );

  it('is what the first line says, and the whole command', () => {
    const command = '\n# clean up\r\nrm -r build\r\nnpm run build';
    expect(one(calls('Bash', { command }))).toMatchObject({
      about: '# clean up',
      whole: '\n# clean up\nrm -r build\nnpm run build',
    });
  });

  it('is a question, with its choices and what they mean', () => {
    const input = {
      questions: [
        {
          question: 'Which format should it be?\nBoth work.',
          header: 'Format',
          multiSelect: false,
          options: [
            { label: 'Both', description: 'Larger.', preview: MARK },
            { label: 'One' },
          ],
        },
        { question: 'When?', options: MARK },
      ],
    };
    expect(one(calls('AskUserQuestion', input))).toEqual({
      ...call,
      tool: 'AskUserQuestion',
      does: 'ask',
      about: 'Which format should it be?',
      questions: [
        {
          text: 'Which format should it be?\nBoth work.',
          heading: 'Format',
          choices: [
            { label: 'Both', description: 'Larger.' },
            { label: 'One', description: null },
          ],
        },
        { text: 'When?', heading: null, choices: [] },
      ],
    });
  });

  it('says null for a field of another kind', () => {
    for (const command of [['rm', MARK], { a: MARK }, 5, '', ' ', undefined]) {
      const entry = one(calls('Bash', { command }));
      expect(entry).toEqual({ ...call, tool: 'Bash', does: 'run' });
    }
    for (const input of [undefined, null, MARK, [MARK]]) {
      const entry = one(calls('Read', input));
      expect(entry).toEqual({ ...call, tool: 'Read', does: 'read' });
      const ask = one(calls('AskUserQuestion', input));
      expect(ask).toMatchObject({ does: 'ask', about: null, questions: [] });
    }
    for (const questions of [MARK, [MARK, null, { question: [MARK] }]])
      expect(one(calls('AskUserQuestion', { questions }))).toMatchObject({
        about: null,
        questions: [],
      });
    const options = [MARK, { label: 5 }, { label: 'Yes', description: 5 }];
    const asked = { questions: [{ question: 'Really?', options }] };
    expect(one(calls('AskUserQuestion', asked))).toMatchObject({
      questions: [{ choices: [{ label: 'Yes', description: null }] }],
    });
  });

  it('has a name also when the log has none, and an id', () => {
    for (const name of [undefined, 5, ''])
      expect(one(calls(name, {}))).toMatchObject({ does: 'other', tool: '?' });
    for (const id of [null, 5, '', '../../x', 'x'.repeat(101)])
      expect(one(calls('Read', {}, id))).toMatchObject({ id: '700.0' });
    const longest = 'x'.repeat(100);
    expect(one(calls('Read', {}, longest))).toMatchObject({ id: longest });
  });
});

describe('how a call ended', () => {
  const outcome = (part: object, more: object = {}) =>
    one(gave('toolu_9', part as never, more as never));

  it('is told with the id of the call, and nothing of what the tool gave', () => {
    const line = gave(
      'toolu_9',
      { content: [{ type: 'text', text: MARK }], is_error: false },
      { toolUseResult: { stdout: MARK } }
    );
    expect(read(line)).toEqual([
      { kind: 'result', id: '700.0', at: TIME, of: 'toolu_9', outcome: 'ok' },
    ]);
  });

  it('is well, a failure, or a no of the user', () => {
    const denied = { toolDenialKind: 'user-rejected' };
    expect(outcome({})).toMatchObject({ outcome: 'ok' });
    expect(outcome({ is_error: true })).toMatchObject({ outcome: 'failed' });
    expect(outcome({ is_error: 'x' })).toMatchObject({ outcome: null });
    expect(outcome({ is_error: null })).toMatchObject({ outcome: null });
    expect(outcome({ is_error: true }, denied)).toMatchObject({
      outcome: 'refused',
    });
    expect(outcome({ is_error: false }, denied)).toMatchObject({
      outcome: 'ok',
    });
  });

  it('is nothing without the id of a call', () => {
    for (const of of [undefined, 5, '', '../x'])
      expect(read(gave(of ?? null))).toEqual([]);
  });
});

describe('what the user said', () => {
  it('is a prompt that he typed', () => {
    expect(read(prompt('Why is it red?'))).toEqual([
      {
        kind: 'said',
        id: '700.0',
        at: TIME,
        by: 'user',
        text: 'Why is it red?',
        cut: 0,
        failed: false,
      },
    ]);
  });

  it('is one message with the texts between its pictures, and nothing of those', () => {
    const picture = { type: 'image', source: { type: 'base64', data: MARK } };
    const line = prompt([
      picture,
      text('Look at this.'),
      picture,
      text('And at that.'),
    ]);
    expect(read(line)).toMatchObject([
      { id: '700.1', text: 'Look at this.\nAnd at that.' },
    ]);
    expect(read(prompt([picture]))).toEqual([]);
  });

  it('is no line that is known to be from Claude Code itself', () => {
    const origin = { kind: 'task-notification' };
    expect(read(ofUser('Look here.', { origin }))).toEqual([]);
  });

  // A prompt that vanishes is worse than one line too many.
  it('is a line from a place that nobody knows, unless it begins with a tag of Claude Code', () => {
    for (const origin of [{ kind: 'some-phone' }, {}, 'x', { kind: 5 }]) {
      expect(words(ofUser('Go on.', { origin }))).toEqual(['Go on.']);
      const notice = '<task-notification>x</task-notification>';
      expect(read(ofUser(notice, { origin }))).toEqual([]);
      const queued = { type: 'queued_command', prompt: 'Go on.', origin };
      expect(words(added(queued))).toEqual(['Go on.']);
    }
  });

  const TAGS = [
    'task-notification',
    'system-reminder',
    'local-command-stdout',
    'local-command-stderr',
    'local-command-caveat',
    'command-name',
    'command-message',
    'command-args',
    'bash-input',
    'bash-stdout',
    'bash-stderr',
  ];
  it('is a line that does not say who it is from, unless it begins with a tag of Claude Code', () => {
    expect(words(ofUser('Go on.'))).toEqual(['Go on.']);
    expect(words(ofUser('Go on.', { origin: null }))).toEqual(['Go on.']);
    for (const tag of TAGS) {
      expect(read(ofUser(`<${tag}>x</${tag}>`)), tag).toEqual([]);
      expect(read(ofUser(` \n<${tag}>x</${tag}>`)), tag).toEqual([]);
      const inside = `Why <${tag}>?`;
      expect(words(ofUser(inside)), tag).toEqual([inside]);
    }
    expect(words(ofUser('<div>x</div>'))).toEqual(['<div>x</div>']);
  });

  it('has his own words when he typed a tag himself', () => {
    const typed = '<system-reminder>What is this?';
    expect(words(prompt(typed))).toEqual([typed]);
    expect(words(prompt('<command-name>x'))).toEqual(['<command-name>x']);
  });

  it('is a prompt that he typed while a turn ran', () => {
    const queued = { type: 'queued_command', prompt: 'Use port 4000.' };
    const human = { ...queued, origin: { kind: 'human' } };
    expect(read(added(human, { rendered: [{ content: MARK }] }))).toMatchObject(
      [{ kind: 'said', id: '700.0', by: 'user', text: 'Use port 4000.' }]
    );
    const parts = {
      ...human,
      prompt: [text('a'), { type: 'image', data: MARK }],
    };
    expect(words(added(parts))).toEqual(['a']);
    const notice = { ...queued, origin: { kind: 'task-notification' } };
    expect(read(added(notice))).toEqual([]);
    expect(read(added({ ...human, type: 'file' }))).toEqual([]);
    for (const nothing of [null, MARK, [], {}])
      expect(read(added(nothing))).toEqual([]);
  });

  it('is a command of his own as he typed it', () => {
    const command = (args: string) =>
      `<command-message>fix</command-message>\n<command-name>/fix</command-name>\n<command-args>${args}</command-args>`;
    expect(words(prompt(command('the tests now')))).toEqual([
      '/fix the tests now',
    ]);
    expect(words(prompt(command('')))).toEqual(['/fix']);
  });

  it('is there as it stands when its command has no name', () => {
    for (const name of ['', ' ']) {
      const typed = `<command-name>${name}</command-name><command-args>x</command-args>`;
      expect(words(prompt(typed))).toEqual([typed]);
    }
  });

  it('has nothing of what an editor adds to it', () => {
    const open = '<ide_opened_file>The user opened a.ts</ide_opened_file>';
    expect(words(prompt([text(open), text('Explain it.')]))).toEqual([
      'Explain it.',
    ]);
    const asked = 'What is <ide_opened_file>?';
    expect(words(prompt(asked))).toEqual([asked]);
  });

  it('keeps what he typed behind what an editor adds, in the same part', () => {
    const open = '<ide_opened_file>The user opened a.ts</ide_opened_file>';
    const marked = `<ide_selection>Lines 1 to 2:\n${MARK}\n</ide_selection>`;
    for (const before of [open, `\n${open}\n\n${marked}`]) {
      expect(words(prompt(`${before}\nFix it.\n`))).toEqual(['Fix it.\n']);
      expect(words(prompt([text(`${before} Fix it.`)]))).toEqual(['Fix it.']);
      expect(words(ofUser(`${before}Fix it.`))).toEqual(['Fix it.']);
      expect(read(prompt(`${before}\n`))).toEqual([]);
    }
    // Behind his words, it can be something that he pasted.
    const pasted = `Fix it.\n${open}\nAnd that.`;
    expect(words(prompt(pasted))).toEqual([pasted]);
    // Without its end, nobody can say where his words begin.
    const half = '<ide_opened_file>a.ts\nFix it.';
    expect(words(prompt(half))).toEqual([half]);
  });
});

describe('what nobody said', () => {
  it('is a note when the user interrupted, in both forms', () => {
    for (const words of ['', ' for tool use'])
      expect(
        read(ofUser([text(`[Request interrupted by user${words}]`)]))
      ).toEqual([{ kind: 'note', id: '700.0', at: TIME, is: 'interrupted' }]);
    expect(words(ofUser(' [Request interrupted by user]\n'))).toEqual(['note']);
    const told = 'It says [Request interrupted by user]';
    expect(words(ofUser(told))).toEqual([told]);
  });

  it('is a note in place of the summary of a compaction', () => {
    const line = ofUser(MARK, {
      isCompactSummary: true,
      isVisibleInTranscriptOnly: true,
    });
    expect(read(line)).toEqual([
      { kind: 'note', id: '700.0', at: TIME, is: 'summarised' },
    ]);
  });

  it('is nothing: a helper, a note of Claude Code, and every other kind of line', () => {
    const others = [
      says(MARK, { isSidechain: true }),
      calls('Bash', { command: MARK }, 'toolu_1', { isSidechain: true }),
      prompt(MARK, { isSidechain: true }),
      prompt(MARK, { isMeta: true }),
      says(MARK, { isMeta: true }),
      JSON.stringify({
        type: 'system',
        subtype: 'compact_boundary',
        content: MARK,
      }),
      JSON.stringify({ type: 'queue-operation', content: MARK }),
      JSON.stringify({ type: 'call-started', input: { command: MARK } }),
      JSON.stringify({ type: MARK }),
    ];
    for (const line of others) expect(read(line), line).toEqual([]);
  });

  it('is nothing: a line that is no message, whatever it is', () => {
    const nonsense = [
      ...['', 'null', '5', '[]', '{}', `"${MARK}"`, `{"half":"${MARK}`],
      ...[
        null,
        5,
        MARK,
        [MARK],
        { content: 5 },
        { content: [MARK, null, 5] },
      ].flatMap((message) =>
        ['user', 'assistant'].map((type) => JSON.stringify({ type, message }))
      ),
      ofAgent({ type: 'text', text: { a: MARK } }),
      ofAgent({ type: 'text' }),
    ];
    for (const line of nonsense) expect(read(line), line).toEqual([]);
  });
});

describe('a file', () => {
  const named = (file_path: string, cwd: unknown) =>
    (one(calls('Read', { file_path }, 'toolu_1', { cwd })) as { about: string })
      .about;

  it.each([
    ['inside', '/work/app/src/a.ts', '/work/app', 'src/a.ts'],
    [
      'with an end of the folder',
      '/work/app/src/a.ts',
      '/work/app/',
      'src/a.ts',
    ],
    ['in the folder of the user', '/home/x/.ssh/config', '/work/app', 'config'],
    [
      'in a folder that begins with the same letters',
      '/work/apples/a.ts',
      '/work/app',
      'a.ts',
    ],
    ['that leads out', '/work/app/../secret/a.ts', '/work/app', 'a.ts'],
    [
      'that leads out and is told from the folder',
      '../secret/a.ts',
      '/work/app',
      'a.ts',
    ],
    ['told from the folder already', 'src/./a.ts', '/work/app', 'src/a.ts'],
    [
      'with a colon in its name',
      '/work/app/ab:c\\d.ts',
      '/work/app',
      'ab:c\\d.ts',
    ],
    ['in another case', '/work/App/a.ts', '/work/app/src', 'a.ts'],
    ['the folder itself', '/work/app', '/work/app', 'app'],
    ['of Windows', 'D:\\work\\app\\src\\a.ts', 'D:\\work\\app', 'src/a.ts'],
    [
      'of Windows, with another drive letter',
      'D:\\Work\\app\\src\\a.ts',
      'd:\\work\\App',
      'src/a.ts',
    ],
    [
      'of Windows, both ways',
      'd:/work/app/src/a.ts',
      'D:\\work\\app',
      'src/a.ts',
    ],
    ['of Windows, outside', 'C:\\Users\\x\\a.ts', 'D:\\work\\app', 'a.ts'],
    [
      'of Windows, on a share',
      '\\\\box\\share\\app\\a.ts',
      '\\\\box\\share',
      'app/a.ts',
    ],
    [
      'with a backslash in its name',
      '/work/app/a\\b.ts',
      '/work/app',
      'a\\b.ts',
    ],
  ])('%s', (_, file, folder, right) => {
    expect(named(file, folder)).toBe(right);
  });

  it('has a name also when it is the root', () => {
    for (const file of ['/', '//', '\\\\', '/work/..'])
      for (const folder of ['/work/app', '/', 'D:\\work', undefined])
        expect(named(file, folder)).toBe('/');
  });

  it('is its name alone when nobody knows the folder', () => {
    for (const cwd of [undefined, null, 5, ''])
      expect(named('/work/app/src/a.ts', cwd)).toBe('a.ts');
  });

  it('keeps its end when it is too long', () => {
    const file = `${'folder/'.repeat(60)}name.ts`;
    const about = named(`/work/${file}`, '/work');
    expect(about).toBe(`…${file.slice(-299)}`);
  });
});

describe('a text', () => {
  const cleaned = (words: string) =>
    (one(says(words)) as { text: string }).text;

  it('loses what nobody sees, and keeps its line breaks and tabs', () => {
    expect(cleaned('a\tb\nc\r\nd')).toBe('a\tb\nc\nd');
    expect(cleaned('a\rb\u001b[2mc\u0000\u007f\u0085')).toBe(
      'a\ufffdb\ufffd[2mc\ufffd\ufffd\ufffd'
    );
  });

  it('cannot turn itself around', () => {
    const turns = [0x61c, 0x200e, 0x200f, 0x202a, 0x202e, 0x2066, 0x2069];
    for (const code of turns)
      expect(cleaned(`a${String.fromCharCode(code)}b`)).toBe('a\ufffdb');
    // Its neighbours stay: one joins two pictures into one, and one ends a line.
    expect(cleaned('a\u200db\u2028c')).toBe('a\u200db\u2028c');
  });

  it('is cleaned in every field', () => {
    const bad = '\u202eb';
    const right = '\ufffdb';
    const q = {
      question: bad,
      header: bad,
      options: [{ label: bad, description: bad }],
    };
    expect(one(calls('AskUserQuestion', { questions: [q] }))).toMatchObject({
      about: right,
      questions: [
        {
          text: right,
          heading: right,
          choices: [{ label: right, description: right }],
        },
      ],
    });
    expect(one(calls(bad, {}))).toMatchObject({ tool: right });
    expect(one(calls('Bash', { command: bad }))).toMatchObject({
      about: right,
      whole: right,
    });
    expect(one(calls('Grep', { pattern: bad }))).toMatchObject({
      about: right,
    });
    const file_path = `${FOLDER}/${bad}\nc`;
    expect(one(calls('Read', { file_path }))).toMatchObject({
      about: `${right}\ufffdc`,
    });
    expect(words(prompt(bad))).toEqual([right]);
  });

  it('is cut at its end, and says by how much', () => {
    const most = LIMITS.said;
    expect(one(says('x'.repeat(most)))).toMatchObject({ cut: 0 });
    expect(one(says('x'.repeat(most + 7)))).toMatchObject({
      text: 'x'.repeat(most),
      cut: 7,
    });
    // Not through the middle of a character.
    expect(one(says(`${'x'.repeat(most - 1)}😀`))).toMatchObject({
      text: 'x'.repeat(most - 1),
      cut: 2,
    });
    const command = 'y'.repeat(LIMITS.whole + 3);
    expect(one(calls('Bash', { command }))).toMatchObject({
      about: `${'y'.repeat(299)}…`,
      whole: 'y'.repeat(LIMITS.whole),
      cut: 3,
    });
  });

  it('is one line in what a call is about', () => {
    const about = (pattern: string) =>
      (one(calls('Grep', { pattern })) as { about: string }).about;
    expect(about('  a b \nc')).toBe('a b');
    expect(about('a\u2028b')).toBe('a');
    expect(about('z'.repeat(300))).toBe('z'.repeat(300));
    expect(about('z'.repeat(301))).toBe(`${'z'.repeat(299)}…`);
    expect(about(`${'z'.repeat(298)}😀zz`)).toBe(`${'z'.repeat(298)}…`);
    expect(one(calls('n'.repeat(81), {}))).toMatchObject({
      tool: `${'n'.repeat(79)}…`,
    });
  });

  it('of a question is counted where it is cut', () => {
    const option = { label: 'l'.repeat(502), description: 'd'.repeat(2003) };
    const asked = {
      question: 'q'.repeat(4001),
      header: 'h'.repeat(204),
      options: [option, ...Array(9).fill({ label: 'x' }), { label: 'yy' }],
    };
    const entry = one(calls('AskUserQuestion', { questions: [asked] }));
    expect(entry).toMatchObject({ cut: 2 + 3 + 1 + 4 + 2 });
    const questions = Array(11).fill({ question: 'abc' });
    const many = one(calls('AskUserQuestion', { questions }));
    expect(many).toMatchObject({ cut: 3 });
    expect((many as { questions: unknown[] }).questions).toHaveLength(10);
  });
});

it('counts all the text of an entry', () => {
  const sizes = [
    says('abc'),
    calls('Read', { file_path: 'ab' }),
    calls('Bash', { command: 'ab\nc' }),
    calls('AskUserQuestion', {
      questions: [
        {
          question: 'abc',
          header: 'de',
          options: [{ label: 'f', description: 'gh' }],
        },
      ],
    }),
    gave(),
  ].map((line) => textOf(one(line)));
  expect(sizes).toEqual([3, 2, 2 + 4, 3 + 3 + 2 + 1 + 2, 0]);
});

// The contract refuses an empty text, and with one entry the whole answer.
it('has no entry that the contract refuses, whatever stands in a field', () => {
  const odd = [
    ...['', ' ', '\n', '\t', '\u0000', '\u00a0', '\u0085', '\u2028', '\ufeff'],
    ...[
      '/',
      '//',
      '\\',
      '\\\\',
      '.',
      '..',
      './',
      'a/..',
      '/a/..',
      'C:\\',
      'C:/',
    ],
    ...[
      '\u202e',
      '\ud800',
      '\u2028x',
      '\n\nx',
      '/\n',
      ' / ',
      FOLDER,
      `${FOLDER}/`,
    ],
    ...[null, 0, true, [], {}, ['x'], undefined],
  ];
  const fields: [string, string][] = [
    ['Read', 'file_path'],
    ['Edit', 'file_path'],
    ['Write', 'file_path'],
    ['NotebookEdit', 'notebook_path'],
    ['Bash', 'command'],
    ['Grep', 'pattern'],
    ['WebFetch', 'url'],
    ['WebSearch', 'query'],
    ['Agent', 'description'],
    ['ExitPlanMode', 'plan'],
  ];
  for (const value of odd) {
    for (const [tool, field] of fields)
      for (const cwd of [FOLDER, '/', 'C:\\work', '', null])
        read(calls(tool, { [field]: value }, 'toolu_1', { cwd }));
    read(calls(value, {}, value));
    const option = { label: value, description: value };
    const asked = { question: value, header: value, options: [option] };
    for (const question of [value, 'x'])
      read(calls('AskUserQuestion', { questions: [{ ...asked, question }] }));
    read(says(value as string));
    read(prompt(value as string));
    read(ofUser(value as string));
    read(gave(value as string, { is_error: value } as never));
    const tags = `<command-name>${value}</command-name><command-args>${value}</command-args>`;
    read(prompt(tags));
    read(prompt(`<ide_selection>x</ide_selection>${value}`));
  }
});

// Every other value and every key has the mark, and so has what is thrown, if anything is.
it('takes nothing from a line that the table does not name', () => {
  const marked = {
    [MARK]: MARK,
    credential: MARK,
    requestId: MARK,
    uuid: MARK,
  };
  const lines = [
    calls(
      'Read',
      { ...marked, file_path: `${FOLDER}/a.ts` },
      'toolu_1',
      marked
    ),
    calls(
      'WebFetch',
      { ...marked, url: 'https://example.com' },
      'toolu_1',
      marked
    ),
    calls('AskUserQuestion', {
      ...marked,
      questions: [
        { ...marked, question: 'a', options: [{ ...marked, label: 'b' }] },
      ],
    }),
    gave(
      'toolu_1',
      { ...marked, is_error: true },
      { ...marked, toolUseResult: marked }
    ),
    says('fine', {
      ...marked,
      message: { ...marked, content: [{ ...marked, ...text('fine') }] },
    }),
    prompt('fine', { ...marked, attachment: marked, thinkingMetadata: marked }),
    `{"${MARK}": ${MARK}`,
  ];
  const entries = lines.flatMap((line) => read(line));
  expect(entries).toHaveLength(6);
  expect(JSON.stringify(entries)).not.toContain(MARK);
});

// The lines of Windows as they were recorded, with a made-up text in place of their content. The numbers
// were counted in the recordings. Their results do not name a call, so none of them is told.
it.each([
  [
    'claude-code-sessions-windows-terminal',
    { 'said by user': 17, 'said by agent': 11, call: 11, interrupted: 3 },
  ],
  [
    'claude-code-sessions-windows-apps',
    { 'said by user': 2, 'said by agent': 2, call: 3 },
  ],
])('reads the recording %s', (name, right) => {
  const counted: Record<string, number> = {};
  const lines = new Recording(name).lines.flatMap(({ lines }) => lines ?? []);
  for (const shape of lines)
    for (const entry of read(
      typeof shape.bracket === 'string'
        ? ofUser([text(shape.bracket)])
        : lineOf(shape)
    )) {
      const what = {
        said: 'by' in entry ? `said by ${entry.by}` : '',
        note: 'is' in entry ? entry.is : '',
        call: 'call',
        result: 'result',
      }[entry.kind];
      counted[what] = (counted[what] ?? 0) + 1;
    }
  expect(counted).toEqual(right);
});
