import { describe, expect, it } from 'vitest';
import { type Profiles, profilesIn } from '../src/profiles';

/** In every label, path and unknown name here. None of it may get into a message. */
const MARK = 'zebra';
const LINUX = { home: '/home/somebody', platform: 'linux' } as const;
const WINDOWS = { home: 'C:\\Users\\somebody', platform: 'win32' } as const;

/** What the list of Claude Code comes to. */
const read = (
  profiles: unknown,
  where: typeof LINUX | typeof WINDOWS = LINUX
) => profilesIn({ configVersion: 1, agents: { claude: { profiles } } }, where);
const of = ({ claude }: Profiles) =>
  claude?.map(({ entry, label, dir }) => [entry, label, dir]) ?? null;
/** The one problem, and no folder because of it. */
const problemOf = (read: Profiles) => {
  expect(read.claude).toBeNull();
  expect(read.problems).toHaveLength(1);
  expect(read.problems[0]).not.toContain(MARK);
  return read.problems[0];
};
const NONE = { claude: null, problems: [], ignored: [] };

describe('the profiles in a config', () => {
  it('are the folders of the list, and the usual one', () => {
    expect(of(read([{ label: 'work', dir: '/data/work' }]))).toEqual([
      [null, null, '/home/somebody/.claude'],
      [1, 'work', '/data/work'],
    ]);
  });

  it('have the usual folder once: an entry without a folder stands for it', () => {
    const entries = [
      { label: 'work', dir: 'D:/agents/work/' },
      { label: 'private' },
    ];
    expect(of(read(entries, WINDOWS))).toEqual([
      [1, 'work', 'D:\\agents\\work'],
      [2, 'private', 'C:\\Users\\somebody\\.claude'],
    ]);
    expect(of(read([{ dir: '/home/somebody/.claude/' }]))).toEqual([
      [1, null, '/home/somebody/.claude'],
    ]);
    expect(of(read([{}]))).toEqual([[1, null, '/home/somebody/.claude']]);
  });

  it.each([
    ['no config', null],
    ['no section', {}],
    ['a section that is null', { agents: null }],
    ['an empty section', { agents: {} }],
    ['an agent that is null', { agents: { claude: null } }],
    ['no list', { agents: { claude: {} } }],
    ['a list that is null', { agents: { claude: { profiles: null } } }],
    ['an empty list', { agents: { claude: { profiles: [] } } }],
  ])('are not there, and nothing is wrong, with %s', (_what, config) => {
    expect(profilesIn(config, LINUX)).toEqual(NONE);
  });

  it.each([
    [undefined, null],
    [null, null],
    ['', null],
    ['   ', null],
    ['work', 'work'],
    [' two words ', ' two words '],
  ])('have with the label %j the label %j', (label, expected) => {
    const [profile] = read([{ label }]).claude ?? [];
    expect(profile.label).toBe(expected);
  });

  it('take a folder that is null as one that is not set', () => {
    expect(of(read([{ dir: null }]))).toEqual([
      [1, null, '/home/somebody/.claude'],
    ]);
  });

  it('do not come from any other section, whatever that holds', () => {
    const agents = { claude: { profiles: [{ dir: '/data/work' }] } };
    const config = { agents, paths: MARK, runtimes: [MARK], tools: 5 };
    expect(of(profilesIn(config, LINUX))).toHaveLength(2);
  });
});

describe('a list that cannot be used', () => {
  it.each<[string, unknown, RegExp]>([
    ['a text', MARK, /Claude Code: "agents\.claude\.profiles" .* a list/],
    ['an object', { a: {} }, /"agents\.claude\.profiles" .* a list/],
    ['a text in it', [{}, MARK], /Claude Code, entry 2: .* an object/],
    ['null in it', [null], /Claude Code, entry 1: .* an object/],
    ['a list in it', [[MARK]], /Claude Code, entry 1: .* an object/],
    [
      'a label that is a number',
      [{ dir: `/${MARK}` }, { label: 5 }],
      /Claude Code, entry 2: "label" .* a text/,
    ],
    ['a folder that is a list', [{ dir: [MARK] }], /entry 1: "dir" .* a text/],
    ['a relative folder', [{}, { dir: `${MARK}-work` }], /entry 2: "dir"/],
    ['an empty folder', [{ dir: '' }], /entry 1: "dir" .* absolute/],
    ['the home as a shell has it', [{ dir: `~/${MARK}` }], /entry 1: "dir"/],
    [
      'a folder twice',
      [{ dir: `/a/${MARK}` }, {}, { dir: `/a/b/../${MARK}/` }],
      /entry 3: .* entry 1.*"dir"/,
    ],
    [
      'the usual folder twice',
      [{ label: MARK }, { dir: '/home/somebody/.claude' }],
      /entry 2: .* entry 1/,
    ],
    ['the usual folder twice, without a name', [{}, {}], /entry 2: .* entry 1/],
  ])('has %s', (_what, profiles, says) => {
    expect(problemOf(read(profiles))).toMatch(says);
  });

  it.each([
    ['a section that is a text', { agents: MARK }, /"agents" .* an object/],
    ['a section that is a list', { agents: [MARK] }, /"agents" .* an object/],
    [
      'an agent that is a text',
      { agents: { claude: MARK } },
      /Claude Code: "agents\.claude" .* an object/,
    ],
    [
      'an agent that is a list',
      { agents: { claude: [MARK] } },
      /Claude Code: "agents\.claude" .* an object/,
    ],
  ])('comes from %s', (_what, config, says) => {
    expect(problemOf(profilesIn(config, LINUX))).toMatch(says);
  });

  it.each([
    `/d/agents/${MARK}`,
    `\\agents\\${MARK}`,
    `D:${MARK}`,
    `\\\\server\\${MARK}`,
    `//server/${MARK}`,
    `\\\\?\\D:\\${MARK}`,
    `1:\\${MARK}`,
    `DD:\\${MARK}`,
  ])('has %s on Windows, and the message says what is right', (dir) => {
    expect(problemOf(read([{}, { dir }], WINDOWS))).toMatch(
      /Claude Code, entry 2: "dir" .* drive.* such as D:\//
    );
  });

  it('has on Windows a folder twice, in two spellings', () => {
    for (const dir of ['d:/Agents/work', 'D:\\agents\\WORK\\'])
      expect(problemOf(read([{ dir: 'D:\\agents\\work' }, { dir }], WINDOWS)))
        // No value of it, also not in another spelling.
        .toMatch(/entry 2: .* entry 1/);
    const usual = { dir: 'c:/users/Somebody/.CLAUDE' };
    expect(problemOf(read([{}, usual], WINDOWS))).toMatch(/entry 2/);
  });

  it('can be two lists on another system, where the case makes a folder', () => {
    expect(of(read([{ dir: '/a/work' }, { dir: '/a/WORK' }]))).toHaveLength(3);
  });
});

describe('what this version does not know', () => {
  it('is ignored: a field of an entry', () => {
    const more = { dir: '/data/work', [MARK]: MARK };
    const found = read([{}, more]);
    expect(of(found)).toHaveLength(2);
    expect(found.problems).toEqual([]);
    expect(found.ignored).toEqual([
      expect.stringMatching(/^Claude Code, entry 2: .* field 2 .* not know/),
    ]);
    expect(found.ignored[0]).not.toContain('usual');
  });

  it('is ignored, and an entry with "path" for "dir" is the usual folder', () => {
    const found = read([{ label: 'work', path: `/data/${MARK}` }]);
    expect(of(found)).toEqual([[1, 'work', '/home/somebody/.claude']]);
    expect(found.ignored).toEqual([
      expect.stringMatching(/entry 1: .* field 2 .*usual folder/),
    ]);
    expect(found.ignored.join()).not.toContain(MARK);
  });

  it('is told also when the list cannot be used for it', () => {
    const found = read([{ label: 'a' }, { label: 'b', path: `/data/${MARK}` }]);
    expect(problemOf(found)).toMatch(/entry 2/);
    expect(found.ignored).toHaveLength(1);
  });

  it('is ignored: another agent, and another name next to the list', () => {
    const agents = {
      [MARK]: { profiles: MARK },
      claude: { profiles: [{ dir: '/data/work' }], [`${MARK}s`]: 1 },
      codex: 5,
    };
    const found = profilesIn({ agents }, LINUX);
    expect(of(found)).toHaveLength(2);
    expect(found.problems).toEqual([]);
    expect(found.ignored).toEqual([
      expect.stringMatching(/^Name 1 in "agents" .*"claude"/),
      expect.stringMatching(/^Name 3 in "agents" .*"claude"/),
      expect.stringMatching(/^Name 2 in "agents\.claude" .*"profiles"/),
    ]);
    expect(found.ignored.join()).not.toMatch(/zebra|codex/);
  });
});

describe('the key of a profile', () => {
  const keyOf = (
    dir: string | undefined,
    where: typeof LINUX | typeof WINDOWS = LINUX
  ) => read([{ dir }], where).claude?.find(({ entry }) => entry === 1)?.key;

  it('is the one of before for the usual folder, however it is named', () => {
    const [usual, other] = read([{ dir: '/data/work' }]).claude ?? [];
    expect(usual.key).toBe('default');
    expect(other.key).not.toBe('default');
    expect(keyOf(undefined)).toBe('default');
    expect(keyOf('/home/somebody/.claude/')).toBe('default');
    expect(keyOf('c:/users/SOMEBODY/.claude', WINDOWS)).toBe('default');
  });

  it('is one for every spelling of a folder, and another one for another folder', () => {
    const spellings = [
      'D:\\x\\y',
      'd:/x/y',
      'D:\\x\\y\\',
      'd:\\X\\.\\z\\..\\Y',
    ];
    const keys = spellings.map((dir) => keyOf(dir, WINDOWS));
    expect(new Set(keys).size).toBe(1);
    expect(keyOf('D:\\x', WINDOWS)).not.toBe(keys[0]);
    expect(keyOf('/x/y')).toBe(keyOf('/x/y/'));
    expect(keyOf('/x/y')).not.toBe(keyOf('/x/Y'));
  });

  it('is the same with another label, another place and other profiles', () => {
    const one = { dir: '/data/work', label: 'work' };
    const keys = [
      [one],
      [{ ...one, label: 'client' }],
      [{ dir: '/data/work' }],
      [{ dir: '/data/other' }, {}, one],
    ].map((list) => read(list).claude?.find(({ dir }) => dir === one.dir)?.key);
    expect(new Set(keys)).toEqual(new Set([keyOf('/data/work')]));
  });

  it('has no part of the path', () => {
    expect(keyOf(`/${MARK}/work`)).toMatch(/^[0-9a-f]{32}$/);
  });

  it('is the same in every version, or every id would change', () => {
    expect(keyOf('/data/work')).toBe('9340ef2fc892552ec18509b660aee1a5');
    expect(keyOf('D:\\Agents\\Work', WINDOWS)).toBe(
      '25a875a44a7d4acae9e17cdf124e28a2'
    );
  });
});
