import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runtimeAvailable } from '@m-control/test-support';

/**
 * Guards app resolution, and in particular Store apps.
 *
 * C:\Program Files\WindowsApps denies directory enumeration to a process that
 * is not elevated, which is how mctl normally runs, so a glob candidate under
 * it does not match even though Test-Path on the full path of the same file
 * returns true. The Snipping Tool silently fell back to the %LOCALAPPDATA%
 * shim and lost is_bundle/bundle_id, which is what the Stream Deck app needs to
 * launch a packaged app. These tests pin the behaviour that replaced the glob.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const windowsOnly = process.platform === 'win32' ? describe : describe.skip;
const POWERSHELL = process.platform === 'win32' ? 'powershell' : 'pwsh';

const q = (s: string) => s.replace(/'/g, "''");

/** Dot-sources the tool's libraries and evaluates a snippet under 5.1 rules. */
function ps(snippet: string): string {
  const script = `
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'
    foreach ($f in @('Spec.ps1','Actions.ps1','AppResolver.ps1')) {
      . (Join-Path '${q(TOOL_DIR)}' (Join-Path 'lib' $f))
    }
    ${snippet}
  `;
  const r = spawnSync(
    POWERSHELL,
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
  );
  if (r.status !== 0) {
    throw new Error(`${POWERSHELL} failed: ${r.stderr || r.stdout}`);
  }
  return r.stdout.trim();
}

windowsOnly('stream-deck app resolution', () => {
  it('returns a path and no bundle id for an ordinary app', () => {
    const out = ps(`
      $d = @{ candidates = @('%SYSTEMROOT%\\System32\\notepad.exe') }
      $hit = Resolve-DeckApp -Definition $d
      "$($hit.Path)|$($null -eq $hit.BundleId)"
    `);
    const [resolved, noBundle] = out.split('|');
    expect(resolved.toLowerCase()).toContain('notepad.exe');
    expect(noBundle).toBe('True');
  }, 60_000);

  it('can glob WindowsApps only when elevated', () => {
    // The premise of the appx branch. If this ever starts matching without
    // elevation, the extra machinery can go away - so assert the constraint
    // rather than assume it. Hosted CI runners are elevated.
    const [elevated, matches] = ps(`
      $me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
      $elevated = $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
      $hits = @(Resolve-Path 'C:\\Program Files\\WindowsApps\\Microsoft.*\\*.exe' -ErrorAction SilentlyContinue)
      "$elevated|$($hits.Count -gt 0)"
    `).split('|');
    expect(matches).toBe(elevated);
  }, 60_000);

  it('resolves a Store app through its package family and reports its AUMID', () => {
    const out = ps(`
      $d = @{ appx = @{
        package = 'Microsoft.ScreenSketch'
        exe     = 'SnippingTool\\SnippingTool.exe'
        aumid   = 'Microsoft.ScreenSketch_8wekyb3d8bbwe!App'
      } }
      $hit = Resolve-DeckApp -Definition $d
      if ($null -eq $hit) { 'NOTINSTALLED' } else { "$($hit.Path)|$($hit.BundleId)" }
    `);
    if (out === 'NOTINSTALLED') {
      // Snipping Tool is removable. Say so: this pass proves nothing.
      console.warn('Snipping Tool is not installed; Store app not checked.');
      return;
    }

    const [resolved, bundleId] = out.split('|');
    expect(resolved).toMatch(/WindowsApps/i);
    expect(resolved.toLowerCase().endsWith('snippingtool.exe')).toBe(true);
    expect(bundleId).toBe('Microsoft.ScreenSketch_8wekyb3d8bbwe!App');
  }, 60_000);

  it('falls back to candidates when the package is not installed', () => {
    const out = ps(`
      $d = @{
        appx       = @{ package = 'No.Such.Package.Exists'; exe = 'x.exe'; aumid = 'a!b' }
        candidates = @('%SYSTEMROOT%\\System32\\notepad.exe')
      }
      $hit = Resolve-DeckApp -Definition $d
      "$($hit.Path)|$($null -eq $hit.BundleId)"
    `);
    const [resolved, noBundle] = out.split('|');
    expect(resolved.toLowerCase()).toContain('notepad.exe');
    expect(noBundle).toBe('True');
  }, 60_000);

  it('reports an app as missing rather than guessing', () => {
    const out = ps(`
      $d = @{ candidates = @('C:\\nope\\does-not-exist.exe') }
      $null -eq (Resolve-DeckApp -Definition $d)
    `);
    expect(out).toBe('True');
  }, 60_000);
});

/**
 * Store apps that name an execution alias.
 *
 * The package folder carries the version, so a key that stores it breaks after
 * every Store update; the alias path never changes. Get-AppxPackage is stubbed
 * and the files are temporary, so every branch runs on any machine with
 * PowerShell. What this cannot show is that the Stream Deck app launches an
 * alias: only a real device can.
 */
describe.skipIf(!runtimeAvailable(TOOL_DIR))(
  'stream-deck execution aliases',
  () => {
    const AUMID = 'Microsoft.ScreenSketch_8wekyb3d8bbwe!App';
    const VERSION = /\d+\.\d+/;

    let root: string;
    let aliasDir: string;

    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-alias-'));
      aliasDir = path.join(root, 'Local', 'Microsoft', 'WindowsApps');
      fs.mkdirSync(aliasDir, { recursive: true });
    });

    afterEach(() => {
      fs.rmSync(root, { recursive: true, force: true });
    });

    /** An alias is a zero-byte file as far as an existence check can tell. */
    function writeAlias(name = 'SnippingTool.exe'): string {
      const file = path.join(aliasDir, name);
      fs.writeFileSync(file, '');
      return file;
    }

    /** Creates the package folder of one version; returns the exe in it. */
    function writePackage(version: string): string {
      const exe = path.join(
        root,
        `Microsoft.ScreenSketch_${version}_x64__8wekyb3d8bbwe`,
        'SnippingTool',
        'SnippingTool.exe'
      );
      fs.mkdirSync(path.dirname(exe), { recursive: true });
      fs.writeFileSync(exe, 'x');
      return exe;
    }

    /** Like ps(), with this test's alias folder and installed package. */
    function psWith(version: string | null, snippet: string): string {
      const stub =
        version === null
          ? ''
          : `[pscustomobject]@{
               Version         = [version]'${version}'
               InstallLocation = '${q(path.dirname(path.dirname(writePackage(version))))}'
             }`;
      return ps(`
        $env:LOCALAPPDATA = '${q(path.join(root, 'Local'))}'
        function Get-AppxPackage { [CmdletBinding()] param([string]$Name) ${stub} }
        ${snippet}
      `);
    }

    /** The `snip` app exactly as the shared pack declares it. */
    const SNIP = `
      $shared = (Import-DeckSpec -Path '${q(path.join(TOOL_DIR, 'specs', 'shared.deck.json'))}').Spec
      $apps = Resolve-DeckApps -Model @{ Apps = @{ snip = @{ Def = $shared.apps.snip } } }
    `;

    interface Snip {
      settings: Record<string, unknown>;
      warnings: string[];
    }

    /** Generates the shared pack's Snipping Tool key. */
    function snipKey(version: string | null): Snip {
      return JSON.parse(
        psWith(
          version,
          `${SNIP}
          $action = New-DeckAction -ActionId 'id' \`
            -Action ([pscustomobject]@{ type = 'app'; app = 'snip'; title = 'Screenshot' }) \`
            -Context @{ ResolvedApps = $apps.Resolved; AppBundleIds = $apps.BundleIds }
          @{ settings = $action.Settings; warnings = @($apps.Warnings) } | ConvertTo-Json -Depth 5 -Compress`
        )
      ) as Snip;
    }

    it('chooses between the alias and the versioned path', () => {
      const alias = writeAlias();
      const exe = writePackage('11.2607.23.0');
      const none = path.join(root, 'none.exe');
      const select = (pkg: string, aliasPath?: string) =>
        `Select-DeckAppxPath -PackagePath '${q(pkg)}'` +
        (aliasPath === undefined ? '' : ` -AliasPath '${q(aliasPath)}'`);

      const out = ps(
        [
          select(exe, alias),
          // The exe may move inside its package; the alias still launches it.
          select(none, alias),
          select(exe, none),
          select(exe),
          select(none, none),
          select(none),
          // A folder is not an alias.
          select(exe, aliasDir),
        ]
          .map(
            (call) =>
              `$r = ${call}; if ($null -eq $r) { 'null' } else { "$($r.Path)|$($r.AliasMissing)" }`
          )
          .join('\n')
      ).split(/\r?\n/);

      expect(out).toEqual([
        `${alias}|False`,
        `${alias}|False`,
        `${exe}|True`,
        `${exe}|False`,
        'null',
        'null',
        `${exe}|True`,
      ]);
    }, 60_000);

    it('puts the alias in every path of the key and keeps the bundle id', () => {
      const alias = writeAlias();
      const { settings, warnings } = snipKey('11.2607.23.0');

      expect(settings).toMatchObject({
        is_bundle: true,
        bundle_id: AUMID,
        bundle_path: alias,
        exec: alias,
        source: alias,
      });
      // The temp folder is ours, so look only below it.
      for (const value of Object.values(settings)) {
        expect(String(value).replace(root, '')).not.toMatch(VERSION);
      }
      expect(warnings).toEqual([]);
    }, 60_000);

    it('generates the same key before and after a Store update', () => {
      writeAlias();
      const before = snipKey('11.2607.23.0');
      fs.rmSync(
        path.join(
          root,
          'Microsoft.ScreenSketch_11.2607.23.0_x64__8wekyb3d8bbwe'
        ),
        { recursive: true }
      );
      expect(snipKey('11.2611.4.0')).toEqual(before);
    }, 60_000);

    it('keeps the versioned path and warns when the alias is switched off', () => {
      const { settings, warnings } = snipKey('11.2607.23.0');
      const exe = writePackage('11.2607.23.0');

      expect(settings).toMatchObject({
        is_bundle: true,
        bundle_id: AUMID,
        bundle_path: exe,
        exec: exe,
        source: exe,
      });
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain("'snip'");
      expect(warnings[0]).toContain('SnippingTool.exe');
      expect(warnings[0]).toMatch(/Store update/);
    }, 60_000);

    it('falls back to the candidates, without a bundle id, when the package is missing', () => {
      const alias = writeAlias();
      const out = psWith(
        null,
        `
        $d = @{
          appx = @{ package = 'P'; exe = 'x.exe'; aumid = 'a!b'; alias = 'SnippingTool.exe' }
          candidates = @('${q(alias)}')
        }
        $apps = Resolve-DeckApps -Model @{ Apps = @{ snip = @{ Def = $d } } }
        "$($apps.Resolved['snip'])|$($apps.BundleIds.Count)|$(@($apps.Warnings).Count)"
      `
      );
      expect(out).toBe(`${alias}|0|0`);
    }, 60_000);

    it('changes nothing for a spec without an alias', () => {
      writeAlias();
      const exe = writePackage('11.2607.23.0');
      const out = psWith(
        '11.2607.23.0',
        `
        $d = @{ appx = @{ package = 'P'; exe = 'SnippingTool\\SnippingTool.exe'; aumid = 'a!b' } }
        $apps = Resolve-DeckApps -Model @{ Apps = @{ snip = @{ Def = $d } } }
        "$($apps.Resolved['snip'])|$($apps.BundleIds['snip'])|$(@($apps.Warnings).Count)"
      `
      );
      expect(out).toBe(`${exe}|a!b|0`);
    }, 60_000);

    it.each(['..\\evil.exe', 'sub/evil.exe', 'C:evil.exe'])(
      'rejects an alias that is not a bare file name: %s',
      (alias) => {
        expect(() =>
          psWith(
            '11.2607.23.0',
            `Resolve-DeckAppx -Appx @{ package = 'P'; exe = 'x.exe'; aumid = 'a!b'; alias = '${alias}' }`
          )
        ).toThrow(/file name/);
      },
      60_000
    );
  }
);

/**
 * A failed package lookup costs the key its bundle id, which it needs to launch
 * a Store app, so the user has to hear about it. A package that is simply not
 * installed is normal and stays silent.
 */
describe.skipIf(!runtimeAvailable(TOOL_DIR))(
  'stream-deck package lookup',
  () => {
    let candidate: string;

    beforeEach(() => {
      candidate = path.join(
        fs.mkdtempSync(path.join(os.tmpdir(), 'sd-lookup-')),
        'app.exe'
      );
      fs.writeFileSync(candidate, '');
    });

    afterEach(() => {
      fs.rmSync(path.dirname(candidate), { recursive: true, force: true });
    });

    interface Apps {
      resolved: Record<string, string>;
      bundleIds: Record<string, string>;
      missing: string[];
      warnings: string[];
    }

    /** Resolves two Store apps and an ordinary one after `setup` has run. */
    function resolveApps(setup: string): Apps {
      const store = (name: string, candidates: string) =>
        `@{ Def = @{ appx = @{ package = '${name}'; exe = 'x.exe'; aumid = 'a!b' }; candidates = @(${candidates}) } }`;
      return JSON.parse(
        ps(`
          # Loaded up front, because a test may switch module loading off.
          Import-Module Microsoft.PowerShell.Management, Microsoft.PowerShell.Utility
          ${setup}
          $apps = Resolve-DeckApps -Model @{ Apps = [ordered]@{
            first  = ${store('P.First', `'${q(candidate)}'`)}
            plain  = @{ Def = @{ candidates = @('${q(candidate)}') } }
            second = ${store('P.Second', '')}
          } }
          @{
            resolved = $apps.Resolved; bundleIds = $apps.BundleIds
            missing = @($apps.Missing); warnings = @($apps.Warnings)
          } | ConvertTo-Json -Depth 5 -Compress
        `)
      ) as Apps;
    }

    const stub = (body: string) =>
      `function Get-AppxPackage { [CmdletBinding()] param([string]$Name) ${body} }`;

    it('warns with the app and the reason, and still tries the candidates', () => {
      const apps = resolveApps(
        stub(
          `if ($Name -eq 'P.First') { Write-Error 'The deployment service is off.' }`
        )
      );

      expect(apps.warnings).toHaveLength(1);
      expect(apps.warnings[0]).toContain("'first'");
      expect(apps.warnings[0]).toContain('The deployment service is off.');
      expect(apps.warnings[0]).not.toMatch(/'plain'|'second'/);
      expect(apps.resolved).toEqual({ first: candidate, plain: candidate });
      expect(apps.bundleIds).toEqual({});
    }, 60_000);

    it('gives one warning for the run when PowerShell has no Get-AppxPackage', () => {
      const apps = resolveApps(`$PSModuleAutoLoadingPreference = 'None'`);

      expect(apps.warnings).toHaveLength(1);
      expect(apps.warnings[0]).toMatch(/'first', 'second'.*Get-AppxPackage/);
      expect(apps.warnings[0]).not.toContain("'plain'");
      // A warning only: what can be resolved without the cmdlet still is.
      expect(apps.resolved).toEqual({ first: candidate, plain: candidate });
      expect(apps.missing).toEqual(['second']);
    }, 60_000);

    it('says nothing about a package that is not installed', () => {
      const apps = resolveApps(stub(''));

      expect(apps.warnings).toEqual([]);
      expect(apps.missing).toEqual(['second']);
    }, 60_000);
  }
);

windowsOnly('a real execution alias', () => {
  // App Installer ships winget.exe with an alias, also on Windows Server 2025,
  // which is what the hosted runner is. A real alias is a reparse point that
  // cannot be opened like a file, and temp files cannot stand in for that.
  it('is found for an installed Store package', () => {
    const out = ps(`
      $alias = Join-Path $env:LOCALAPPDATA 'Microsoft\\WindowsApps\\winget.exe'
      $package = @(Get-AppxPackage -Name 'Microsoft.DesktopAppInstaller')
      if ($package.Count -eq 0 -or -not [System.IO.File]::Exists($alias)) { 'NOTINSTALLED'; return }
      $isLink = [bool]([System.IO.File]::GetAttributes($alias) -band [System.IO.FileAttributes]::ReparsePoint)
      $d = @{ appx = @{
        package = 'Microsoft.DesktopAppInstaller'; exe = 'winget.exe'
        aumid = 'test!App'; alias = 'winget.exe'
      } }
      $hit = Resolve-DeckApp -Definition $d
      "$isLink|$($hit.Path -eq $alias)|$($hit.BundleId)"
    `);
    if (out === 'NOTINSTALLED') {
      console.warn('No winget alias here; real alias not checked.');
      return;
    }
    expect(out).toBe('True|True|test!App');
  }, 60_000);
});
