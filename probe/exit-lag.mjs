// How long after a process counts as gone does its 'exit' event come? As in the test "kills
// nothing when the tool has already exited": it looks every 25 ms, and gives the event 100 ms.
import { spawn } from 'node:child_process';
const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tool = `const c = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(()=>{},6000)'],
  { stdio: ['ignore','inherit','inherit'], detached: true, windowsHide: true }); c.unref();
  require('fs').writeSync(1, 'started'); process.exit(0);`;
async function once() {
  const child = spawn(process.execPath, ['-e', tool], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let exitAt; child.once('exit', () => (exitAt = Date.now()));
  const exited = new Promise((r) => child.once('exit', r));
  child.stdin.on('error', () => {}); child.stdin.end('{}');
  await new Promise((r) => child.stdout.once('data', r));
  while (isAlive(child.pid)) await sleep(25);
  const goneAt = Date.now();
  await sleep(100);
  const late = exitAt === undefined;
  await exited;
  child.stdout.destroy(); child.stderr.destroy();
  return { lag: exitAt - goneAt, late };
}
for (const [busy, side] of [[0, 1], [4, 1], [8, 2], [16, 4]]) {
  const burners = Array.from({ length: busy }, () => spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' }));
  const got = [];
  const end = Date.now() + 45_000;
  await Promise.all(Array.from({ length: side }, async () => { while (Date.now() < end) got.push(await once()); }));
  for (const b of burners) b.kill();
  const lags = got.map((g) => g.lag).sort((a, b) => b - a);
  console.log('LAG', JSON.stringify({ busy, side, runs: got.length, notSeenAfter100ms: got.filter((g) => g.late).length, longest: lags.slice(0, 5) }));
  await sleep(1000);
}
process.exit(0);
