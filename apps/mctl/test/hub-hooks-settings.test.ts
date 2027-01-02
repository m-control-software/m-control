import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { HookPolicy } from '@m-control/agents';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Machine,
  askedWith,
  runHookSettings,
} from '../src/commands/hub-hooks-settings';

/**
 * `mctl hub hooks install | remove | status` with real files. What the text becomes: packages/agents/test/claude-hooks.test.ts.
 * Whatever goes wrong with a file: foreign-file.test.ts.
 */

const WINDOWS = process.platform === 'win32';
/** In every folder, and in what the files hold. No output may have it. */
const MARK = 'zzmarkzz';
const NO_POLICY: HookPolicy = { seen: null, isUnread: false };

let home: string;
let out: string[];
let err: string[];
let policy: HookPolicy;
let env: NodeJS.ProcessEnv;
let asked: string[];
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), `${MARK} home-`));
  [out, err, asked, policy, env] = [[], [], [], NO_POLICY, {}];
  vi.spyOn(console, 'log').mockImplementation((line) => void out.push(line));
  vi.spyOn(console, 'error').mockImplementation((line) => void err.push(line));
  write('.m-control/app/launch.js', '');
  write('.claude/settings.json', BEFORE);
});
afterEach(() => {
  vi.restoreAllMocks();
  expect([...out, ...err].join('\n')).not.toContain(MARK);
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 10 });
});

const at = (name: string) => path.join(home, name);
function write(name: string, text: string) {
  fs.mkdirSync(path.dirname(at(name)), { recursive: true });
  fs.writeFileSync(at(name), text);
}
const read = (name = '.claude/settings.json') =>
  fs.readFileSync(at(name), 'utf-8');
const textOf = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
const BEFORE = textOf({
  env: { TOKEN: MARK },
  hooks: { Stop: [{ hooks: [{ type: 'command', command: MARK }] }] },
});
const config = (profiles: unknown) =>
  write(
    '.m-control/config.json',
    JSON.stringify({ configVersion: 1, agents: { claude: { profiles } } })
  );
/** Two profiles next to the usual folder. */
const twoProfiles = () => {
  config([{ label: 'work', dir: at('work') }, { dir: at('other') }]);
  write('work/settings.json', BEFORE);
  write('other/settings.json', BEFORE);
};

function run(command: string): Promise<number> {
  [out.length, err.length] = [0, 0];
  const machine: Machine = {
    home,
    env,
    platform: process.platform,
    args: [
      at('.m-control/app/launch.js'),
      '--hook',
      'apps/hook/report.js',
      'claude',
    ],
    policyOf: async (dir) => {
      asked.push(path.basename(dir));
      return policy;
    },
  };
  const words = askedWith(command.split(' '));
  if (!words) throw new Error(`no such command: ${command}`);
  return runHookSettings(words, machine, 'Usage: --profile=<label>');
}
const said = () => [...out, ...err].join('\n');
const filesOf = (folder: string) => fs.readdirSync(at(folder)).sort();
const isInstalled = (name?: string) =>
  read(name).includes('"apps/hook/report.js"');

describe('mctl hub hooks', () => {
  it('installs, shows and removes, with a copy for each change', async () => {
    expect(await run('status')).toBe(0);
    expect(out[0]).toBe('Claude Code, the usual folder: not installed.');
    expect(filesOf('.claude')).toEqual(['settings.json']);

    expect(await run('install')).toBe(0);
    const [copy] = filesOf('.claude').filter((name) => name.endsWith('.bak'));
    expect(out[0]).toBe(
      `OK Claude Code, the usual folder: 2 hooks added. The file from before is next to it, with every token that it had: ${copy}`
    );
    expect(read(`.claude/${copy}`)).toBe(BEFORE);
    expect(out.at(-1)).toContain('start it again');
    const { hooks, ...others } = JSON.parse(read());
    const { Stop, ...ours } = hooks;
    expect({ ...others, hooks: { Stop } }).toEqual(JSON.parse(BEFORE));
    const args = [at('.m-control/app/launch.js')];
    args.push('--hook', 'apps/hook/report.js', 'claude');
    const hook = { type: 'command', command: 'node', args, timeout: 5 };
    expect(ours).toEqual({
      PermissionRequest: [{ hooks: [hook] }],
      Notification: [{ hooks: [hook] }],
    });

    expect(await run('status')).toBe(0);
    expect(out[0]).toBe('Claude Code, the usual folder: installed.');
    const installed = read();
    expect(await run('install')).toBe(0);
    expect(out[0]).toContain('installed already. Nothing was changed.');
    expect(said()).not.toContain('start it again');
    expect(read()).toBe(installed);
    expect(filesOf('.claude')).toHaveLength(2);

    expect(await run('remove')).toBe(0);
    expect(out[0]).toContain('2 hooks taken out.');
    expect(read()).toBe(BEFORE);
    expect(await run('remove')).toBe(0);
    expect(out).toEqual([
      'OK Claude Code, the usual folder: nothing to take out. Nothing was changed.',
    ]);
    expect(filesOf('.claude')).toHaveLength(3);
  });

  it('writes a file where there is none, and removes nothing there', async () => {
    fs.rmSync(at('.claude/settings.json'));
    expect(await run('remove')).toBe(0);
    expect(filesOf('.claude')).toEqual([]);
    expect(await run('install')).toBe(0);
    expect(out[0]).toBe('OK Claude Code, the usual folder: 2 hooks added.');
    expect(filesOf('.claude')).toEqual(['settings.json']);
  });

  it('says what it has replaced, and what it found that is not as it writes it', async () => {
    await run('install');
    write(
      '.claude/settings.json',
      read().replace('"timeout": 5', '"timeout": 6')
    );
    expect(await run('status')).toBe(0);
    expect(out[0]).toContain('not as this version writes it');
    expect(await run('install')).toBe(0);
    expect(out[0]).toContain('1 hook of m-control replaced, which was not');
    expect(read()).not.toContain('"timeout": 6');
  });

  it.each(['install', 'remove'])(
    'takes out the old hooks of agent-status with %s',
    async (action) => {
      const command = `node "${at('m/tools/agents/agent-status/hooks/claude-session-hook.js')}"`;
      const Stop = [{ hooks: [{ type: 'command', command }] }];
      write(
        '.claude/settings.json',
        textOf({ hooks: { Stop, Notification: Stop } })
      );
      await run('status');
      expect(out[0]).toContain(
        'not installed. 2 old hooks of agent-status are there'
      );
      expect(await run(action)).toBe(0);
      expect(out[0]).toContain('2 old hooks of agent-status taken out');
      expect(read()).not.toContain('claude-session-hook.js');
    }
  );

  it('says that the settings themselves switch every hook off', async () => {
    write('.claude/settings.json', '{"disableAllHooks": true}');
    for (const command of ['status', 'install', 'install']) {
      expect(await run(command)).toBe(0);
      expect(out[0]).toContain('disableAllHooks is on in them');
    }
    await run('remove');
    expect(said()).not.toContain('disableAllHooks');
  });
});

describe('the profiles', () => {
  it('are all meant, and each has its line, with its label or its number', async () => {
    twoProfiles();
    expect(await run('install')).toBe(0);
    expect(await run('remove --profile=work')).toBe(0);
    expect(out).toHaveLength(1);
    expect(await run('status')).toBe(0);
    expect(out.slice(0, 3)).toEqual([
      'Claude Code, the usual folder: installed.',
      'Claude Code, "work": not installed.',
      'Claude Code, entry 2 of the config: installed.',
    ]);
  });

  it('are changed when the one before cannot be, and the exit code says so', async () => {
    twoProfiles();
    write('work/settings.json', `{ "a": "${MARK}" } // ${MARK}`);
    const before = read('work/settings.json');
    expect(await run('install')).toBe(1);
    expect(read('work/settings.json')).toBe(before);
    expect(filesOf('work')).toEqual(['settings.json']);
    expect(isInstalled('other/settings.json')).toBe(true);
    expect(err[0]).toContain(
      'Claude Code, "work": settings.json is not plain JSON'
    );
    expect(await run('status')).toBe(1);
  });

  it('are not touched for a label that none has, and its name is not repeated', async () => {
    twoProfiles();
    expect(await run('install --profile=home')).toBe(1);
    expect(err.join('\n')).toMatch(/has that label.*--profile=<label>/s);
    expect(said()).not.toContain('home');
    expect(read()).toBe(BEFORE);
    expect(asked).toEqual([]);
  });

  it('do nothing in a terminal with the signs of a label', async () => {
    config([{ label: 'a\u001b[2J\nOK', dir: at('work') }]);
    write('work/settings.json', '{}');
    await run('status');
    expect(out[1]).toBe('Claude Code, "a\\u001b[2J\\nOK": not installed.');
  });

  it('are the usual folder that nobody named only when it is there', async () => {
    config([{ label: 'work', dir: at('work') }]);
    write('work/settings.json', '{}');
    fs.rmSync(at('.claude'), { recursive: true });
    expect(await run('install')).toBe(0);
    expect(out[0]).toContain('left out, because it is not there');
    expect(fs.existsSync(at('.claude'))).toBe(false);
    expect(await run('status')).toBe(0);
    expect(await run('remove')).toBe(0);
  });

  it('are refused when their folder is not there', async () => {
    config([{ label: 'work', dir: at('work') }]);
    expect(await run('install')).toBe(1);
    expect(err[0]).toContain('there is no such folder');
    expect(fs.existsSync(at('work'))).toBe(false);
    expect(said()).not.toContain('by hand');
  });

  it('are the folder of CLAUDE_CONFIG_DIR when the config names none', async () => {
    env = { CLAUDE_CONFIG_DIR: at('work') };
    write('work/settings.json', '{}');
    expect(await run('install')).toBe(0);
    expect(out[0]).toContain(
      'the folder that CLAUDE_CONFIG_DIR names: 2 hooks'
    );
    expect(isInstalled('work/settings.json')).toBe(true);
    expect(read()).toBe(BEFORE);
  });

  it.runIf(WINDOWS)('are never on another computer', async () => {
    env = { CLAUDE_CONFIG_DIR: '\\\\server\\share' };
    expect(await run('install')).toBe(1);
    expect(err[0]).toContain('on another computer');
    expect(asked).toEqual([]);
  });

  it.each(['{ not json', JSON.stringify({ configVersion: 1, agents: 7 })])(
    'are not guessed when the config cannot be used: %s',
    async (text) => {
      write('.m-control/config.json', text);
      for (const command of ['install', 'remove', 'status'])
        expect(await run(command)).toBe(1);
      expect(said()).toMatch(/Nothing was changed.*mctl doctor/s);
      expect(read()).toBe(BEFORE);
    }
  );
});

describe('what stops it', () => {
  const SEEN: HookPolicy = {
    seen: { setting: 'allowManagedHooksOnly', place: 'server' },
    isUnread: false,
  };

  it('is a policy that is seen, for install alone', async () => {
    await run('install');
    const installed = read();
    policy = SEEN;
    expect(await run('status')).toBe(0);
    expect(out[0]).toBe(
      'Claude Code, the usual folder: installed. Blocked by policy: allowManagedHooksOnly in the settings that the server of Claude sent.'
    );
    expect(out[1]).toMatch(/seen is no proof/);
    expect(await run('install')).toBe(1);
    expect(err[0]).toContain('Blocked by policy: allowManagedHooksOnly');
    expect(err[0]).toContain('Nothing was changed');
    expect(said()).not.toContain('by hand');
    expect(read()).toBe(installed);

    asked = [];
    expect(await run('remove')).toBe(0);
    expect(read()).toBe(BEFORE);
    // So reg.exe does not run either.
    expect(asked).toEqual([]);
  });

  it('is no policy that is not seen, which is no proof either', async () => {
    policy = { seen: null, isUnread: true };
    for (const command of ['status', 'install']) {
      expect(await run(command)).toBe(0);
      expect(said()).toMatch(/saw no policy.*no proof.*could not be read/s);
    }
  });

  it('is that no m-control is installed', async () => {
    fs.rmSync(at('.m-control/app'), { recursive: true });
    expect(await run('install')).toBe(1);
    expect(err.join('\n')).toMatch(
      /run the installed m-control.*scripts\/install/s
    );
    expect(read()).toBe(BEFORE);
    expect(await run('remove')).toBe(0);
    expect(await run('status')).toBe(0);
  });

  it('is a Claude Code that runs there and is too old', async () => {
    write(
      `.claude/sessions/${process.pid}.json`,
      JSON.stringify({ version: '2.1.138', credential: MARK })
    );
    expect(await run('install')).toBe(1);
    expect(err[0]).toContain('It has to be 2.1.139 or later');
    expect(read()).toBe(BEFORE);
    expect(await run('remove')).toBe(0);
  });

  it.each([
    ['not plain JSON', `{ "a": 1, // ${MARK}\n }`],
    ['no object', `["${MARK}"]`],
    ['not an object with a list for each event', `{"hooks":["${MARK}"]}`],
    ['would not be the same', `{"${MARK}":1,"${MARK}":2}`],
    ['larger than a megabyte', `{"a":"${'x'.repeat(1024 * 1024)}"}`],
  ])(
    'is a file that is %s, and it says how to do it by hand',
    async (why, text) => {
      write('.claude/settings.json', text);
      for (const command of ['install', 'remove']) {
        expect(await run(command)).toBe(1);
        expect(err[0]).toContain(why);
        expect(err[0]).toContain('Nothing was changed.');
        expect(err.join('\n')).toMatch(
          /To do it by hand.*apps\/hook\/report\.js/s
        );
      }
      expect(read()).toBe(text);
      expect(filesOf('.claude')).toEqual(['settings.json']);
    }
  );

  it('is a file with a second name, or a link', async () => {
    write('own/settings.json', BEFORE);
    fs.rmSync(at('.claude/settings.json'));
    if (WINDOWS)
      fs.linkSync(at('own/settings.json'), at('.claude/settings.json'));
    else fs.symlinkSync(at('own/settings.json'), at('.claude/settings.json'));
    expect(await run('install')).toBe(1);
    expect(err[0]).toContain('is a link');
    expect(read('own/settings.json')).toBe(BEFORE);
    expect(filesOf('own')).toEqual(['settings.json']);
  });

  it('is a file that nobody may write to', async () => {
    fs.chmodSync(at('.claude/settings.json'), 0o444);
    expect(await run('install')).toBe(1);
    expect(err[0]).toContain('is protected');
    fs.chmodSync(at('.claude/settings.json'), 0o644);
  });
});

it('gives an entry to add by hand that is what install writes', async () => {
  write('.claude/settings.json', '[]');
  await run('install');
  const entry = err
    .join('\n')
    .split('\n')
    .find((line) => line.startsWith('  {'));
  const args = ['<home>/.m-control/app/launch.js', '--hook'];
  args.push('apps/hook/report.js', 'claude');
  write('.claude/settings.json', '{}');
  await run('install');
  const [group] = JSON.parse(read()).hooks.Notification;
  group.hooks[0].args = args;
  expect(JSON.parse(entry ?? '')).toEqual(group);
});

it.each([
  [[], undefined],
  [['install'], { action: 'install', label: null }],
  [['status', '--profile=a b=c'], { action: 'status', label: 'a b=c' }],
  [['status', '--profile'], undefined],
  [['status', '--profile='], undefined],
  [['status', 'x--profile=a'], undefined],
  [['toString'], undefined],
])('takes %j for %j', (words, what) =>
  expect(askedWith(words as string[])).toEqual(what)
);
