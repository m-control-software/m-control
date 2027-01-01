import { execFileSync, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * The trials of B-108, as far as a Windows without a Xeneon can run them. The owner pastes their
 * commands, and a typo there would cost a morning. Deleted together with the trials.
 */

const TRIALS = path.resolve(
  __dirname,
  '../openspec/changes/b-108-xeneon-window-and-autostart/trials'
);

/** A stand-in for the DLLs of WebView2, with only what TrialWindow.cs uses. No download in a test. */
const CORE = `
using System; using System.Threading.Tasks;
namespace Microsoft.Web.WebView2.Core {
  public class CoreWebView2NavigationCompletedEventArgs : EventArgs { public bool IsSuccess { get { return true; } } }
  public class CoreWebView2EnvironmentOptions { }
  public class CoreWebView2Environment {
    public static void SetLoaderDllFolderPath(string folder) { }
    public static string GetAvailableBrowserVersionString(string folder) { return "stand-in"; }
    public static Task<CoreWebView2Environment> CreateAsync(string a, string b, CoreWebView2EnvironmentOptions c) {
      return Task.FromResult(new CoreWebView2Environment()); }
  }
  public class CoreWebView2 { public Action<string> Went; public void Navigate(string to) { Went(to); } }
}`;
const WIN_FORMS = `
using System; using System.Drawing; using System.Threading.Tasks; using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
namespace Microsoft.Web.WebView2.WinForms {
  public class WebView2 : Control {
    public Color DefaultBackgroundColor { get; set; }
    public Uri Source { get; set; }
    public CoreWebView2 CoreWebView2 { get; private set; }
    public event EventHandler<CoreWebView2NavigationCompletedEventArgs> NavigationCompleted;
    public Task EnsureCoreWebView2Async(CoreWebView2Environment e) {
      CoreWebView2 = new CoreWebView2();
      CoreWebView2.Went = delegate(string to) { Source = new Uri(to);
        NavigationCompleted(this, new CoreWebView2NavigationCompletedEventArgs()); };
      return Task.FromResult(0);
    }
    public Task<string> ExecuteScriptAsync(string script) { return Task.FromResult("nothing"); }
  }
}`;

describe.skipIf(process.platform !== 'win32')(
  'the trials of B-108 in Windows PowerShell 5.1',
  { timeout: 120_000 },
  () => {
    let folder: string;

    beforeAll(() => {
      // With a space and a letter that no code page of the West has, as a folder of a user can be.
      folder = fs.mkdtempSync(path.join(os.tmpdir(), 'trials ł '));
      const csc = path.join(
        process.env['WINDIR'] ?? 'C:\\Windows',
        'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
      );
      const core = path.join(folder, 'Microsoft.Web.WebView2.Core.dll');
      const library = (dll: string, source: string, ...more: string[]) => {
        fs.writeFileSync(`${dll}.cs`, source);
        const to = ['/nologo', '/target:library', `/out:${dll}`];
        execFileSync(csc, [...to, ...more, `${dll}.cs`]);
      };
      library(core, CORE);
      library(
        path.join(folder, 'Microsoft.Web.WebView2.WinForms.dll'),
        WIN_FORMS,
        `/r:${core}`
      );
    });

    afterAll(() => {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
    });

    function powershell(...args: string[]): string {
      const r = spawnSync(
        'powershell',
        ['-NoProfile', '-ExecutionPolicy', 'RemoteSigned', ...args],
        {
          encoding: 'utf8',
          // The modules of PowerShell 7 break 5.1, and it finds its own.
          env: { ...process.env, TRIAL: folder, PSModulePath: undefined },
        }
      );
      expect(r.status, r.stdout + r.stderr).toBe(0);
      return r.stdout;
    }

    it('parses every script', () => {
      const faults = powershell(
        '-Command',
        `Get-ChildItem -LiteralPath '${TRIALS}' -Filter *.ps1 | ForEach-Object {
          $faults = $null
          [void][Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$null, [ref]$faults)
          $_.Name; $faults }`
      );

      expect(faults.trim().split(/\r?\n/)).toEqual(
        fs.readdirSync(TRIALS).filter((name) => name.endsWith('.ps1'))
      );
    });

    it('trial 0 runs to its end and finds a monitor', () => {
      const said = powershell('-File', path.join(TRIALS, 'Trial-Facts.ps1'));

      expect(said).toMatch(/Smart App Control \w+/);
      expect(said).toMatch(/DISPLAY\d+ {2}\d+x\d+ at .* scale \d+%/);
      expect(said).toContain('Add-Type          works here');
    });

    // No monitor has the id, so no window is shown. The page is loaded all the same, on the thread
    // of the window: there, .NET does not find the DLLs again without help.
    it.each([
      [
        'in memory',
        `Import-TrialWindow $env:TRIAL
         $options = New-Object MControlTrial.TrialOptions
         $options.Display = 'NONE'; $options.File = $page; $options.Sdk = $env:TRIAL; $options.Log = $log
         [MControlTrial.TrialWindow]::Start($options)
         Start-Sleep -Seconds 3
         Set-Content -LiteralPath "$log.stop" -Value ''
         if (-not [MControlTrial.TrialWindow]::WaitForEnd(10000)) { throw 'The window did not end.' }`,
      ],
      [
        'as a program',
        `$exe = New-TrialProgram $env:TRIAL
         $arguments = @('window') + (@('NONE', $page, $env:TRIAL, $env:TRIAL, $log) | ForEach-Object { '"{0}"' -f $_ })
         $program = Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
         Start-Sleep -Seconds 3
         Set-Content -LiteralPath "$log.stop" -Value ''
         if (-not $program.WaitForExit(10000)) { $program.Kill(); throw 'The window did not end.' }`,
      ],
    ])('compiles the window %s, and it ends when asked', (_how, run) => {
      const log = path.join(folder, 'window.log');
      fs.rmSync(log, { force: true });
      fs.rmSync(`${log}.stop`, { force: true });

      powershell(
        '-Command',
        `. '${path.join(TRIALS, 'Trial-Common.ps1')}'
         $log = Join-Path $env:TRIAL 'window.log'; $page = Join-Path $env:TRIAL 'open.html'
         ${run}`
      );

      const said = fs.readFileSync(log, 'utf8');
      expect(said).toContain('hidden (start): the monitor is not attached');
      expect(said).toContain('loaded the file that signs in, success: True');
      expect(said).toContain('This window had the keyboard 0 time(s).');
      expect(said).not.toMatch(/FAILED|COULD NOT/);
    });
  }
);
