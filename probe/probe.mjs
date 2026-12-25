// THROWAWAY (B-025): measures the risky parts of a versioned install. Not product code.
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
const WIN = process.platform === 'win32';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
const count = (m, k) => (m[k] = (m[k] ?? 0) + 1);

// ---- child roles
const [role, ...rest] = process.argv.slice(2);
const only = role?.startsWith('--only=') ? role.slice(7) : '';
const on = (n) => !only || only === String(n);
const nap = (ms) => ms && Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (role === 'read-file') {
  const [file, stop, gap] = rest;
  const seen = {};
  while (!fs.existsSync(stop)) {
    for (let i = 0; i < 50; i++) {
      nap(+gap);
      try {
        const v = JSON.parse(fs.readFileSync(file, 'utf8')).current;
        count(seen, v === 'A' || v === 'B' ? 'ok' : 'wrong');
      } catch (e) {
        count(seen, e.code ?? e.name);
      }
    }
  }
  say(JSON.stringify(seen));
  process.exit();
}
if (role === 'read-link') {
  const [link, stop] = rest;
  const seen = {};
  while (!fs.existsSync(stop)) {
    for (let i = 0; i < 200; i++) {
      try {
        fs.readFileSync(path.join(link, 'v.txt'), 'utf8');
        count(seen, 'ok');
      } catch (e) {
        count(seen, e.code ?? e.name);
      }
    }
  }
  say(JSON.stringify(seen));
  process.exit();
}
if (role === 'install') {
  const [home, from, version] = rest;
  installVersion(home, from, version);
  process.exit();
}

// ---- prototype
const LAUNCH = `'use strict';
const fs = require('node:fs'), path = require('node:path');
const { current } = JSON.parse(fs.readFileSync(path.join(__dirname, 'app', 'current.json'), 'utf8'));
require(path.join(__dirname, 'app', current, 'cli', 'index.js'));
`;
function swap(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), { flush: true });
  let retries = 0;
  for (;;) {
    try {
      fs.renameSync(tmp, file);
      return retries;
    } catch (e) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || ++retries > 200) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
}
function installVersion(home, from, version) {
  const app = path.join(home, 'app');
  const dir = path.join(app, version);
  fs.mkdirSync(app, { recursive: true });
  if (!fs.existsSync(path.join(dir, 'install.json'))) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.cpSync(from, dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'install.json'), '{}', { flush: true }); // last
  }
  const pointer = path.join(app, 'current.json');
  const old = fs.existsSync(pointer) ? JSON.parse(fs.readFileSync(pointer, 'utf8')) : {};
  if (old.current !== version) swap(pointer, { current: version, previous: old.current });
  if (!fs.existsSync(path.join(home, 'mctl.js'))) fs.writeFileSync(path.join(home, 'mctl.js'), LAUNCH);
}
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'probe b025 '));
const run = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', ...o });
say(`node ${process.version} ${process.platform} ${os.release()}`);

async function readers(kind, target, writer, gap = 0) {
  const stop = path.join(box, `stop-${kind}-${gap}`);
  const kids = Array.from({ length: 4 }, () => {
    const k = spawn(process.execPath, [self, kind, target, stop, gap]);
    let out = '';
    k.stdout.on('data', (d) => (out += d));
    k.stderr.on('data', (d) => (out += d));
    return new Promise((r) => k.on('close', () => r(out.trim())));
  });
  await sleep(700);
  const w = writer();
  fs.writeFileSync(stop, '');
  say(`  writer: ${JSON.stringify(w)}`);
  for (const r of await Promise.all(kids)) say(`  reader: ${r}`);
}

if (on(1)) for (const gap of [5, 0]) {
  say(`\n1. pointer file replaced by rename, 4 readers, ${gap} ms between reads, 10 s`);
  const file = path.join(box, 'current.json');
  fs.writeFileSync(file, '{"current":"A"}');
  await readers('read-file', file, () => {
    let swaps = 0, retried = 0, worst = 0, failed = 0;
    for (const end = Date.now() + 10_000; Date.now() < end; swaps++) {
      try {
        const n = swap(file, { current: swaps % 2 ? 'A' : 'B' });
        if (n) retried++;
        worst = Math.max(worst, n);
      } catch (e) { failed++; }
    }
    return { swaps, retried, worst, failed };
  }, gap);
}

if (on(2)) {
say('\n2. junction replaced (delete + create), 4 readers');

  for (const v of ['A', 'B']) {
    fs.mkdirSync(path.join(box, v));
    fs.writeFileSync(path.join(box, v, 'v.txt'), v);
  }
  const link = path.join(box, 'cur');
  fs.symlinkSync(path.join(box, 'A'), link, 'junction');
  let direct;
  const l2 = path.join(box, 'cur2');
  fs.symlinkSync(path.join(box, 'B'), l2, 'junction');
  try { fs.renameSync(l2, link); direct = 'works'; } catch (e) { direct = e.code; }
  say(`  rename a junction over a junction: ${direct}`);
  await readers('read-link', link, () => {
    const errs = {};
    for (const end = Date.now() + 8000, i0 = 0; Date.now() < end; ) {
      const i = Math.random() < 0.5 ? 1 : 0;
      try { fs.unlinkSync(link); fs.symlinkSync(path.join(box, i % 2 ? 'A' : 'B'), link, 'junction'); }
      catch (e) { count(errs, e.code); try { fs.symlinkSync(path.join(box, 'A'), link, 'junction'); } catch {} }
    }
    return errs;
  });
}

if (on(3)) {
say('\n3. install while a tool of the old version runs (node, python, powershell)');

  const home = path.join(box, 'home3');
  const mk = (v) => {
    const s = path.join(box, `src-${v}`);
    fs.mkdirSync(path.join(s, 'cli'), { recursive: true });
    fs.writeFileSync(path.join(s, 'cli', 'index.js'), `setTimeout(() => console.log(require('./late.js'), process.argv.slice(2).join('|')), +process.env.WAIT || 0); process.on('exit', () => { process.exitCode ??= 7; });`);
    fs.writeFileSync(path.join(s, 'cli', 'late.js'), `module.exports = 'late-${v}';`);
    fs.writeFileSync(path.join(s, 't.py'), `import time\ntime.sleep(6)\nprint('py-${v}')\n`);
    fs.writeFileSync(path.join(s, 't.ps1'), `Start-Sleep 6\r\n'ps-${v}'\r\n`);
    return s;
  };
  installVersion(home, mk('1'), '1');
  const dir1 = path.join(home, 'app', '1');
  const start = (cmd, args, env) => {
    const k = spawn(cmd, args, { env: { ...process.env, ...env } });
    let out = '';
    k.stdout.on('data', (d) => (out += d)); k.stderr.on('data', (d) => (out += d));
    k.on('error', (e) => (out += e.code));
    return new Promise((r) => k.on('close', (c) => r(`exit ${c}: ${out.trim()}`)));
  };
  const kids = {
    node: start(process.execPath, [path.join(home, 'mctl.js'), 'a b', 'ż'], { WAIT: '6000' }),
    python: start(WIN ? 'python' : 'python3', [path.join(dir1, 't.py')]),
    ...(WIN && { powershell: start('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir1, 't.ps1')]) }),
  };
  await sleep(2500);
  installVersion(home, mk('2'), '2');
  say(`  new version after the switch: ${run(process.execPath, [path.join(home, 'mctl.js')]).stdout.trim()}`);
  for (const [n, p] of Object.entries(kids)) say(`  old ${n}: ${await p}`);

  // Can the folder of a running version be moved or deleted?
  const again = start(process.execPath, [path.join(home, 'app', '1', 'cli', 'index.js')], { WAIT: '4000' });
  await sleep(800);
  try { fs.renameSync(dir1, dir1 + '-moved'); say('  rename of a version in use: works'); fs.renameSync(dir1 + '-moved', dir1); }
  catch (e) { say(`  rename of a version in use: ${e.code}`); }
  say(`  that process: ${await again}`);
  const py = start(process.execPath, ['-e', 'setTimeout(()=>{},4000)'], {});
  const held = spawn(process.execPath, ['-e', 'setTimeout(()=>{},4000)'], { cwd: dir1 });
  await sleep(500);
  try { fs.renameSync(dir1, dir1 + '-m'); say('  rename with a process standing in it: works'); fs.renameSync(dir1 + '-m', dir1); }
  catch (e) { say(`  rename with a process standing in it: ${e.code}`); }
  held.kill(); await py;
}

if (on(4)) {
say('\n4. installer killed at a random moment, 30 times');

  const home = path.join(box, 'home4');
  const src = path.join(box, 'src-real');
  fs.cpSync(path.resolve(path.dirname(self), '..', 'tools'), path.join(src, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(src, 'cli'));
  const files = fs.readdirSync(src, { recursive: true }).length + 1;
  fs.writeFileSync(path.join(src, 'cli', 'index.js'), `console.log(require('node:fs').readdirSync(require('node:path').join(__dirname,'..'),{recursive:true}).filter(f=>f!=='install.json').length)`);
  let t = Date.now();
  installVersion(home, src, 'v0');
  const seen = {};
  t = Date.now();
  run(process.execPath, [self, 'install', path.join(box, 'timing'), src, 'x']);
  const full = Date.now() - t;
  let bad = 0;
  for (let i = 1; i <= 30; i++) {
    const k = spawn(process.execPath, [self, 'install', home, src, `v${i}`]);
    const done = new Promise((r) => k.on('close', (c, s) => r(s ?? c)));
    await sleep(Math.random() * full * 1.1);
    k.kill('SIGKILL');
    await done;
    const cur = JSON.parse(fs.readFileSync(path.join(home, 'app', 'current.json'), 'utf8')).current;
    const whole = +run(process.execPath, [path.join(home, 'mctl.js')]).stdout === files;
    if (!whole) bad++;
    const dir = path.join(home, 'app', `v${i}`);
    count(seen, cur === `v${i}` ? 'switched' : fs.existsSync(dir) ? (fs.existsSync(path.join(dir, 'install.json')) ? 'complete, not switched' : 'half, not current') : 'not started');
  }
  say(`  full install ${full} ms; ${JSON.stringify(seen)}; current version not whole: ${bad}`);
}

if (on(5)) {
say('\n5. launcher: cost, exit code, stdin, and through .cmd');

  const home = path.join(box, 'home5', '.m-control');
  const src = path.join(box, 'src5');
  fs.mkdirSync(path.join(src, 'cli'), { recursive: true });
  fs.writeFileSync(path.join(src, 'cli', 'index.js'), `let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{console.log(JSON.stringify([s,process.argv.slice(2)]));process.exitCode=5});`);
  installVersion(home, src, 'v');
  const time = (f) => { const t = process.hrtime.bigint(); for (let i = 0; i < 30; i++) run(process.execPath, [f], { input: '' }); return Number(process.hrtime.bigint() - t) / 30e6; };
  say(`  direct ${time(path.join(home, 'app', 'v', 'cli', 'index.js')).toFixed(1)} ms, launcher ${time(path.join(home, 'mctl.js')).toFixed(1)} ms`);
  const r = run(process.execPath, [path.join(home, 'mctl.js'), 'x y'], { input: 'in' });
  say(`  exit ${r.status} ${r.stdout.trim()}`);
  if (WIN) {
    fs.writeFileSync(path.join(home, 'mctl.cmd'), '@echo off\r\nnode "%USERPROFILE%\\.m-control\\mctl.js" %*\r\n');
    const c = run('cmd.exe', ['/d', '/c', path.join(home, 'mctl.cmd'), 'k=v'], { input: 'in', env: { ...process.env, USERPROFILE: path.dirname(home) } });
    say(`  cmd: exit ${c.status} ${c.stdout.trim()} ${c.stderr.trim()}`);
  }
}
fs.rmSync(box, { recursive: true, force: true, maxRetries: 5 });
