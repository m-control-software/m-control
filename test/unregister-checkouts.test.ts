import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/unregister-checkouts.mjs: the step of an install that takes the tools
 * of a checkout out of an existing config. The file holds tokens.
 */

const SCRIPT = path.resolve(
  __dirname,
  '..',
  'scripts',
  'unregister-checkouts.mjs'
);
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const FAKE_TOKEN = 'fake-token-zażółć-1234567890';
const onWindows = process.platform === 'win32';

let dir: string;
let configPath: string;
/** The tools/ of a checkout of m-control. */
let tools: string;

/** Runs one of its functions in a process of its own, as the installer does. */
function run(
  name: 'unregisterCheckouts' | 'findCheckouts' | 'findCheckoutSettings'
) {
  const code = `import(${JSON.stringify(pathToFileURL(SCRIPT).href)})
    .then((m) => console.log(JSON.stringify(m.${name}(process.argv[1]))))
    .catch((err) => { console.error(err); process.exitCode = 1; });`;
  return spawnSync(process.execPath, ['-e', code, configPath], {
    encoding: 'utf8',
    cwd: dir,
    env: { ...process.env, HOME: dir, USERPROFILE: dir },
  });
}

function unregister(): string[] {
  const r = run('unregisterCheckouts');
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout);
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
  const entries = fs.readdirSync(dir);
  act();
  expect(fs.readFileSync(configPath).equals(before)).toBe(true);
  expect(fs.statSync(configPath).mtimeMs).toBe(old.getTime());
  expect(fs.readdirSync(dir)).toEqual(entries);
}

/** A repo with a tools/ folder. Returns that folder. */
function repo(folder: string, name: string, app = 'mctl'): string {
  const root = path.join(dir, folder);
  fs.mkdirSync(path.join(root, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(root, 'apps', app), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name }));
  return path.join(root, 'tools');
}

beforeEach(() => {
  // A space in the path, as in many Windows user folders.
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unregister root-'));
  configPath = path.join(dir, 'config.json');
  tools = repo('checkout', 'm-control');
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('the tools of a checkout', () => {
  it('go, from every checkout, and everything else stays', () => {
    const personal = repo('personal', 'm-control-personal');
    const second = repo('worktree', 'm-control');
    const gone = path.join(dir, 'not', 'there');
    fs.writeFileSync(
      configPath,
      configWith({
        toolsRoots: [personal, tools, gone, second, `${personal}/`],
        extra: true,
      })
    );

    expect(unregister()).toEqual([tools, second]);

    expect(readConfig()).toEqual({
      configVersion: 1,
      tools: { demo: { token: FAKE_TOKEN, folder: 'Zdjęcia 📷' } },
      paths: { toolsRoots: [personal, gone, `${personal}/`], extra: true },
    });
    expect(fs.readdirSync(dir)).not.toContainEqual(
      expect.stringMatching(/tmp$/)
    );
  });

  const spellings: Array<[string, (root: string) => string]> = [
    ['a trailing slash', (root) => root + path.sep],
    ['a redundant segment', (root) => root + path.sep + '.'],
  ];
  if (onWindows) {
    spellings.push(
      ['forward slashes', (root) => root.replaceAll('\\', '/')],
      ['a lower-case drive', (root) => root[0].toLowerCase() + root.slice(1)],
      ['upper case', (root) => root.toUpperCase()]
    );
  }
  it.each(spellings)('go when spelled with %s', (_what, spell) => {
    fs.writeFileSync(configPath, configWith({ toolsRoots: [spell(tools)] }));
    expect(unregister()).toEqual([spell(tools)]);
    expect(readConfig().paths.toolsRoots).toEqual([]);
  });

  it('go when the entry is a link to them', () => {
    const link = path.join(dir, 'link');
    fs.symlinkSync(tools, link, 'junction');
    fs.writeFileSync(configPath, configWith({ toolsRoots: [link] }));
    expect(unregister()).toEqual([link]);
  });

  it('go from a config with a BOM, which is gone afterwards', () => {
    fs.writeFileSync(
      configPath,
      Buffer.concat([BOM, Buffer.from(configWith({ toolsRoots: [tools] }))])
    );
    unregister();
    expect(fs.readFileSync(configPath)[0]).toBe('{'.charCodeAt(0));
    expect(readConfig().tools.demo.token).toBe(FAKE_TOKEN);
  });

  it('are taken out by replacing the file, never by writing into it', () => {
    // A crash halfway through must leave the old config, not half of the new.
    fs.writeFileSync(configPath, configWith({ toolsRoots: [tools] }));
    const before = fs.statSync(configPath, { bigint: true }).ino;
    unregister();
    expect(fs.statSync(configPath, { bigint: true }).ino).not.toBe(before);
  });

  it.skipIf(onWindows)('go from a symlinked config, whose mode stays', () => {
    const real = path.join(dir, 'mctl.json');
    fs.writeFileSync(real, configWith({ toolsRoots: [tools] }), {
      mode: 0o600,
    });
    fs.symlinkSync(real, configPath);

    unregister();

    expect(fs.lstatSync(configPath).isSymbolicLink()).toBe(true);
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
    expect(readConfig().paths.toolsRoots).toEqual([]);
  });

  it('are only named by findCheckouts', () => {
    fs.writeFileSync(configPath, configWith({ toolsRoots: [tools] }));
    expectUntouched(() => {
      expect(JSON.parse(run('findCheckouts').stdout)).toEqual([tools]);
    });
  });
});

it('names the settings of tools that lead into a checkout, never a value', () => {
  const specs = path.join(tools, 'artifacts', 'deck', 'specs');
  const mine = path.join(dir, 'mine');
  for (const folder of [specs, mine]) fs.mkdirSync(folder, { recursive: true });
  const config = JSON.parse(configWith());
  config.tools = {
    deck: { packDirs: [mine, specs], backupDir: mine, token: FAKE_TOKEN },
    logi: { packDirs: `${mine}; ${specs}`, nested: { dir: tools } },
    other: { dir: path.join('checkout', 'tools'), port: 1, gone: null },
    // `dir` is the home here.
    bridge: { mctlPath: '~/checkout/apps/mctl', dir: '~/mine', home: '~' },
    windows: { mctlPath: onWindows ? '~\\checkout\\tools' : '~/checkout' },
    user: { dir: '~checkout/tools' },
  };
  fs.writeFileSync(configPath, JSON.stringify(config));
  expectUntouched(() => {
    const r = run('findCheckoutSettings');
    expect(JSON.parse(r.stdout)).toEqual([
      'tools.deck.packDirs',
      'tools.logi.packDirs',
      'tools.logi.nested.dir',
      'tools.bridge.mctlPath',
      'tools.windows.mctlPath',
    ]);
  });
});

it('names toolsRoots when a root is in a checkout, but is not its tools', () => {
  const misc = path.join(tools, 'misc');
  fs.mkdirSync(misc);
  const checkout = path.dirname(tools);
  for (const root of [misc, checkout]) {
    fs.writeFileSync(configPath, configWith({ toolsRoots: [root] }));
    expectUntouched(() => {
      expect(unregister()).toEqual([]);
      expect(JSON.parse(run('findCheckoutSettings').stdout)).toEqual([
        'paths.toolsRoots',
      ]);
    });
  }
  // The tools themselves are taken out, so there is nothing to warn about.
  fs.writeFileSync(configPath, configWith({ toolsRoots: [tools, dir] }));
  expect(JSON.parse(run('findCheckoutSettings').stdout)).toEqual([]);
});

describe('the file is not written when', () => {
  it.each<[string, () => unknown]>([
    ['there are no paths', () => undefined],
    ['paths is null', () => null],
    ['there are no toolsRoots', () => ({})],
    ['toolsRoots is null', () => ({ toolsRoots: null })],
    ['the list is empty', () => ({ toolsRoots: [] })],
    [
      'an entry is another repo',
      () => ({ toolsRoots: [repo('other', 'other')] }),
    ],
    [
      'an entry only has the name',
      () => ({ toolsRoots: [repo('fake', 'm-control', 'web')] }),
    ],
    [
      'an entry is another folder of a checkout',
      () => ({ toolsRoots: [path.join(dir, 'checkout', 'apps')] }),
    ],
    // It means another folder wherever mctl is started.
    [
      'an entry is relative',
      () => ({ toolsRoots: [path.join('checkout', 'tools')] }),
    ],
  ])('%s', (_what, paths) => {
    fs.writeFileSync(configPath, configWith(paths()));
    expectUntouched(() => expect(unregister()).toEqual([]));
  });

  it('it was run before', () => {
    fs.writeFileSync(configPath, configWith({ toolsRoots: [tools] }));
    unregister();
    expectUntouched(() => expect(unregister()).toEqual([]));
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
      const r = run('unregisterCheckouts');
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
      const r = run('unregisterCheckouts');
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(configPath);
      expect(r.stderr).toContain('UTF-8');
    });
  });

  it('is reported when it does not exist', () => {
    const r = run('unregisterCheckouts');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(configPath);
    expect(fs.existsSync(configPath)).toBe(false);
  });
});
