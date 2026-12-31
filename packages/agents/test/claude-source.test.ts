import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ConfigError } from '@m-control/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { areStartTimesOff, configDirOf } from '../src/claude-settings';
import { type ClaudeNotice, claudeSource, Sources } from '../src/index';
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
  async function shown(env: NodeJS.ProcessEnv, platform: NodeJS.Platform) {
    const notices: ClaudeNotice[] = [];
    const clock = new FakeClock();
    const { source, stop } = claudeSource({
      env,
      home,
      platform,
      clock,
      onNotice: (notice) => notices.push(notice),
    });
    const sources = new Sources({
      hubId: HUB,
      sources: [source],
      clock,
      onFault: () => {},
    });
    sources.start();
    // Real files, so real time.
    while (sources.states()[0].state === null)
      await new Promise((resolve) => setTimeout(resolve, 1));
    sources.stop();
    stop();
    const sessions = sources
      .sessions()
      .map(({ project, verified }) => ({ project, verified }));
    return { notices, sessions };
  }

  it.runIf(process.platform === 'linux')(
    'are verified on Linux, by the time in /proc',
    async () => {
      const stat = fs.readFileSync(`/proc/${process.pid}/stat`, 'utf-8');
      const procStart = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
      write(undefined, { procStart });
      expect(await shown({}, 'linux')).toEqual({
        notices: [{ about: 'folder', is: 'home' }],
        sessions: [{ project: '~', verified: true }],
      });
      write(undefined, { procStart: `${procStart}0` });
      expect((await shown({}, 'linux')).sessions).toEqual([]);
    }
  );

  it.each(['linux', 'win32'] as const)(
    'are not verified on %s when start times are off',
    async (platform) => {
      write();
      const env = { M_CONTROL_START_TIMES: 'off' };
      // The paths of this system, whatever it is.
      if (platform === 'win32' && process.platform !== 'win32') return;
      expect(await shown(env, platform)).toEqual({
        notices: [
          { about: 'folder', is: 'home' },
          { about: 'start-times', is: 'off' },
        ],
        sessions: [{ project: '~', verified: false }],
      });
    }
  );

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
    expect(await shown(env, 'win32')).toEqual({
      notices: [
        { about: 'folder', is: 'network' },
        { about: 'start-times', is: 'off' },
      ],
      sessions: [],
    });
  });

  it('are not looked for with a setting that is wrong', () => {
    const start = () =>
      claudeSource({
        env: { M_CONTROL_START_TIMES: 'no' },
        home,
        platform: 'linux',
        clock: new FakeClock(),
        onNotice: () => {},
      });
    expect(start).toThrow(ConfigError);
  });
});
