import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = process.env.PROBE_FILE;
let bad = 0, runs = 0; const codes = {};
const end = Date.now() + Number(process.argv[2]) * 1000;
while (Date.now() < end) {
  const busy = [4, 8, 12][runs++ % 3];
  writeFileSync(file, '');
  const burners = Array.from({ length: busy }, () => spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' }));
  const r = spawnSync('pnpm exec vitest run --project integration packages/core/test/runner-lifecycle.int.test.ts -t "leaves the stream|does not turn into a timeout"', { shell: true, encoding: 'utf-8' });
  for (const b of burners) b.kill();
  const text = readFileSync(file, 'utf-8');
  for (const l of text.trim().split('\n')) { const e = JSON.parse(l || '{}'); if (e.what === 'taskkill ended') { const k = `${e.code} toolExitSeen=${e.toolExitSeen}`; codes[k] = (codes[k] ?? 0) + 1; } }
  if (r.status !== 0) { bad++; if (bad < 5) console.log('BAD', busy, '\n' + text); }
}
console.log('RUNS', JSON.stringify({ runs, bad, codes }));
