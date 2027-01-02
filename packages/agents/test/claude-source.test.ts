import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ConfigError } from '@m-control/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  areStartTimesOff,
  configDirOf,
  isLeftOut,
} from '../src/claude-settings';
import {
  type ClaudeNotice,
  claudeSources,
  profilesIn,
  Sources,
} from '../src/index';
import { FakeClock } from './fake-clock';
import { says } from './made-up-files';
import { HUB } from './readings';

/** The parts put together. No process is started here: the unit guard sees to that. */

describe('the config folder', () => {
  it.each([
    [{}, '/home/somebody', 'linux', '/home/somebody/.claude', 'home'],
    [
      { CLAUDE_CONFIG_DIR: '' },
      '/home/somebody',
      'linux',
      '/home/somebody/.claude',
      'home',
    ],
    [
      { CLAUDE_CONFIG_DIR: '/data/claude/' },
      '/home/somebody',
      'linux',
      '/data/claude',
      'variable',
    ],
    [{}, 'D:\\somebody', 'win32', 'D:\\somebody\\.claude', 'home'],
    [
      { CLAUDE_CONFIG_DIR: 'D:/claude' },
      'D:\\somebody',
      'win32',
      'D:\\claude',
      'variable',
    ],
    [
      { CLAUDE_CONFIG_DIR: '\\\\server\\share\\claude' },
      'D:\\somebody',
      'win32',
      '\\\\server\\share\\claude',
      'network',
    ],
    [
      { CLAUDE_CONFIG_DIR: '//server/share/claude' },
      'D:\\somebody',
      'win32',
      '\\\\server\\share\\claude',
      'network',
    ],
    [
      {},
      '\\\\server\\homes\\somebody',
      'win32',
      '\\\\server\\homes\\somebody\\.claude',
      'network',
    ],
  ] as const)('with %j and the home %s on %s', (env, home, os, dir, from) => {
    expect(configDirOf(env, home, os)).toEqual({ dir, from });
  });
});

describe('the folder of CLAUDE_CONFIG_DIR, next to a list in the config', () => {
  const asks = (
    dirs: string[] | null,
    named: string | undefined,
    platform: NodeJS.Platform = 'linux',
    links: Record<string, string> = {}
  ) =>
    isLeftOut(
      dirs && dirs.map((dir) => ({ dir })),
      { CLAUDE_CONFIG_DIR: named },
      { home: platform === 'win32' ? 'C:\\Users\\x' : '/home/x', platform },
      async (dir) => links[dir] ?? dir
    );

  it('is left out when no entry has it', async () => {
    expect(await asks(['/home/x/.claude', '/w'], '/third')).toBe(true);
    expect(await asks(['/home/x/.claude', '/w'], '/w/')).toBe(false);
    expect(await asks(['/home/x/.claude', '/w'], '/W')).toBe(true);
  });

  it('is not left out when a link leads to one', async () => {
    const links = { '/link': '/w' };
    expect(await asks(['/w'], '/link', 'linux', links)).toBe(false);
    expect(await asks(['/link'], '/w', 'linux', links)).toBe(false);
  });

  it('is nothing without a list, or without the variable', async () => {
    expect(await asks(null, '/third')).toBe(false);
    expect(await asks(['/w'], undefined)).toBe(false);
    expect(await asks(['/w'], '')).toBe(false);
  });

  it('is the same on Windows in any case of its letters', async () => {
    expect(await asks(['D:\\Work'], 'd:/work', 'win32')).toBe(false);
    expect(await asks(['D:\\Work'], 'D:\\third', 'win32')).toBe(true);
  });

  it('is left out on another computer, and nobody looks there', async () => {
    const never = () => Promise.reject(new Error('looked'));
    const env = { CLAUDE_CONFIG_DIR: '//server/share' };
    const machine = { home: 'C:\\Users\\x', platform: 'win32' } as const;
    expect(await isLeftOut([{ dir: 'D:\\w' }], env, machine, never)).toBe(true);
  });
});

describe('M_CONTROL_START_TIMES', () => {
  it('turns the start times off with one word', () => {
    expect(areStartTimesOff({})).toBe(false);
    expect(areStartTimesOff({ M_CONTROL_START_TIMES: '' })).toBe(false);
    expect(areStartTimesOff({ M_CONTROL_START_TIMES: 'off' })).toBe(true);
  });
  it.each(['no', 'OFF', 'on', ' off'])('refuses "%s"', (value) => {
    const check = () => areStartTimesOff({ M_CONTROL_START_TIMES: value });
    expect(check).toThrow(ConfigError);
    expect(check).toThrow(/M_CONTROL_START_TIMES .* "off"/);
  });
});

describe('the sessions of a machine', () => {
  let home: string;
  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-source-'));
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  /** A session of this process, in the folder of the home or in another one. */
  const write = (config = path.join(home, '.claude'), change = {}) => {
    fs.mkdirSync(path.join(config, 'sessions'), { recursive: true });
    fs.writeFileSync(
      path.join(config, 'sessions', `${process.pid}.json`),
      JSON.stringify(says({ cwd: home, ...change }))
    );
    return config;
  };
  async function shown(
    env: NodeJS.ProcessEnv,
    platform: NodeJS.Platform,
    list: unknown = null
  ) {
    const notices: ClaudeNotice[] = [];
    const clock = new FakeClock();
    const agents = { claude: { profiles: list } };
    // The paths are of the system that runs this, whichever one the reader is told.
    const { claude, problems } = profilesIn(
      { agents },
      { home, platform: process.platform }
    );
    expect(problems).toEqual([]);
    const { sources: all, stop } = claudeSources({
      profiles: claude,
      env,
      home,
      platform,
      clock,
      onNotice: (notice) => notices.push(notice),
    });
    const sources = new Sources({
      hubId: HUB,
      sources: all,
      clock,
      onFault: () => {},
    });
    sources.start();
    // Real files, so real time.
    while (sources.states().some(({ state }) => state === null))
      await new Promise((resolve) => setTimeout(resolve, 1));
    sources.stop();
    stop();
    const sessions = sources
      .sessions()
      .map(({ project, verified }) => ({ project, verified }));
    const labels = sources.sessions().map(({ profile }) => profile);
    return { notices, sessions, labels, states: sources.states() };
  }

  it.runIf(process.platform === 'linux')(
    'are verified on Linux, by the time in /proc',
    async () => {
      const stat = fs.readFileSync(`/proc/${process.pid}/stat`, 'utf-8');
      const procStart = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
      write(undefined, { procStart });
      expect(await shown({}, 'linux')).toMatchObject({
        notices: [{ about: 'folder', source: 'claude', is: 'home' }],
        sessions: [{ project: '~', verified: true }],
      });
      write(undefined, { procStart: `${procStart}0` });
      expect((await shown({}, 'linux')).sessions).toEqual([]);
    }
  );

  it('are not verified on this system when start times are off', async () => {
    write();
    const env = { M_CONTROL_START_TIMES: 'off' };
    expect(await shown(env, process.platform)).toMatchObject({
      notices: [
        { about: 'folder', source: 'claude', is: 'home' },
        { about: 'start-times', is: 'off' },
      ],
      sessions: [{ project: '~', verified: false }],
    });
  });

  it.runIf(process.platform !== 'win32')(
    'are not verified on another system, and nothing is started',
    async () => {
      write();
      expect((await shown({}, 'darwin')).sessions).toEqual([
        { project: '~', verified: false },
      ]);
    }
  );

  it('are those of the folder that is named, and of no other one', async () => {
    write();
    const other = path.join(home, 'other');
    const env = { CLAUDE_CONFIG_DIR: other, M_CONTROL_START_TIMES: 'off' };
    expect((await shown(env, process.platform)).sessions).toEqual([]);
    write(other, { cwd: '/work/shop' });
    expect((await shown(env, process.platform)).sessions).toEqual([
      { project: 'shop', verified: false },
    ]);
  });

  it('are none in a folder on another computer', async () => {
    const env = {
      CLAUDE_CONFIG_DIR: '\\\\server\\share',
      M_CONTROL_START_TIMES: 'off',
    };
    expect(await shown(env, 'win32')).toMatchObject({
      notices: [
        { about: 'folder', source: 'claude', is: 'network' },
        { about: 'start-times', is: 'off' },
      ],
      sessions: [],
    });
  });

  const OFF = { M_CONTROL_START_TIMES: 'off' };
  /** In every path and label. */
  const MARK = 'zebra';

  it('are those of every profile, and not of the variable, once the config names one', async () => {
    write();
    const work = write(path.join(home, `${MARK}-work`), { cwd: '/work/shop' });
    const third = write(path.join(home, `${MARK}-third`), { cwd: '/work/x' });
    const env = { ...OFF, CLAUDE_CONFIG_DIR: third };
    const list = [{ label: 'work', dir: work }];
    const { sessions, labels, notices } = await shown(
      env,
      process.platform,
      list
    );
    expect(sessions.map(({ project }) => project)).toEqual(['~', 'shop']);
    expect(labels).toEqual([null, 'work']);
    expect(notices).toEqual([
      { about: 'folder', source: 'claude', is: 'home' },
      { about: 'folder', source: 'claude-1', is: 'config' },
      { about: 'start-times', is: 'off' },
    ]);
  });

  it('are named by the place of their folder in the list, and never by it or its label', async () => {
    const list = [
      { label: `${MARK} one`, dir: path.join(home, `${MARK}-1`) },
      { label: `${MARK} two` },
      { label: `${MARK} three`, dir: path.join(home, `${MARK}-3`) },
    ];
    write(list[0].dir);
    write();
    // No folder, and one that cannot be listed.
    fs.mkdirSync(path.join(home, `${MARK}-3`));
    fs.writeFileSync(path.join(home, `${MARK}-3`, 'sessions'), '');
    const { notices, states, labels } = await shown(
      OFF,
      process.platform,
      list
    );
    expect(states.map(({ name, state }) => [name, state])).toEqual([
      ['claude-1', 'ok'],
      ['claude', 'ok'],
      ['claude-3', 'failed'],
    ]);
    expect(labels).toEqual([`${MARK} one`, `${MARK} two`]);
    expect(JSON.stringify([notices, states])).not.toContain(MARK);
  });

  it('come from a folder that is not there yet, once it is', async () => {
    write();
    const list = [{ label: 'work', dir: path.join(home, 'later') }];
    const before = await shown(OFF, process.platform, list);
    expect(before.states.map(({ state }) => state)).toEqual(['ok', 'absent']);
    write(path.join(home, 'later'));
    const after = await shown(OFF, process.platform, list);
    expect(after.labels).toEqual([null, 'work']);
  });

  it('of all profiles share one helper', async () => {
    write();
    const list = [1, 2].map((n) => ({ dir: write(path.join(home, `${n}`)) }));
    // Nothing says where Windows is, so the helper cannot start. Each one that there is says so.
    const { notices, states } = await shown({}, 'win32', list);
    expect(states).toHaveLength(3);
    expect(notices.filter(({ about }) => about === 'start-times')).toEqual([
      { about: 'start-times', is: 'not-started' },
    ]);
  });

  it('are not looked for with a setting that is wrong', () => {
    const start = () =>
      claudeSources({
        profiles: null,
        env: { M_CONTROL_START_TIMES: 'no' },
        home,
        platform: 'linux',
        clock: new FakeClock(),
        onNotice: () => {},
      });
    expect(start).toThrow(ConfigError);
  });
});
