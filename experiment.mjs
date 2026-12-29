// The real install.ps1 in Windows PowerShell 5.1, with a hub that runs, in a throwaway home.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const home = mkdtempSync(join(tmpdir(), 'ps51 '));
const env = { ...process.env, HOME: home, USERPROFILE: home, M_CONTROL_HUB_PORT: '0', M_CONTROL_CHROME_BRIDGE_REG_KEY: 'HKCU\\Software\\m-control-test\\x' };
const show = (what, r) => console.log(`\n### ${what}: exit ${r.status} ${r.signal ?? ''} ${r.error ?? ''}\n${r.stdout}${r.stderr}`);
const m = (...a) => { const r = spawnSync(process.execPath, [join(home, '.m-control', 'mctl.js'), ...a], { env, encoding: 'utf8', timeout: 90000 }); show('mctl ' + a.join(' '), r); return r; };
const consoles = () => spawnSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='conhost.exe' or Name='node.exe'\" | ForEach-Object { '' + $_.ProcessId + ' ' + $_.ParentProcessId + ' ' + $_.Name + ' ' + $_.CommandLine }"], { encoding: 'utf8' }).stdout;
const install = (what) => { const t = Date.now(); const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', "$PSVersionTable.PSVersion.ToString(); & '.\\scripts\\install.ps1' -PathKey 'Software\\m-control-test-ps51'"], { env, encoding: 'utf8', timeout: 400000 }); show(`${what} ${(Date.now() - t) / 1000} s`, r); };
const git = (...a) => spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@localhost', ...a], { stdio: 'inherit' });
spawnSync('reg.exe', ['add', 'HKCU\\Software\\m-control-test-ps51', '/f']);
install('first');
m('hub', 'start');
git('commit', '--allow-empty', '-qm', 'second');
install('second, with a hub that runs');
m('hub', 'status');
console.log(consoles());
m('rollback'); m('hub', 'status'); m('hub', 'stop'); m('rollback'); m('hub', 'status');
// Killed while a hung-looking install works is not tried here.
rmSync(home, { recursive: true, force: true, maxRetries: 10 });
console.log('home deleted:', !readdirSync(tmpdir()).some((n) => n.startsWith('ps51 ')));
