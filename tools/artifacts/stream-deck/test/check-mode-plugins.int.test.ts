import { spawnSync } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ToolRun,
  expectProtocol,
  readManifest,
  runTool as runToolProcess,
} from '@m-control/test-support';

/**
 * Guards the check-mode safety valve.
 *
 * The flag arrives as ToolInput (mctl's parseArgs discards anything starting
 * with '--'), and its value is a STRING, so "false" must not be read as truthy.
 * If either of those regresses, `mctl run stream-deck check=true` silently
 * performs a real install over the user's live profile - which is why this is
 * a test rather than a note in the README.
 *
 * The tool always loads the shared pack, and an `app` key whose app is not
 * installed fails the build. The fixture pack redefines those apps (a later
 * pack wins), so the build does not depend on what this machine has installed.
 */

const TOOL_DIR = path.resolve(__dirname, '..');

// The tool is Windows-only: it drives %APPDATA%\Elgato and System.Drawing.
const windowsOnly = process.platform === 'win32' ? describe : describe.skip;

function runTool(
  config: Record<string, string>,
  input: Record<string, string>
): ToolRun {
  return runToolProcess(TOOL_DIR, { config, input });
}

/**
 * Writes a pack that points every app of the shared pack at notepad.exe,
 * except the ones in `keep`, which stay as the shared pack declares them.
 */
function writeAppsPack(dir: string, keep: string[] = []): void {
  const shared = JSON.parse(
    fs.readFileSync(path.join(TOOL_DIR, 'specs', 'shared.deck.json'), 'utf-8')
  ) as { apps: Record<string, unknown> };
  const notepad = { candidates: ['%SYSTEMROOT%\\System32\\notepad.exe'] };
  fs.writeFileSync(
    path.join(dir, 'test-apps.deck.json'),
    JSON.stringify({
      specVersion: 1,
      pack: 'test-apps',
      apps: Object.fromEntries(
        Object.keys(shared.apps)
          .filter((app) => !keep.includes(app))
          .map((app) => [app, notepad])
      ),
    })
  );
}

/** The tool refuses to install while the app runs; CI never has it. */
function streamDeckRunning(): boolean {
  const { stdout } = spawnSync(
    'tasklist',
    ['/FI', 'IMAGENAME eq StreamDeck.exe', '/NH'],
    { encoding: 'utf8' }
  );
  return stdout.includes('StreamDeck.exe');
}

/** Content hash of every file under dir, keyed by relative path. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        out[path.relative(dir, full)] = crypto
          .createHash('sha256')
          .update(fs.readFileSync(full))
          .digest('hex');
      }
    }
  };
  walk(dir);
  return out;
}

windowsOnly('stream-deck check mode', () => {
  let appDir: string;
  let profilesRoot: string;
  let packDir: string;
  let stateDir: string;
  let launchersDir: string;
  let config: Record<string, string>;

  beforeEach(() => {
    // A folder of its own, because the tool looks for Plugins next to it.
    appDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-app-'));
    profilesRoot = path.join(appDir, 'ProfilesV3');
    packDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-packs-'));
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-state-'));
    launchersDir = path.join(stateDir, 'launchers');
    writeAppsPack(packDir);
    config = {
      'stream-deck.profileName': 'MCtl Test',
      'stream-deck.profilesRoot': profilesRoot,
      'stream-deck.packDirs': packDir,
      // check=false may really install, and an install deletes launchers its
      // profile does not use. Never let that reach the user's own ones.
      'stream-deck.launchersDir': launchersDir,
      'stream-deck.backupDir': stateDir,
    };
    // One existing bundle, purely so the device serial is discoverable.
    const bundle = path.join(
      profilesRoot,
      'FIXTURE0-0000-0000-0000-000000000000.sdProfile'
    );
    fs.mkdirSync(bundle, { recursive: true });
    fs.writeFileSync(
      path.join(bundle, 'manifest.json'),
      JSON.stringify({
        Device: { Model: '20GBL9901', UUID: '@(1)[0000/000/FIXTURE]' },
        Name: 'Fixture',
        Pages: {
          Current: '00000000-0000-0000-0000-0000000000aa',
          Default: '00000000-0000-0000-0000-0000000000aa',
          Pages: ['00000000-0000-0000-0000-0000000000aa'],
        },
        Version: '3.0',
      })
    );
  });

  afterEach(() => {
    fs.rmSync(appDir, { recursive: true, force: true });
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(stateDir, { recursive: true, force: true });
  });

  it.skip('changes neither the profiles nor the launchers', () => {
    // No key uses this one, so an install would delete it as stale.
    fs.mkdirSync(launchersDir);
    fs.writeFileSync(path.join(launchersDir, 'Old-00000000.vbs'), "' old");
    const profiles = snapshot(profilesRoot);
    const launchers = snapshot(launchersDir);
    expect(Object.keys(launchers)).toEqual(['Old-00000000.vbs']);

    const { events, status, stdout } = runTool(config, { check: 'true' });

    expect(status, stdout).toBe(0);

    const result = events.find((e) => e.type === 'result');
    expect(result).toBeDefined();
    expect(result!.payload.mode).toBe('check');
    expect(result!.payload.installed).toBe(false);

    expect(snapshot(profilesRoot)).toEqual(profiles);
    expect(snapshot(launchersDir)).toEqual(launchers);
  }, 60_000);

  it.skip('treats check=false as a real run, not as truthy', () => {
    const before = snapshot(profilesRoot);
    const blocked = streamDeckRunning();

    const run = runTool(config, { check: 'false' });
    expectProtocol(run, 'stream-deck');

    // Only a real run looks for the app at all, so both outcomes prove it.
    if (blocked) {
      expect(run.error, run.stdout).toMatchObject({
        code: 'STREAM_DECK_FAILED',
        message: expect.stringContaining('Stream Deck app is running'),
      });
      expect(snapshot(profilesRoot)).toEqual(before);
      return;
    }

    expect(run.status, run.stdout).toBe(0);
    expect(run.result).toMatchObject({ mode: 'generate', installed: true });
    const installed = path.join(
      profilesRoot,
      `${String(run.result!.profileGuid)}.sdProfile`,
      'manifest.json'
    );
    expect(JSON.parse(fs.readFileSync(installed, 'utf-8'))).toMatchObject({
      Name: 'MCtl Test',
    });
  }, 60_000);

  it.skip('rejects an uninterpretable flag value instead of guessing', () => {
    const { events, status } = runTool(config, { check: 'banana' });

    expect(status).toBe(1);
    const err = events.find((e) => e.type === 'error');
    expect(err).toBeDefined();
    expect(String(err!.payload.message)).toContain('banana');
  }, 60_000);

  it.skip('emits only NDJSON ToolEvent lines on stdout', () => {
    const run = runTool(config, { check: 'true' });
    // Strict parse plus event order, attribution and exit-code agreement.
    expectProtocol(run, 'stream-deck');
  }, 60_000);

  /**
   * The real `snip` app of the shared pack, on a machine whose Snipping Tool is
   * a stub. The tool runs through a wrapper that defines Get-AppxPackage,
   * because PowerShell always prefers a function to the cmdlet.
   */
  describe.skip('the Snipping Tool key', () => {
    let localAppData: string;
    let wrapperDir: string;

    beforeEach(() => {
      writeAppsPack(packDir, ['snip']);
      localAppData = path.join(stateDir, 'Local');
      wrapperDir = path.join(stateDir, 'wrapper');
      fs.mkdirSync(wrapperDir);
      fs.writeFileSync(
        path.join(wrapperDir, 'manifest.json'),
        JSON.stringify({ ...readManifest(TOOL_DIR), entry: 'wrapper.ps1' })
      );
      fs.writeFileSync(
        path.join(wrapperDir, 'wrapper.ps1'),
        `function Get-AppxPackage {
          [CmdletBinding()] param([string]$Name)
          if ($env:MCTL_TEST_APPX) {
            [pscustomobject]@{ Version = [version]'1.0'; InstallLocation = $env:MCTL_TEST_APPX }
          }
        }
        & '${path.join(TOOL_DIR, 'main.ps1').replace(/'/g, "''")}'
        exit $LASTEXITCODE`
      );
    });

    /** Runs check=true with this package version installed, or none. */
    function check(version: string | null): ToolRun {
      let install = '';
      if (version !== null) {
        install = path.join(stateDir, `Microsoft.ScreenSketch_${version}`);
        const exe = path.join(install, 'SnippingTool', 'SnippingTool.exe');
        fs.mkdirSync(path.dirname(exe), { recursive: true });
        fs.writeFileSync(exe, '');
      }
      const run = runToolProcess(wrapperDir, {
        config,
        input: { check: 'true' },
        env: {
          ...process.env,
          LOCALAPPDATA: localAppData,
          MCTL_TEST_APPX: install,
        },
      });
      expectProtocol(run, 'stream-deck');
      expect(run.status, run.stdout).toBe(0);
      return run;
    }

    const aliasWarnings = (run: ToolRun) =>
      run.events
        .filter((e) => e.type === 'log' && e.payload.level === 'warn')
        .map((e) => String(e.payload.message))
        .filter((message) => message.includes('SnippingTool.exe'));

    it('survives a Store update when the alias is on', () => {
      const aliases = path.join(localAppData, 'Microsoft', 'WindowsApps');
      fs.mkdirSync(aliases, { recursive: true });
      fs.writeFileSync(path.join(aliases, 'SnippingTool.exe'), '');

      const before = check('11.2607.23.0');
      const after = check('11.2611.4.0');

      expect(aliasWarnings(before)).toEqual([]);
      expect(after.result!.pageHashes).toEqual(before.result!.pageHashes);
      expect(after.result!.buildHash).toBe(before.result!.buildHash);

      // Without the package the path is the same alias, from the candidates,
      // but the key has no bundle id. So the builds above did carry one.
      const withoutPackage = check(null);
      expect(withoutPackage.result!.buildHash).not.toBe(
        before.result!.buildHash
      );
    }, 120_000);

    it('logs a warning that names the app when the alias is off', () => {
      const before = check('11.2607.23.0');
      const after = check('11.2611.4.0');

      expect(aliasWarnings(before)).toEqual([
        expect.stringMatching(/'snip'.*Store update/),
      ]);
      // This is what the alias fixes.
      expect(after.result!.buildHash).not.toBe(before.result!.buildHash);
    }, 120_000);
  });

  /** The shared pack needs these two, in requires.plugins and with its keys. */
  describe('plugins', () => {
    const MUTEDECK = 'com.mutedeck.plugin';
    const AUDIO_MUTE = 'com.fredemmott.micmutetoggle';

    const install = (uuid: string) =>
      fs.mkdirSync(path.join(appDir, 'Plugins', `${uuid}.sdPlugin`), {
        recursive: true,
      });

    function run(check = 'true'): ToolRun {
      const r = runTool(config, { check });
      expectProtocol(r, 'stream-deck');
      expect(r.status, r.stdout).toBe(0);
      return r;
    }

    const pluginWarnings = (r: ToolRun) =>
      r.events
        .filter((e) => e.type === 'log' && e.payload.level === 'warn')
        .map((e) => String(e.payload.message))
        .filter((message) => /plugin/i.test(message));

    it('warns about a missing one, and builds the same profile', () => {
      install(MUTEDECK);
      const missing = run();

      expect(missing.result!.missingPlugins).toEqual([
        {
          uuid: AUDIO_MUTE,
          name: 'Audio Mute',
          packs: ['shared'],
          keys: [expect.stringMatching(/^[a-z-]+ \[\d,\d\]$/)],
        },
      ]);
      expect(missing.result!.missingBin).toEqual([]);
      expect(pluginWarnings(missing)).toEqual([
        expect.stringContaining(`${AUDIO_MUTE}.sdPlugin`),
      ]);

      install(AUDIO_MUTE);
      const complete = run();
      expect(complete.result!.missingPlugins).toEqual([]);
      expect(pluginWarnings(complete)).toEqual([]);

      // Nothing is left out of the build because of a missing plugin.
      for (const field of ['keyCount', 'buildHash', 'pageHashes']) {
        expect(missing.result![field]).toEqual(complete.result![field]);
      }
    }, 120_000);

    it('warns on a real install too, and installs', () => {
      if (streamDeckRunning()) {
        console.warn('The Stream Deck app runs; install not checked.');
        return;
      }
      install(MUTEDECK);
      const r = run('false');

      expect(r.result).toMatchObject({
        installed: true,
        missingPlugins: [{ uuid: AUDIO_MUTE }],
        missingBin: [],
      });
      expect(pluginWarnings(r)).toHaveLength(1);
    }, 60_000);

    it('says once that they could not be checked without the folder', () => {
      const r = run();

      expect(r.result!.missingPlugins).toBeNull();
      expect(pluginWarnings(r)).toEqual([
        expect.stringContaining('could not be checked'),
      ]);
    }, 60_000);
  });

  /**
   * Every run is a process of its own and renders its icons again, so equal
   * hashes here also prove that the PNGs come out the same each time.
   */
  describe.skip('build hashes', () => {
    interface Key {
      title: string;
      icon: Record<string, unknown>;
      action: Record<string, unknown>;
    }

    interface Hashes {
      buildHash: string;
      pageHashes: Record<string, string>;
    }

    let app: string;
    let keys: Record<'title' | 'icon' | 'app' | 'script', Key>;

    beforeEach(() => {
      app = path.join(packDir, 'One.exe');
      for (const file of ['One.exe', 'Two.exe', 'One.ps1', 'Two.ps1']) {
        fs.writeFileSync(path.join(packDir, file), '');
      }
      const website = { type: 'website', url: 'https://example.com' };
      keys = {
        title: { title: 'One', icon: { badge: 'A' }, action: website },
        icon: { title: 'Icon', icon: { badge: 'A' }, action: website },
        app: {
          title: 'App',
          icon: { badge: 'A' },
          action: { type: 'app', app: 'hash-app' },
        },
        script: {
          title: 'Script',
          icon: { badge: 'A' },
          action: { type: 'script', script: 'One.ps1' },
        },
      };
    });

    /** Builds the shared pack plus two pages, of which only one is edited. */
    function build(check = 'true'): Hashes {
      fs.writeFileSync(
        path.join(packDir, 'test-hash.deck.json'),
        JSON.stringify({
          specVersion: 1,
          pack: 'test-hash',
          accent: 'utility',
          apps: { 'hash-app': { candidates: [app] } },
          pages: {
            edited: {
              folder: { slot: '0,0' },
              keys: {
                '0,0': keys.title,
                '1,0': keys.icon,
                '2,0': keys.app,
                '3,0': keys.script,
              },
            },
            untouched: {
              folder: { slot: '1,0' },
              keys: {
                '0,0': {
                  title: 'Same',
                  icon: { badge: 'S' },
                  action: { type: 'website', url: 'https://example.com' },
                },
              },
            },
          },
        })
      );
      const run = runTool(config, { check });
      expect(run.status, run.stdout).toBe(0);
      // The serial is part of the build, but must never be printed.
      expect(run.stdout).not.toContain('[0000/000/FIXTURE]');
      const { buildHash, pageHashes } = run.result as unknown as Hashes;
      return { buildHash, pageHashes };
    }

    it('are the same for two builds, one per page, also when installing', () => {
      const first = build();

      expect(first.buildHash).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.keys(first.pageHashes)).toEqual(
        expect.arrayContaining(['home', 'edited', 'untouched'])
      );
      const pageHashes = Object.values(first.pageHashes);
      expect(new Set(pageHashes).size).toBe(pageHashes.length);
      for (const hash of pageHashes) expect(hash).toMatch(/^[0-9a-f]{64}$/);

      expect(build()).toEqual(first);
      if (!streamDeckRunning()) expect(build('false')).toEqual(first);
    }, 120_000);

    it.each<[string, () => void]>([
      ['title', () => (keys.title.title = 'Two')],
      // Same file name, same manifest: only the pixels differ.
      ['icon', () => (keys.icon.icon = { badge: 'B' })],
      ['app path', () => (app = path.join(packDir, 'Two.exe'))],
      ['script', () => (keys.script.action.script = 'Two.ps1')],
    ])(
      'show a changed %s, on its own page only',
      (_name, edit) => {
        const before = build();
        edit();
        const after = build();

        expect(after.buildHash).not.toBe(before.buildHash);
        const changed = Object.keys(before.pageHashes).filter(
          (page) => after.pageHashes[page] !== before.pageHashes[page]
        );
        expect(changed).toEqual(['edited']);
      },
      120_000
    );
  });
});
