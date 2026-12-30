// Writes down every step of an askHub() that ends in anything but an answer or "nobody", and
// when the runner sees an exit and a timeout.
import { readFileSync, writeFileSync } from 'node:fs';
const change = (file, pairs) => {
  let text = readFileSync(file, 'utf-8').replaceAll('\r\n', '\n');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(file, text);
};
change('packages/core/src/hub-channel.ts', [
  ['async function askChannel<Answer>(', `async function askChannel<Answer>(
  stateDir: string, command: string,
  options: { limitMs?: number; untilClosed?: boolean },
  read: (answer: object) => Answer | undefined
): Promise<Answer | NoAnswer> {
  const steps: unknown[] = [];
  const t0 = Date.now();
  const said = await askChannelIn(stateDir, command, options, read, (step) => steps.push({ t: Date.now() - t0, ...step }));
  const { outcome } = said as NoAnswer;
  if ((!['answered', 'nobody', 'refused'].includes(outcome) || Date.now() - t0 > 600) && process.env.PROBE_FILE)
    fs.appendFileSync(process.env.PROBE_FILE, JSON.stringify({ at: new Date().toISOString(), pid: process.pid, command, box: path.basename(path.resolve(stateDir, '../..')), took: Date.now() - t0, said, first: steps.slice(0, 3), last: steps.slice(-6), count: steps.length }) + '\\n');
  return said;
}

async function askChannelIn<Answer>(`],
  ['  read: (answer: object) => Answer | undefined\n): Promise<Answer | NoAnswer> {\n  const request',
   '  read: (answer: object) => Answer | undefined,\n  note: (step: object) => void\n): Promise<Answer | NoAnswer> {\n  const request'],
  [`    const attempt = await connectToChannel(
      stateDir,
      request,
      left(),
      untilClosed
    );`, `    const gave = left();
    const attempt = await connectToChannel(
      stateDir,
      request,
      gave,
      untilClosed
    );
    note({ gave, ...attempt, line: undefined, record: before?.pid ?? null });`],
]);
// How long a clean-up of another test takes, in the process that asks.
{
  const file = 'test/hub-sandbox.ts';
  const text = readFileSync(file, 'utf-8').replaceAll('\r\n', '\n');
  const head = `const rmSync: typeof fs.rmSync = (target, options) => {
  const t = Date.now();
  let code = null;
  try { fs.rmSync(target, options); } catch (err) { code = (err as NodeJS.ErrnoException).code; throw err; }
  finally { if (Date.now() - t > 150) fs.appendFileSync(process.env.PROBE_FILE!, JSON.stringify({ rm: Date.now() - t, code, at: new Date().toISOString(), pid: process.pid, what: path.basename(String(target)) }) + '\\n'); }
};
`;
  writeFileSync(file, text.replaceAll('fs.rmSync(', 'rmSync(').replace('const REPO_ROOT', () => head + 'const REPO_ROOT'));
}
// Which box belongs to the test.
change('test/hub-trust.int.test.ts', [
  ['        const seen = new Set<string>();', `        const seen = new Set<string>();
        const mark = (what: string) => fs.appendFileSync(process.env.PROBE_FILE!, JSON.stringify({ mark: what, at: new Date().toISOString(), box: path.basename(box.home) }) + '\\n');
        mark('begin');
        let ticked = Date.now();
        const ticks = setInterval(() => {
          const lag = Date.now() - ticked;
          ticked = Date.now();
          if (lag > 200) fs.appendFileSync(process.env.PROBE_FILE!, JSON.stringify({ stall: lag, at: new Date().toISOString(), pid: process.pid }) + '\\n');
        }, 20);
        onTestFinished(() => clearInterval(ticks));`],
  ['          await box.started();\n          // Its record', "          mark('start');\n          await box.started();\n          mark('stop');\n          // Its record"],
  ['        done = true;', "        mark('end');\n        done = true;"],
]);
change('packages/core/src/runner/process-runner.ts', [
  ['        if (exit || stopped || finished) return;', `        if (process.env.PROBE_FILE) require('fs').appendFileSync(process.env.PROBE_FILE, 'PROBE timeout ' + Date.now() + JSON.stringify({ exit, stopped, finished }) + '\\n');
        if (exit || stopped || finished) return;`],
  ['    exit = { code, signal };', `    if (process.env.PROBE_FILE) require('fs').appendFileSync(process.env.PROBE_FILE, 'PROBE exit ' + Date.now() + ' ' + code + '\\n');
    exit = { code, signal };`],
]);
change('packages/core/test/runner-lifecycle.int.test.ts', [
  [`        \${EMIT} \${holdOutputOpen(HOLD_MS)}
        emit('started', {});
        setTimeout(() => process.exit(0), \${startedAt`, `        const t0 = Date.now();
        \${EMIT} \${holdOutputOpen(HOLD_MS)}
        emit('started', {});
        const t1 = Date.now();
        process.on('exit', () => fs.appendFileSync(process.env.PROBE_FILE, 'PROBE tool ' + JSON.stringify({ script: t0 - \${startedAt}, started: t1 - \${startedAt}, leaves: Date.now() - \${startedAt} }) + '\\\\n'));
        setTimeout(() => process.exit(0), \${startedAt`],
  [`    // Without an outcome of the tool, a timeout would be an event.`, `    require('fs').appendFileSync(process.env.PROBE_FILE!, 'PROBE run ' + JSON.stringify({ startedAt, ended: Date.now() - startedAt, got: names(got), list: seen.list }) + '\\n');`],
]);
