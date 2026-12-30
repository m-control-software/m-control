// Does fs.rmSync() with maxRetries keep the event loop from running while it tries again?
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
for (const ms of [500, 3500, 30000]) {
  const dir = mkdtempSync(join(tmpdir(), 'lock-'));
  mkdirSync(join(dir, 'a'));
  // Windows keeps a folder that a process works in.
  const child = spawn(process.execPath, ['-e', `setTimeout(()=>{}, ${ms})`], { cwd: join(dir, 'a'), stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 300));
  let last = Date.now(), lag = 0;
  const timer = setInterval(() => { lag = Math.max(lag, Date.now() - last); last = Date.now(); }, 10);
  await new Promise((r) => setTimeout(r, 50));
  const t = Date.now();
  let error = null;
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 10 }); } catch (e) { error = e.code; }
  const took = Date.now() - t;
  await new Promise((r) => setTimeout(r, 50));
  clearInterval(timer);
  console.log('LOCK', JSON.stringify({ heldFor: ms, rmSync: took, eventLoopStoodStill: lag, error, gone: !existsSync(dir) }));
  child.kill();
}
