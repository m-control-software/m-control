import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ToolRun,
  expectProtocol,
  readManifest,
  runTool as runToolProcess,
} from '@m-control/test-support';
import {
  Sandbox,
  TOOL_DIR,
  createSandbox,
  removeSandbox,
  runTool,
  streamDeckRunning,
  windowsOnly,
  writeAppsPack,
} from './check-mode-sandbox';

/**
 * Guards the check-mode safety valve.
 *
 * The flag arrives as ToolInput (mctl's parseArgs discards anything starting
 * with '--'), and its value is a STRING, so "false" must not be read as truthy.
 * If either of those regresses, `mctl run stream-deck check=true` silently
 * performs a real install over the user's live profile - which is why this is
 * a test rather than a note in the README.
 *
 * More of check mode is in the files next to this one: check-mode-*.int.test.ts.
 */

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
  let sandbox: Sandbox;
  let profilesRoot: string;
  let packDir: string;
  let stateDir: string;
  let launchersDir: string;
  let config: Record<string, string>;

  beforeEach(() => {
    sandbox = createSandbox();
    ({ profilesRoot, packDir, stateDir, launchersDir, config } = sandbox);
  });

  afterEach(() => removeSandbox(sandbox));

  it('changes neither the profiles nor the launchers', () => {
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

  it('treats check=false as a real run, not as truthy', () => {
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

  it('rejects an uninterpretable flag value instead of guessing', () => {
    const { events, status } = runTool(config, { check: 'banana' });

    expect(status).toBe(1);
    const err = events.find((e) => e.type === 'error');
    expect(err).toBeDefined();
    expect(String(err!.payload.message)).toContain('banana');
  }, 60_000);

  it('emits only NDJSON ToolEvent lines on stdout', () => {
    const run = runTool(config, { check: 'true' });
    // Strict parse plus event order, attribution and exit-code agreement.
    expectProtocol(run, 'stream-deck');
  }, 60_000);

  /**
   * The real `snip` app of the shared pack, on a machine whose Snipping Tool is
   * a stub. The tool runs through a wrapper that defines Get-AppxPackage,
   * because PowerShell always prefers a function to the cmdlet.
   */
  describe('the Snipping Tool key', () => {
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
});
