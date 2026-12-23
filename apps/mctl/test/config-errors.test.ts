import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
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
