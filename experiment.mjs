// Which ways to start a hub keep the output of the caller open, and which ways out exist.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const home = mkdtempSync(join(tmpdir(), 'handles-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, M_CONTROL_HUB_PORT: '0' };
const mctl = resolve('apps/mctl/dist/bundle/index.js'), node = process.execPath;
console.log(process.versions.uv, process.version);
const time = (what, cmd, args, opts = {}) => {
  const t = Date.now();
  const r = spawnSync(cmd, args, { env, encoding: 'utf8', timeout: 15000, windowsHide: true, ...opts });
  console.log(`${r.error ? 'HELD ' : 'free '} ${String(Date.now() - t).padStart(6)} ms  exit ${r.status}  ${what}  ${r.error ? '' : ''}${(r.stderr || '').trim().slice(0, 300)}`);
};
const stop = () => spawnSync(node, [mctl, 'hub', 'stop'], { env, timeout: 30000 });
const both = (what, ...rest) => { time(what, ...rest); stop(); };
const ps1 = join(home, 'a.ps1'); writeFileSync(ps1, `node "${mctl}" hub start\r\nWrite-Host done\r\n`);
const ps1c = join(home, 'c.ps1'); writeFileSync(ps1c, `node "${mctl}" hub start | Out-Host\r\n`);
const bat = join(home, 'b.cmd'); writeFileSync(bat, `@echo off\r\nnode "${mctl}" hub start\r\n`);
both('node directly', node, [mctl, 'hub', 'start']);
both('cmd', 'cmd.exe', ['/d', '/c', bat]);
for (const ps of ['powershell', 'pwsh']) {
  const f = ['-NoProfile', '-ExecutionPolicy', 'Bypass'];
  both(`${ps} -Command node`, ps, [...f, '-Command', `node "${mctl}" hub start`]);
  both(`${ps} -File`, ps, [...f, '-File', ps1]);
  both(`${ps} -File, piped inside`, ps, [...f, '-File', ps1c]);
  both(`${ps} -File, stdin ignored`, ps, [...f, '-File', ps1], { stdio: ['ignore', 'pipe', 'pipe'] });
  both(`${ps} -File, only stdout is a pipe`, ps, [...f, '-File', ps1], { stdio: ['ignore', 'pipe', 'ignore'] });
  both(`${ps} -File, only stderr is a pipe`, ps, [...f, '-File', ps1], { stdio: ['ignore', 'ignore', 'pipe'] });
  both(`${ps} -File, only stdin is a pipe`, ps, [...f, '-File', ps1], { stdio: ['pipe', 'ignore', 'ignore'] });
}
// Ways out: a sleeper of 12 s in the place of the hub, started from node under powershell.
const sleeper = join(home, 's.js'); writeFileSync(sleeper, `setTimeout(() => {}, 12000)`);
const ways = {
  'as today': `spawn(process.execPath, [s], { detached: true, windowsHide: true, stdio: 'ignore' }).unref()`,
  'cmd start /b': `spawnSync('cmd.exe', ['/d', '/s', '/c', 'start "" /b "' + process.execPath + '" "' + s + '"'], { windowsHide: true, stdio: 'ignore', windowsVerbatimArguments: true })`,
  'cmd start': `spawnSync('cmd.exe', ['/d', '/s', '/c', 'start "" /min "' + process.execPath + '" "' + s + '"'], { windowsHide: true, stdio: 'ignore', windowsVerbatimArguments: true })`,
  'Start-Process hidden': `spawnSync('powershell', ['-NoProfile', '-Command', "Start-Process -WindowStyle Hidden -FilePath '" + process.execPath + "' -ArgumentList '" + s + "'"], { windowsHide: true, stdio: 'ignore' })`,
};
for (const [name, code] of Object.entries(ways)) {
  const js = join(home, 'w.js');
  writeFileSync(js, `const { spawn, spawnSync } = require('child_process'); const s = ${JSON.stringify(sleeper)}; const t = Date.now(); ${code}; require('fs').writeSync(2, name = 'took ' + (Date.now() - t) + ' ms');`);
  const w = join(home, 'w.ps1'); writeFileSync(w, `node "${js}"\r\n`);
  time(`way out: ${name}`, 'powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', w]);
}
rmSync(home, { recursive: true, force: true, maxRetries: 3 });
