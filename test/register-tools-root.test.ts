import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

/**
 * scripts/register-tools-root.mjs, the step both installers use to add the
 * checkout's tools/ to an existing config. The installers themselves are never
 * run here: they change the user's PATH and home.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'register-tools-root.mjs');
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const FAKE_TOKEN = 'fake-token-zażółć-1234567890';
const onWindows = process.platform === 'win32';

let dir: string;
let configPath: string;
let toolsRoot: string;

function register(
  args: string[] = [configPath, toolsRoot],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}
) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    cwd: options.cwd ?? dir,
    env: { ...process.env, ...options.env },
  });
}

/** Two-space JSON is what the script writes, so four proves "not rewritten". */
function configWith(paths?: unknown): string {
  return JSON.stringify(
    {
      configVersion: 1,
      tools: { demo: { token: FAKE_TOKEN, folder: 'Zdjęcia 📷' } },
      ...(paths === undefined ? {} : { paths }),
    },
    null,
    4
  );
}

function readConfig() {
  return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
}

/** Runs `act` and checks that it did not write the config, not even the same bytes. */
function expectUntouched(act: () => void): void {
  const before = fs.readFileSync(configPath);
  const old = new Date('2020-01-01T00:00:00Z');
  fs.utimesSync(configPath, old, old);
  act();
  expect(fs.readFileSync(configPath).equals(before)).toBe(true);
  expect(fs.statSync(configPath).mtimeMs).toBe(old.getTime());
  expect(fs.readdirSync(dir)).toEqual(['config.json']);
}

beforeAll(() => {
  // The script runs outside Vitest, so it loads core from dist/. Build it, or
  // this suite would test whatever was built last.
  const r = spawnSync(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '-p', 'packages/core'],
    { cwd: REPO_ROOT, encoding: 'utf8' }
  );
  expect(r.status, r.stdout + r.stderr).toBe(0);
}, 120_000);

beforeEach(() => {
  vi.stubEnv('M_CONTROL_TOOLS_ROOT', '');
  // A space in the path, as in many Windows user folders.
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'register root-'));
  configPath = path.join(dir, 'config.json');
  toolsRoot = path.join(dir, 'checkout', 'tools');
});

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('a root that is not registered yet', () => {
  it('is added last, and everything else stays', () => {
    const other = path.join(dir, 'other');
    fs.writeFileSync(
      configPath,
      configWith({ toolsRoots: [other, `${other}/`], extra: true })
    );

    const r = register();

    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(toolsRoot);
    expect(readConfig()).toEqual({
      configVersion: 1,
      tools: { demo: { token: FAKE_TOKEN, folder: 'Zdjęcia 📷' } },
      paths: { toolsRoots: [other, `${other}/`, toolsRoot], extra: true },
    });
    expect(fs.readdirSync(dir)).toEqual(['config.json']);
  });

  it.each([
    ['no paths', undefined],
    ['null for paths', null],
    ['no toolsRoots', {}],
    ['null for toolsRoots', { toolsRoots: null }],
    ['an empty list', { toolsRoots: [] }],
  ])('is added to a config with %s', (_what, paths) => {
    fs.writeFileSync(configPath, configWith(paths));
    expect(register().status).toBe(0);
    expect(readConfig()).toEqual({
      ...JSON.parse(configWith()),
      paths: { toolsRoots: [toolsRoot] },
    });
  });

  it('replaces null for toolsRoots and keeps the rest of paths', () => {
    fs.writeFileSync(configPath, configWith({ toolsRoots: null, extra: true }));
    expect(register().status).toBe(0);
    expect(readConfig().paths).toEqual({
      toolsRoots: [toolsRoot],
      extra: true,
    });
  });

  it('is added although a relative entry points there today', () => {
    const relative = path.join('checkout', 'tools');
    fs.writeFileSync(configPath, configWith({ toolsRoots: [relative] }));
    expect(register().status).toBe(0);
    expect(readConfig().paths.toolsRoots).toEqual([relative, toolsRoot]);
  });

  it.runIf(onWindows)('is added although an entry has no drive', () => {
    // \x\tools means another directory once the current drive changes.
    const noDrive = toolsRoot.slice(2);
    fs.writeFileSync(configPath, configWith({ toolsRoots: [noDrive] }));
    expect(register().status).toBe(0);
    expect(readConfig().paths.toolsRoots).toEqual([noDrive, toolsRoot]);
  });

  it('is added although M_CONTROL_TOOLS_ROOT names it', () => {
    fs.writeFileSync(configPath, configWith({ toolsRoots: [] }));
    const r = register(undefined, { env: { M_CONTROL_TOOLS_ROOT: toolsRoot } });
    expect(r.status, r.stderr).toBe(0);
    expect(readConfig().paths.toolsRoots).toEqual([toolsRoot]);
  });

  it('is added to a config with a BOM, which is gone afterwards', () => {
    fs.writeFileSync(
      configPath,
      Buffer.concat([BOM, Buffer.from(configWith())])
    );
    expect(register().status).toBe(0);
    expect(fs.readFileSync(configPath)[0]).toBe('{'.charCodeAt(0));
    expect(readConfig().tools.demo).toEqual({
      token: FAKE_TOKEN,
      folder: 'Zdjęcia 📷',
    });
  });

  it('is saved by replacing the file, never by writing into it', () => {
    // A crash halfway through must leave the old config, not half of the new.
    fs.writeFileSync(configPath, configWith());
    const before = fs.statSync(configPath, { bigint: true }).ino;
    expect(register().status).toBe(0);
    expect(fs.statSync(configPath, { bigint: true }).ino).not.toBe(before);
  });

  it.skipIf(onWindows)('keeps the file mode and a symlinked config', () => {
    const real = path.join(dir, 'dotfiles');
    fs.mkdirSync(real);
    fs.writeFileSync(path.join(real, 'mctl.json'), configWith(), {
      mode: 0o600,
    });
    fs.symlinkSync(path.join(real, 'mctl.json'), configPath);

    expect(register().status).toBe(0);

    expect(fs.lstatSync(configPath).isSymbolicLink()).toBe(true);
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
    expect(readConfig().paths.toolsRoots).toEqual([toolsRoot]);
    expect(fs.readdirSync(real)).toEqual(['mctl.json']);
  });
});

describe('a root that is already registered', () => {
  const spellings: Array<[string, (root: string) => string]> = [
    ['the same text', (root) => root],
    ['a trailing slash', (root) => root + path.sep],
    ['a redundant segment', (root) => root + path.sep + '.'],
  ];
  if (onWindows) {
    spellings.push(
      ['forward slashes', (root) => root.replaceAll('\\', '/')],
      ['a lower-case drive', (root) => root[0].toLowerCase() + root.slice(1)],
      ['upper case', (root) => root.toUpperCase()],
      ['all of them', (root) => root.toLowerCase().replaceAll('\\', '/') + '/']
    );
  }

  it.each(spellings)('leaves the file alone: %s', (_what, spell) => {
    fs.writeFileSync(
      configPath,
      configWith({ toolsRoots: [path.join(dir, 'other'), spell(toolsRoot)] })
    );
    expectUntouched(() => {
      const r = register();
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toContain('already registered');
    });
  });

  it('leaves the file alone when M_CONTROL_TOOLS_ROOT names another', () => {
    fs.writeFileSync(configPath, configWith({ toolsRoots: [toolsRoot] }));
    expectUntouched(() => {
      const env = { M_CONTROL_TOOLS_ROOT: path.join(dir, 'elsewhere') };
      expect(register(undefined, { env }).status).toBe(0);
    });
  });

  it('adds nothing on a second install', () => {
    fs.writeFileSync(configPath, configWith());
    expect(register().status).toBe(0);
    expectUntouched(() => expect(register().status).toBe(0));
  });
});

describe('a config it cannot use', () => {
  const secret = `"token": "${FAKE_TOKEN}"`;

  it.each([
    ['broken JSON', `{ "tools": { "demo": { ${secret} } }`],
    ['a token where JSON breaks', FAKE_TOKEN],
    ['an empty file', ''],
    ['a list at the root', `[{ ${secret} }]`],
    ['paths that is not an object', `{ ${secret}, "paths": "x" }`],
    ['paths that is a list', `{ ${secret}, "paths": [] }`],
    [
      'toolsRoots that is not an array',
      `{ ${secret}, "paths": { "toolsRoots": "${FAKE_TOKEN}" } }`,
    ],
    [
      'toolsRoots with something else than strings',
      `{ "paths": { "toolsRoots": [{ ${secret} }] } }`,
    ],
  ])('is left alone, named, and never quoted: %s', (_what, content) => {
    fs.writeFileSync(configPath, content);
    expectUntouched(() => {
      const r = register();
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(configPath);
      expect(r.stdout + r.stderr).not.toContain('fake-token');
    });
  });

  it('is left alone when it is not UTF-8, instead of saving damaged text', () => {
    fs.writeFileSync(
      configPath,
      Buffer.from('{ "a": "Zdj\u00eacia" }', 'latin1')
    );
    expectUntouched(() => {
      const r = register();
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(configPath);
      expect(r.stderr).toContain('UTF-8');
    });
  });

  it('is reported when it does not exist', () => {
    const r = register();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(configPath);
    expect(fs.existsSync(configPath)).toBe(false);
  });
});

it('refuses missing arguments and a relative tools root', () => {
  fs.writeFileSync(configPath, configWith());
  expectUntouched(() => {
    expect(register([]).status).toBe(2);
    expect(register([configPath]).status).toBe(2);
    expect(register([configPath, 'tools']).status).toBe(2);
  });
});

describe('the installers', () => {
  const read = (name: string) =>
    fs.readFileSync(path.join(REPO_ROOT, 'scripts', name), 'utf-8');

  it('install.ps1 calls the script, stops when it fails, and writes no config', () => {
    const text = read('install.ps1');
    expect(text).toMatch(
      /^\s*node \$registerScript \$configPath \$repoToolsRoot\r?\n\s*if \(\$LASTEXITCODE -ne 0\) \{ throw /m
    );
    expect(text).toContain('scripts\\register-tools-root.mjs');
    expect(text).not.toMatch(/ConvertTo-Json|ConvertFrom-Json/);
    expect(text).not.toMatch(/(Set|Add|Get)-Content[^\n]*\$configPath/);
  });

  it('install.sh calls the script, stops when it fails, and writes no config', () => {
    const text = read('install.sh');
    expect(text).toMatch(/^set -euo pipefail$/m);
    // On a line of its own: `|| …` or an `if` around it would disarm set -e.
    expect(text).toMatch(
      /^\s*node "\$REPO_ROOT\/scripts\/register-tools-root\.mjs" "\$CONFIG_PATH" "\$REPO_TOOLS_ROOT"$/m
    );
    expect(text).not.toMatch(/writeFileSync|JSON\.parse/);
    expect(text).not.toMatch(/>\s*"?\$CONFIG_PATH/);
  });
});
