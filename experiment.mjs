import { spawn } from 'node:child_process';
const run = (args) => new Promise((resolve) => {
  const t = Date.now(); let out = '';
  const c = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  c.stdout.on('data', (x) => (out += x)); c.stderr.on('data', (x) => (out += x));
  c.on('close', (code) => resolve({ code, s: (Date.now() - t) / 1000, out }));
});
const vitest = 'node_modules/vitest/vitest.mjs'; let bad = 0;
if (process.env.WHAT === 'time') {
  for (let i = 0; i < 3; i++) for (const without of i % 2 ? [false, true] : [true, false]) {
    const r = await run([vitest, 'run', '--project', 'integration', ...(without ? ['--exclude', 'test/hub-switch.int.test.ts'] : [])]);
    console.log(`TIME ${without ? 'without' : 'with   '} ${r.s.toFixed(1)} s, exit ${r.code}`);
    if (r.code) { bad++; console.log(r.out.slice(-6000)); }
  }
} else {
  for (let i = 0; i < 10; i++) {
    const rs = await Promise.all([...Array(3)].map(() => run([vitest, 'run', 'test/hub-switch.int.test.ts'])).concat(run(['scripts/smoke-install.mjs'])));
    console.log(`BUSY round ${i}: ${rs.map((r) => `${r.code}/${r.s.toFixed(0)}s`).join(' ')}`);
    for (const r of rs) if (r.code) { bad++; console.log(r.out.slice(-9000)); }
  }
}
process.exit(bad ? 1 : 0);
