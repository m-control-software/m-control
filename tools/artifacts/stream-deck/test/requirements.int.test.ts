import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runtimeAvailable } from '@m-control/test-support';

/**
 * Guards the check of what the specs need: plugins and commands.
 *
 * A plugin that is not installed leaves a dead key, and nothing else says so.
 * The functions only read a folder and PATH, so all of this runs on any machine
 * with PowerShell. That the whole tool reports it is in
 * check-mode-plugins.int.test.ts.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const POWERSHELL = process.platform === 'win32' ? 'powershell' : 'pwsh';

const q = (s: string) => s.replace(/'/g, "''");

interface Missing {
  uuid: string;
  name: string | null;
  packs: string[];
  keys: string[];
}

interface Report {
  missingPlugins: Missing[] | null;
  missingBin: string[];
  warnings: string[];
}

type Json = Record<string, unknown>;

describe.skipIf(!runtimeAvailable(TOOL_DIR))('stream-deck requirements', () => {
  let root: string;
  let profilesRoot: string;
  let plugins: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-requires-'));
    profilesRoot = path.join(root, 'ProfilesV3');
    plugins = path.join(root, 'Plugins');
    fs.mkdirSync(profilesRoot);
    fs.mkdirSync(plugins);
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const install = (folder: string) => fs.mkdirSync(path.join(plugins, folder));

  const template = (uuid: string | null, name?: string): Json => ({
    uuid: `${uuid ?? 'com.example.unknown'}.press`,
    ...(uuid === null ? {} : { manifest: { UUID: uuid, Name: name } }),
  });

  const key = (plugin: string): Json => ({
    action: { type: 'plugin', plugin },
  });

  /** Merges the specs the way main.ps1 does, then checks what they need. */
  function check(specs: Json[], profiles = profilesRoot, setup = ''): Report {
    const files = specs.map((spec, i) => {
      const file = path.join(root, `${i}.deck.json`);
      fs.writeFileSync(file, JSON.stringify({ specVersion: 1, ...spec }));
      return `'${q(file)}'`;
    });
    const script = `
      Set-StrictMode -Version Latest
      $ErrorActionPreference = 'Stop'
      foreach ($f in @('Spec.ps1','AppResolver.ps1','Requirements.ps1')) {
        . (Join-Path '${q(TOOL_DIR)}' (Join-Path 'lib' $f))
      }
      ${setup}
      $loaded = @(@(${files.join(',')}) | ForEach-Object { Import-DeckSpec -Path $_ })
      $model = Merge-DeckSpec -Loaded $loaded -ProfileNameOverride 'Test'
      $r = Resolve-DeckRequirements -Model $model -ProfilesRoot '${q(profiles)}'
      [ordered]@{
        missingPlugins = $r.MissingPlugins
        missingBin = $r.MissingBin
        warnings = $r.Warnings
      } | ConvertTo-Json -Depth 6 -Compress
    `;
    const r = spawnSync(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
    );
    if (r.status !== 0) {
      throw new Error(`${POWERSHELL} failed: ${r.stderr || r.stdout}`);
    }
    return JSON.parse(r.stdout) as Report;
  }

  const base = (extra: Json = {}): Json => ({
    pack: 'base',
    profile: 'P',
    pages: { home: { keys: {} } },
    ...extra,
  });

  it('reports one missing plugin from requires, by pack', () => {
    const r = check([base({ requires: { plugins: ['com.example.one'] } })]);

    expect(r.missingPlugins).toEqual([
      { uuid: 'com.example.one', name: null, packs: ['base'], keys: [] },
    ]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('com.example.one');
    expect(r.warnings[0]).toContain("'base'");
  }, 60_000);

  it('reports two missing plugins, and none that is installed', () => {
    install('com.example.here.sdPlugin');
    const r = check([
      base({
        requires: {
          plugins: ['com.example.one', 'com.example.here', 'com.example.two'],
        },
      }),
    ]);

    expect(r.missingPlugins!.map((p) => p.uuid)).toEqual([
      'com.example.one',
      'com.example.two',
    ]);
    expect(r.warnings).toHaveLength(2);
  }, 60_000);

  it('is silent when everything is there, in any upper and lower case', () => {
    install('com.Example.One.sdPlugin');
    const r = check([base({ requires: { plugins: ['com.example.one'] } })]);

    expect(r).toEqual({ missingPlugins: [], missingBin: [], warnings: [] });
  }, 60_000);

  it('does not take a similar folder or a file for the plugin', () => {
    install('com.example.one.sdPlugin.old');
    install('com.example.one');
    fs.writeFileSync(path.join(plugins, 'com.example.two.sdPlugin'), '');
    const r = check([
      base({ requires: { plugins: ['com.example.one', 'com.example.two'] } }),
    ]);

    expect(r.missingPlugins).toHaveLength(2);
  }, 60_000);

  it('finds the plugin of a key whose pack forgot requires', () => {
    const r = check([
      base({
        plugins: { mute: template('com.example.mute', 'Muter') },
        pages: { home: { keys: { '2,0': key('mute') } } },
      }),
    ]);

    expect(r.missingPlugins).toEqual([
      {
        uuid: 'com.example.mute',
        name: 'Muter',
        packs: ['base'],
        keys: ['home [2,0]'],
      },
    ]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('Muter');
    expect(r.warnings[0]).toContain('home [2,0]');
  }, 60_000);

  it('reports a plugin once, with every pack and key that needs it', () => {
    const r = check([
      base({
        requires: { plugins: ['com.example.mute'] },
        plugins: {
          mute: template('com.example.mute', 'Muter'),
          camera: template('COM.example.MUTE', 'Muter'),
        },
        pages: { home: { keys: { '0,0': key('mute'), '1,0': key('camera') } } },
      }),
      {
        pack: 'extra',
        requires: { plugins: ['com.example.mute'] },
        pages: { home: { extends: true, keys: { '2,0': key('mute') } } },
      },
    ]);

    expect(r.missingPlugins).toEqual([
      {
        uuid: 'com.example.mute',
        name: 'Muter',
        packs: ['base', 'extra'],
        keys: ['home [0,0]', 'home [1,0]', 'home [2,0]'],
      },
    ]);
    expect(r.warnings).toHaveLength(1);
  }, 60_000);

  it('ignores a template that no key uses, also on a page that is dropped', () => {
    const r = check([
      base({
        plugins: { mute: template('com.example.mute', 'Muter') },
        pages: {
          home: { keys: {} },
          orphan: {
            folder: { parent: 'not-installed', slot: '0,0' },
            keys: { '0,0': key('mute') },
          },
        },
      }),
    ]);

    expect(r.missingPlugins).toEqual([]);
    expect(r.warnings).toEqual([]);
  }, 60_000);

  it("does not look for the app's own actions in the Plugins folder", () => {
    const r = check([
      base({
        requires: { plugins: ['com.elgato.streamdeck.system.text'] },
        plugins: {
          text: template('com.elgato.streamdeck.system.text', 'Text'),
          open: { uuid: 'com.elgato.streamdeck.system.open' },
        },
        pages: { home: { keys: { '0,0': key('text'), '1,0': key('open') } } },
      }),
    ]);

    expect(r.missingPlugins).toEqual([]);
    expect(r.warnings).toEqual([]);
  }, 60_000);

  it('says so when a template does not name its plugin', () => {
    const r = check([
      base({
        plugins: { odd: template(null) },
        pages: { home: { keys: { '0,0': key('odd') } } },
      }),
    ]);

    expect(r.missingPlugins).toEqual([]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('plugins.odd.manifest.UUID');
    expect(r.warnings[0]).toContain('home [0,0]');
  }, 60_000);

  it('says once that nothing could be checked without a Plugins folder', () => {
    fs.rmdirSync(plugins);
    const spec = base({
      requires: { plugins: ['com.example.one', 'com.example.two'] },
    });
    const r = check([spec]);

    expect(r.missingPlugins).toBeNull();
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('could not be checked');
    expect(r.warnings[0]).toContain(plugins);

    // Nothing to check, nothing to say.
    expect(check([base()])).toEqual({
      missingPlugins: [],
      missingBin: [],
      warnings: [],
    });
  }, 60_000);

  it('gives the reason when the Plugins folder cannot be read', () => {
    install('com.example.one.sdPlugin');
    const r = check(
      [base({ requires: { plugins: ['com.example.one'] } })],
      profilesRoot,
      `function Get-ChildItem { throw 'Access is denied.' }`
    );

    expect(r.missingPlugins).toBeNull();
    expect(r.warnings).toEqual([expect.stringContaining('Access is denied.')]);
  }, 60_000);

  it('finds the folder when profilesRoot ends in a separator', () => {
    install('com.example.one.sdPlugin');
    const r = check(
      [base({ requires: { plugins: ['com.example.one'] } })],
      profilesRoot + path.sep
    );

    expect(r.warnings).toEqual([]);
  }, 60_000);

  it('reports a command of requires.bin that is not in PATH, by pack', () => {
    const missing = 'mctl-test-no-such-command';
    const r = check([
      // The interpreter that runs this is in PATH on every system.
      base({ requires: { bin: [POWERSHELL, missing] } }),
      { pack: 'extra', requires: { bin: [missing] } },
    ]);

    expect(r.missingBin).toEqual([missing]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain(missing);
    expect(r.warnings[0]).toContain("'base', 'extra'");
    expect(r.warnings[0]).toContain('PATH');
  }, 60_000);

  // winget is an execution alias: a reparse point that cannot be opened like a
  // file. It is in PATH like any other command.
  it.skipIf(process.platform !== 'win32')(
    'finds a command that is an execution alias',
    () => {
      const aliases = path.join(
        process.env.LOCALAPPDATA ?? '',
        'Microsoft',
        'WindowsApps'
      );
      const inPath = (process.env.PATH ?? '')
        .split(path.delimiter)
        .some((dir) => path.resolve(dir) === path.resolve(aliases));
      const names = fs.existsSync(aliases) ? fs.readdirSync(aliases) : [];
      if (!inPath || !names.includes('winget.exe')) {
        console.warn('No winget alias in PATH; execution alias not checked.');
        return;
      }
      const r = check([base({ requires: { bin: ['winget'] } })]);
      expect(r.missingBin).toEqual([]);
    },
    60_000
  );
});
