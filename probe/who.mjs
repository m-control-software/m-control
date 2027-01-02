// Which process sends the key 0xB9 that Windows needs for the window pattern? In one PowerShell, SendInput is taken out of that process
// alone. When the key does not come then, it is that process that sends it. A trial in CI, on a branch of its own.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
if (process.platform !== 'win32' || process.env.CI !== 'true') process.exit(0);
const here = fileURLToPath(new URL('.', import.meta.url));
const windows = process.env.SystemRoot;
const ps = join(windows, 'System32/WindowsPowerShell/v1.0/powershell.exe');
const env = { ...process.env };
for (const key of Object.keys(env)) if (/^psmodulepath$/i.test(key)) delete env[key];
const box = mkdtempSync(join(tmpdir(), 'who-'));
const made = (name, target) => {
  const out = join(box, name);
  const r = spawnSync(join(windows, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), ['/nologo', '/platform:x64', `/target:${target}`, `/out:${out}`, join(here, 'Front.cs')], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stdout);
  return out;
};
const tool = made('front.exe', 'exe');
const quiet = made('frontw.exe', 'winexe');
function talk(file, args, hide) {
  const child = spawn(file, args, { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: hide });
  const lines = [], waiting = [];
  createInterface({ input: child.stdout }).on('line', (l) => l.startsWith('flash ') || (waiting.length ? waiting.shift()(l) : lines.push(l)));
  const next = () => (lines.length ? Promise.resolve(lines.shift()) : new Promise((r) => (waiting.push(r), setTimeout(() => r('NOTHING'), 8000))));
  return { child, next, ask: (l) => (child.stdin.write(`${l}\n`), next()) };
}
const hands = talk(tool, ['hands'], true);
for (const w of (await hands.ask('windows')).split('\t')) { const [h, , name] = w.split('|'); if (name === 'WindowsTerminal') await hands.ask(`show|${h}|0`); }
const form = async (title, x) => { const f = talk(quiet, ['form', title, String(x), '0'], false); return { ...f, hwnd: (await f.next()).split(' ')[1] }; };
const F = await form('F is clicked', 0), T = await form('T is wanted', 520);
// A host that Windows starts, related to nobody here.
const file = join(box, 'host');
const line = `"${process.execPath}" "${join(here, 'host.cjs')}" "${file}"`;
spawnSync(ps, ['-NoProfile', '-Command', `$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; (Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = '${line}'; ProcessStartupInformation = $s }).ReturnValue`], { env });
for (let i = 0; i < 100 && !existsSync(file); i++) await pause(100);
await pause(200);
const port = readFileSync(file, 'utf8').split(' ')[0];
const shell = async (script) => (await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: JSON.stringify({ file: ps, args: ['-NoProfile', '-NonInteractive', '-Command', script] }) })).json();
const COME = `Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; $p = [Windows.Automation.AutomationElement]::FromHandle([IntPtr]${T.hwnd}).GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern); $p.SetWindowVisualState('Normal'); 'asked'`;
const patch = (name) => `Add-Type -Namespace P -Name K -MemberDefinition '[DllImport(\\"kernel32\\")] public static extern IntPtr GetModuleHandle(string n); [DllImport(\\"kernel32\\")] public static extern IntPtr LoadLibrary(string n); [DllImport(\\"kernel32\\", CharSet=CharSet.Ansi)] public static extern IntPtr GetProcAddress(IntPtr m, string n); [DllImport(\\"kernel32\\")] public static extern bool VirtualProtect(IntPtr a, UIntPtr s, uint f, out uint o);'; $a = [P.K]::GetProcAddress([P.K]::LoadLibrary('user32.dll'), '${name}'); $o = [uint32]0; [void][P.K]::VirtualProtect($a, [UIntPtr]::new(16), 0x40, [ref]$o); [Runtime.InteropServices.Marshal]::Copy([byte[]](0x33,0xC0,0xC3), 0, $a, 3); `;
console.log('| The PowerShell | Keys | In front | It said |\n|---|---|---|---|');
for (const [name, before] of [
  ['as it is', ''],
  ['with another function taken out (GetDoubleClickTime), as a control', patch('GetDoubleClickTime').replaceAll('\\"', '"')],
  ['with SendInput taken out of this process', patch('SendInput').replaceAll('\\"', '"')],
])
  for (let i = 0; i < 3; i++) {
    await F.ask('none');
    console.log(`under the click: ${await hands.ask('under|120|120')}`);
    await hands.ask('click|120|120');
    console.log(await F.next());
    await hands.ask('keys');
    const got = await shell(before + COME);
    await pause(400);
    const front = (await hands.ask('front')).split('|');
    console.log(`| ${name} | ${await hands.ask('keys')} | ${front[0] === T.hwnd ? 'T' : front[5]} | ${got.out.slice(0, 200)} |`);
  }
for (const one of [F, T, hands]) one.child.kill();
process.exit(0);
