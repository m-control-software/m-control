import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { discoverTools, isPythonTooOld, OLDEST_PYTHON } from '@m-control/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runDoctor } from '../src/commands/doctor';
import { runList } from '../src/commands/list';
import { runRun } from '../src/commands/run';

/**
 * The config holds tokens, and a terminal ends up in screenshots, logs and
 * agent transcripts. A config that mctl cannot read must be named there and
 * never quoted.
 *
 * HOME points at a sandbox and M_CONTROL_TOOLS_ROOT at an empty folder, so the
 * tests never read the machine's own config.
 */

// Real code, but a test can see which roots would be scanned, and declare the Python of
// this machine too old.
vi.mock('@m-control/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@m-control/core')>();
  return {
    ...core,
    discoverTools: vi.fn(core.discoverTools),
    isPythonTooOld: vi.fn(core.isPythonTooOld),
  };
});

const FAKE_TOKEN = 'fake-token-1234567890';

let sandbox: string;
let configPath: string;
let output: string;

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-config-'));
  configPath = path.join(sandbox, '.m-control', 'config.json');
  fs.mkdirSync(path.dirname(configPath));
  fs.mkdirSync(path.join(sandbox, 'tools'));
  vi.stubEnv('HOME', sandbox);
  vi.stubEnv('USERPROFILE', sandbox);
  vi.stubEnv('M_CONTROL_TOOLS_ROOT', path.join(sandbox, 'tools'));

  output = '';
  const capture = (...args: unknown[]) => {
    output += args.map(String).join(' ') + '\n';
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(capture);
  vi.spyOn(process.stderr, 'write').mockImplementation(capture);
  vi.spyOn(console, 'log').mockImplementation(capture);
  vi.spyOn(console, 'error').mockImplementation(capture);
  // doctor ends a failed check with process.exit(1).
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe.each([
  ['only the token', FAKE_TOKEN],
  ['a token without quotes', `{ "tools": { "x": ${FAKE_TOKEN} } }`],
  ['a token as configVersion', `{ "configVersion": "${FAKE_TOKEN}" }`],
])('a config with %s', (_what, content) => {
  it.each<[string, () => unknown]>([
    ['run', () => runRun(['any-tool'])],
    ['list', () => runList()],
    ['doctor', () => runDoctor()],
  ])('is named and never quoted by mctl %s', async (_command, act) => {
    fs.writeFileSync(configPath, content);
    await act();
    expect(output).toContain(configPath);
    // Node shortens what it quotes, so look for parts of the token too.
    expect(output).not.toMatch(/fake|token-1|567890/);
  });
});

describe('a config with a string for toolsRoots', () => {
  beforeEach(() => {
    fs.writeFileSync(
      configPath,
      '{ "configVersion": 1, "tools": {}, "paths": { "toolsRoots": "/" } }'
    );
  });

  it('makes mctl list warn and scan nothing from it', () => {
    // The variable would win over the config and hide the fault.
    vi.stubEnv('M_CONTROL_TOOLS_ROOT', '');
    // Never the real thing here: a failure would scan the whole disk.
    const scan = vi
      .mocked(discoverTools)
      .mockClear()
      .mockReturnValueOnce({ tools: [], errors: [] });

    runList();

    expect(scan).toHaveBeenCalledTimes(1);
    expect(scan.mock.calls[0][0]).not.toContain(path.resolve('/'));
    expect(output).toContain('[warn] ignoring invalid config');
    expect(output).toContain('paths.toolsRoots must be an array of strings');
  });

  it('is reported by mctl doctor, which finishes its other checks', () => {
    runDoctor();
    expect(output).toMatch(/\[FAIL\] .*paths\.toolsRoots must be an array/);
    expect(output).toContain('Tool config');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});

/** What was left out because of the config must not look like a finding. */
describe('after a config error', () => {
  beforeEach(() => {
    setUp({}, { requiredConfig: ['probe.token'] });
    fs.writeFileSync(
      configPath,
      `{ "configVersion": 1, "tools": { "probe": { "token": "${FAKE_TOKEN}", } } }`
    );
  });

  it('mctl doctor says what it did not check, and calls no key missing', () => {
    runDoctor();
    expect(output).toMatch(/\[FAIL\] Invalid JSON in global config/);
    expect(output).toContain('[ ok ] 1 tool(s) discovered');
    expect(output).toMatch(/\[warn\] .*tools roots from the config .*not incl/);
    expect(output).toMatch(/\[warn\] required keys .*not checked/);
    expect(output).not.toMatch(/missing|probe\.token/);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('mctl list says that the roots from the config are not included', () => {
    const stderr = vi.mocked(process.stderr.write);
    runList();
    expect(stderr.mock.calls.join('')).toMatch(
      /tools roots from the config .*not included/
    );
    expect(output).toContain('Reports a result');
  });
});

describe('a runtime that is not found', () => {
  beforeEach(() => {
    setUp({}, { runtime: 'python' });
    // node is started by its full path, so it is found all the same.
    vi.stubEnv('PATH', path.join(sandbox, 'nowhere'));
  });

  it('is a failure of mctl doctor', () => {
    runDoctor();
    expect(output).toMatch(/\[FAIL\] python -> "python3?" not found/);
    expect(output).not.toContain('commands from the config');
  });

  it('is a warning when the config could not say which command to use', () => {
    const dir = path.join(sandbox, 'tools', 'test');
    const manifest = fs
      .readFileSync(path.join(dir, 'probe', 'manifest.json'), 'utf-8')
      .replace('"probe"', '"other"')
      .replace('"python"', '"node"');
    fs.mkdirSync(path.join(dir, 'other'));
    fs.writeFileSync(path.join(dir, 'other', 'manifest.json'), manifest);
    fs.writeFileSync(configPath, '{ "runtimes": { "python": "py", } }');

    runDoctor();

    expect(output).toMatch(
      /\[warn\] python -> "python3?" not found.*commands from the config were not used/
    );
    expect(output).toContain('[ ok ] node -> ');
    const failures = output.split('\n').filter((l) => l.startsWith('  [FAIL]'));
    expect(failures).toEqual([expect.stringContaining('Invalid JSON')]);
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});

describe('a runtime that starts and does not answer in time', () => {
  /** Node needs longer than that on every machine. */
  const TOO_SHORT_MS = 1;

  it.each(['node', 'python', 'powershell', 'dotnet'])(
    'is neither missing nor good, but a warning of mctl doctor: %s',
    (runtime) => {
      setUp({ runtimes: { [runtime]: process.execPath } }, { runtime });
      runDoctor(TOO_SHORT_MS);
      const lines = output
        .split('\n')
        .filter((l) => l.includes(`${runtime} ->`));
      expect(lines).toEqual([
        expect.stringMatching(/^ {2}\[warn\] .*did not answer within 0\.001 s/),
      ]);
      expect(lines[0]).toContain(process.execPath);
      expect(lines[0]).toContain("Run 'mctl doctor' again");
      expect(output).not.toMatch(/not found|Install it|FAIL|All checks passed/);
      expect(output).toContain('one of them got no answer');
      expect(process.exit).not.toHaveBeenCalled();
    }
  );

  it('does not hide what is wrong elsewhere', () => {
    setUp({}, { requiredConfig: ['probe.token'] });
    runDoctor(TOO_SHORT_MS);
    expect(output).toContain('did not answer within');
    expect(output).toContain('Doctor found problems');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});

const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
const hasPython = spawnSync(PYTHON, ['--version']).status === 0;

describe.skipIf(!hasPython)('the version of Python', () => {
  beforeEach(() => setUp({}, { runtime: 'python' }));

  it('is shown by mctl doctor', () => {
    runDoctor();
    expect(output).toMatch(/\[ ok \] python -> python3? \(Python 3\.\d+\.\d+/);
    expect(process.exit).not.toHaveBeenCalled();
  });

  it('is a failure of mctl doctor when it is too old', () => {
    vi.mocked(isPythonTooOld).mockReturnValueOnce(true);
    runDoctor();
    expect(output).toMatch(
      /\[FAIL\] python -> "python3?" is Python 3\.\d+\.\d+/
    );
    expect(output).toContain(OLDEST_PYTHON);
    expect(output).toContain('runtimes.python');
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('is a warning when the config could not say which command to use', () => {
    vi.mocked(isPythonTooOld).mockReturnValueOnce(true);
    fs.writeFileSync(configPath, '{ "runtimes": { "python": "py", } }');
    runDoctor();
    expect(output).toMatch(
      /\[warn\] python -> .* is Python 3.*commands from the config were not used/
    );
    const failures = output.split('\n').filter((l) => l.startsWith('  [FAIL]'));
    expect(failures).toEqual([expect.stringContaining('Invalid JSON')]);
  });
});

// A script without an extension is no program on Windows.
it.skipIf(process.platform === 'win32')(
  'mctl doctor reads the version of Python 2, which is on stderr',
  () => {
    const command = path.join(sandbox, 'python2');
    fs.writeFileSync(command, '#!/bin/sh\necho Python 2.7.18 >&2\n', {
      mode: 0o755,
    });
    setUp({ runtimes: { python: command } }, { runtime: 'python' });
    runDoctor();
    expect(output).toMatch(/\[FAIL\] python -> ".*" is Python 2\.7\.18/);
  }
);

it('mctl doctor warns when the command for Python is none', () => {
  // `node --version` answers too, but not as a Python.
  setUp({ runtimes: { python: process.execPath } }, { runtime: 'python' });
  runDoctor();
  expect(output).toMatch(/\[warn\] python -> ".*" did not say its version/);
  expect(process.exit).not.toHaveBeenCalled();
});

it('without a config, mctl doctor still names a missing key', () => {
  setUp({}, { requiredConfig: ['probe.token'] });
  fs.rmSync(configPath);
  runDoctor();
  expect(output).toMatch(/\[FAIL\] probe is missing .*: probe\.token/);
  expect(output).not.toMatch(/not checked|not included/);
});

describe('a tools root that is a file', () => {
  let file: string;

  beforeEach(() => {
    file = path.join(sandbox, 'notes.txt');
    fs.writeFileSync(file, '');
    setUp({});
    const roots = [file, path.join(sandbox, 'tools')];
    vi.stubEnv('M_CONTROL_TOOLS_ROOT', roots.join(path.delimiter));
  });

  const warnings = () =>
    vi.mocked(process.stderr.write).mock.calls.join('').split('\n');

  it('does not keep mctl list from the other tools', () => {
    runList();
    expect(output).toContain('Reports a result');
    expect(warnings()[0]).toContain(file);
    expect(warnings()[0]).not.toContain('manifest');
  });

  it('leaves mctl list without a tool, and is named, when it is the only one', () => {
    vi.stubEnv('M_CONTROL_TOOLS_ROOT', file);
    runList();
    expect(warnings()[0]).toContain(`[warn] Skipping ${file}`);
    expect(output).toContain('No tools found.');
    // Exit code 0.
    expect(process.exit).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  it('does not keep mctl run from the other tools', async () => {
    expect(await runRun(['probe', '--json'])).toBe(0);
    expect(warnings()[0]).toContain(file);
    expect(warnings()[0]).not.toContain('manifest');
  });

  it('is one failure of mctl doctor, which checks the other tools', () => {
    runDoctor();
    const failures = output.split('\n').filter((l) => l.startsWith('  [FAIL]'));
    expect(failures).toEqual([expect.stringContaining(file)]);
    expect(output).toContain('[ ok ] 1 tool(s) discovered');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});

/** One node tool and a config. `manifest` replaces keys of its manifest. */
function setUp(config: object, manifest: object = {}): void {
  const dir = path.join(sandbox, 'tools', 'test', 'probe');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'manifest.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'probe',
      version: '0.1.0',
      name: 'Probe',
      description: 'Reports a result',
      runtime: 'node',
      entry: 'index.js',
      ...manifest,
    })
  );
  fs.writeFileSync(
    path.join(dir, 'index.js'),
    `setTimeout(() => console.log(JSON.stringify({ type: 'result',
         ts: new Date().toISOString(), toolId: 'probe', payload: {} })), 100);`
  );
  fs.writeFileSync(
    configPath,
    JSON.stringify({ configVersion: 1, tools: {}, ...config })
  );
}

describe('a value of the wrong type in runtimes', () => {
  it('is named and never quoted by mctl run', async () => {
    setUp({ runtimes: { node: [FAKE_TOKEN] } });
    expect(await runRun(['probe'])).toBe(1);
    expect(output).toContain('runtimes.node');
    expect(output).toContain('an array');
    expect(output).not.toMatch(/fake|token-1|567890/);
  });

  it('is reported by mctl doctor, which finishes its other checks', () => {
    setUp({ runtimes: { node: [FAKE_TOKEN] } });
    runDoctor();
    expect(output).toMatch(/\[FAIL\] runtimes\.node .* an array/);
    expect(output).toContain('Tool config');
    expect(output).not.toMatch(/fake|token-1|567890/);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('does not stop a tool of another runtime', async () => {
    setUp({ runtimes: { python: [FAKE_TOKEN] } });
    expect(await runRun(['probe', '--json'])).toBe(0);
    expect(output).toContain('"type":"result"');
    expect(output).not.toMatch(/fake|token-1|567890/);
  });
});

describe('an empty command in runtimes', () => {
  it.each(['', '  '])('ends mctl run with a clear message: %j', async (v) => {
    setUp({ runtimes: { node: v } });
    expect(await runRun(['probe'])).toBe(1);
    expect(output).toMatch(/runtimes\.node .* an empty or blank string/);
  });

  it.each(['', '  '])(
    'is reported by mctl doctor, which finishes its other checks: %j',
    (value) => {
      setUp({ runtimes: { node: value } });
      runDoctor();
      expect(output).toMatch(
        /\[FAIL\] runtimes\.node .* an empty or blank string/
      );
      expect(output).toContain('Tool config');
      expect(process.exit).toHaveBeenCalledWith(1);
    }
  );
});

describe('runtimes itself of the wrong type', () => {
  const WRONG: Array<[string, unknown]> = [
    ['a string', FAKE_TOKEN],
    ['an array', [FAKE_TOKEN]],
    ['a number', 1234567890],
    ['a boolean', true],
  ];

  // Whatever runtime the tool has: the section says nothing about any.
  it.each(
    ['node', 'python', 'powershell', 'dotnet'].flatMap((runtime) =>
      WRONG.map(([type, value]) => ({ runtime, type, value }))
    )
  )('stops mctl run of a $runtime tool: $type', async (t) => {
    setUp({ runtimes: t.value }, { runtime: t.runtime });
    expect(await runRun(['probe', '--json'])).toBe(1);
    expect(output).toContain(`runtimes must be an object, but it is ${t.type}`);
    expect(output).toContain(configPath);
    expect(output).not.toMatch(/"type"|fake|token-1|567890/);
  });

  it.each(WRONG)('is reported by mctl doctor, which goes on: %s', (type, v) => {
    setUp({ runtimes: v });
    runDoctor();
    expect(output).toMatch(
      new RegExp(`\\[FAIL\\] .*runtimes must be an object, but it is ${type}`)
    );
    expect(output).not.toContain('config valid');
    expect(output).toContain('[ ok ] 1 tool(s) discovered');
    expect(output).toContain('[ ok ] node -> ');
    expect(output).toContain('Tool config');
    expect(output).not.toMatch(/fake|token-1|567890/);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('counts as not set when it is null', async () => {
    setUp({ runtimes: null });
    expect(await runRun(['probe', '--json'])).toBe(0);
    runDoctor();
    expect(output).toContain('config valid');
  });
});

// Every place a budget can come from; all of them end in the runner.
describe('a budget above 2^31-1 ms', () => {
  it.each<[string, object, object]>([
    ['timeouts.tools', { timeouts: { tools: { probe: 2 ** 31 } } }, {}],
    ['timeouts.default', { timeouts: { default: 2 ** 31 } }, {}],
    [
      'the manifest, next to a default that is no number',
      { timeouts: { default: [FAKE_TOKEN] } },
      { timeoutMs: 2 ** 31 },
    ],
  ])(
    'does not stop the tool at once when it is in %s',
    async (_source, config, manifest) => {
      setUp(config, manifest);
      expect(await runRun(['probe', '--json'])).toBe(0);
      expect(output).not.toMatch(/RUNNER_TIMEOUT|fake|token-1|567890/);
    }
  );
});
