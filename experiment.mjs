import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const home = mkdtempSync(join(tmpdir(), 'handles-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, M_CONTROL_HUB_PORT: '0' };
const m = (...a) => spawnSync(process.execPath, [join(home, '.m-control', 'mctl.js'), ...a], { env, encoding: 'utf8', timeout: 60000 });
spawnSync('reg.exe', ['add', 'HKCU\\Software\\m-control-test-ps51', '/f']);
const time = (what, cmd, args, opts = {}) => {
  const before = m('hub', 'status').stdout?.match(/Version: +(\S+),/)?.[1];
  const t = Date.now();
  const r = spawnSync(cmd, args, { env, encoding: 'utf8', timeout: 60000, windowsHide: true, ...opts });
  const after = m('hub', 'status').stdout?.match(/Version: +(\S+),/)?.[1];
  console.log(`${r.error ? 'HELD' : 'free'} ${String(Date.now() - t).padStart(6)} ms  exit ${r.status}  ${what}; hub ${before} -> ${after}; output complete: ${/Installation Complete/.test(r.stdout ?? '')}, has build: ${/Copied version/.test(r.stdout ?? '')} ${(r.stderr ?? '').trim().slice(0, 300)}`);
};
const commit = () => spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@localhost', 'commit', '--allow-empty', '-qm', 'x']);
const f = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts\\install.ps1', '-PathKey', 'Software\\m-control-test-ps51'];
time('first install, 5.1, no hub', 'powershell', f);
m('hub', 'start');
commit(); time('5.1, all captured', 'powershell', f);
commit(); time('pwsh, all captured', 'pwsh', f);
commit(); time('5.1, output to nobody, stderr captured', 'powershell', f, { stdio: ['ignore', 'ignore', 'pipe'] });
commit(); time('node install.mjs captured', process.execPath, ['scripts/install.mjs']);
const ps1 = readFileSync('scripts/install.ps1', 'utf8');
const fix = `
$PatchStart = Get-Date
if ($PSVersionTable.PSVersion.Major -eq 5 -and [Console]::IsOutputRedirected) {
    $Win32 = Add-Type -PassThru -Name Handles -Namespace MControl -MemberDefinition '
        [DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int id);
        [DllImport("kernel32.dll")] public static extern bool SetHandleInformation(IntPtr handle, int mask, int flags);'
    [void]$Win32::SetHandleInformation($Win32::GetStdHandle(-11), 1, 0)
}
[Console]::Error.WriteLine("patch took " + ((Get-Date) - $PatchStart).TotalMilliseconds)
`;
writeFileSync('scripts/patched.ps1', ps1.replace('$RepoRoot = Split-Path -Parent $PSScriptRoot', (x) => x + fix));
const g = f.map((x) => x.replace('install.ps1', 'patched.ps1'));
commit(); time('5.1 patched, all captured', 'powershell', g);
commit(); time('pwsh patched, all captured', 'pwsh', g);
const s = join(home, 'r.ps1'); writeFileSync(s, `node "${join(home, '.m-control', 'mctl.js')}" rollback\r\n`);
time('rollback in a 5.1 script, captured', 'powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', s]);
time('rollback in a pwsh script, captured', 'pwsh', ['-NoProfile', '-File', s]);
m('hub', 'stop');
rmSync(home, { recursive: true, force: true, maxRetries: 5 });
