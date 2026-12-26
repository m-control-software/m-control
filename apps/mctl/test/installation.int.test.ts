import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runDoctor } from '../src/commands/doctor';
import { runInit } from '../src/commands/init';
import { runVersion } from '../src/commands/version';
import {
  describeInstallation,
  findRoot,
  previousVersion,
} from '../src/installation';
import { getToolsRoots } from '../src/paths';

/**
 * Which copy of m-control is running, and which tools belong to it (ADR-0016).
 * An installed version has the layout of a checkout, so one rule finds both.
 */

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

let sandbox: string;
let output: string;

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl installation-'));
  vi.stubEnv('HOME', sandbox);
  vi.stubEnv('USERPROFILE', sandbox);
  vi.stubEnv('M_CONTROL_TOOLS_ROOT', '');
  output = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    output += args.map(String).join(' ') + '\n';
  });
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(sandbox, { recursive: true, force: true });
});

function write(file: string, content: unknown): void {
  const full = path.join(sandbox, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, JSON.stringify(content));
}

const VERSION = '1.2.3-abc1234';

function installed(): string {
  write(`app/${VERSION}/install.json`, { formatVersion: 1, version: VERSION });
  return path.join(sandbox, 'app', VERSION);
}

describe('findRoot', () => {
  it.each([
    ['the bundle', ['dist', 'bundle']],
    ['the compiled files', ['dist']],
    ['the sources', ['src']],
  ])('finds the folder above apps/mctl from %s', (_what, inside) => {
    const root = path.join(sandbox, 'x');
    expect(findRoot(path.join(root, 'apps', 'mctl', ...inside))).toBe(root);
  });

  it('finds nothing for a bundle that was copied somewhere else', () => {
    expect(findRoot(sandbox)).toBeNull();
  });
});

describe('describeInstallation', () => {
  it.each([
    ['whole', '{ "current": "x" }'],
    ['damaged', '{'],
    ['empty', ''],
  ])('names an installed version, also when current.json is %s', (...row) => {
    const root = installed();
    fs.writeFileSync(path.join(sandbox, 'app', 'current.json'), row[1]);
    expect(describeInstallation(root)).toEqual({
      kind: 'installed',
      root,
      version: VERSION,
    });
  });

  it('marks a checkout as a development version', () => {
    write('package.json', { version: '1.2.3' });
    expect(describeInstallation(sandbox)).toEqual({
      kind: 'checkout',
      root: sandbox,
      version: '1.2.3-dev',
    });
  });
});

describe('previousVersion', () => {
  it('is the one that a rollback goes back to', () => {
    const root = installed();
    write('app/current.json', { current: VERSION, previous: '1.2.2-0000000' });
    expect(previousVersion(root)).toBe('1.2.2-0000000');
    write('app/current.json', { current: VERSION });
    expect(previousVersion(root)).toBeUndefined();
  });

  it('names a damaged file, and what to do', () => {
    const root = installed();
    fs.writeFileSync(path.join(sandbox, 'app', 'current.json'), '{');
    expect(() => previousVersion(root)).toThrow(/current\.json.*installer/);
  });
});

describe('what mctl shows', () => {
  it('--version names this checkout', () => {
    runVersion();
    expect(output).toMatch(/^mctl \d+\.\d+\.\d+-dev\n/);
    expect(output).toContain(`checkout: ${REPO_ROOT}`);
  });

  it('doctor does too', () => {
    runDoctor();
    expect(output).toMatch(/Installation\n {2}\[ ok \] \d+\.\d+\.\d+-dev, /);
    expect(output).toContain(REPO_ROOT);
  });
});

describe('getToolsRoots in a checkout', () => {
  const own = path.join(REPO_ROOT, 'tools');

  it('starts with its own tools, and adds those of the config', () => {
    const other = path.join(sandbox, 'personal');
    const config = {
      configVersion: 1 as const,
      tools: {},
      paths: { toolsRoots: [other] },
    };
    expect(getToolsRoots(config)).toEqual([own, other]);
    expect(getToolsRoots()).toEqual([own]);
  });
});

it('init registers no tools root', () => {
  runInit();
  const file = path.join(sandbox, '.m-control', 'config.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf-8'));
  expect(config.paths.toolsRoots).toEqual([]);
});
