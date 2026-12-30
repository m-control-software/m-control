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
// How long the hub answers nobody, and what it did then.
change('apps/hub/src/hub.ts', [
  ['  channel = await becomeTheHub(', `  let doing = 'becoming';
  let seenAt = Date.now();
  const note = (what: string, ms: number) => {
    if (process.env['PROBE_FILE'] && ms > 100)
      fs.appendFileSync(process.env['PROBE_FILE'], JSON.stringify({ hub: process.pid, at: new Date().toISOString(), box: stateDir.split(/[\\\\/]/).slice(-3)[0], what, ms }) + '\\n');
  };
  const step = (next: string) => {
    note(doing, Date.now() - seenAt);
    seenAt = Date.now();
    doing = next;
  };
  setInterval(() => { note('lag while ' + doing + ' ' + phase, Date.now() - seenAt); seenAt = Date.now(); }, 20).unref();
  channel = await becomeTheHub(`],
  ['    const opened = (store = await openTheStore());', "    step('store');\n    const opened = (store = await openTheStore());"],
  ['    const known = (devices = await openDevices());', "    step('devices');\n    const known = (devices = await openDevices());\n    step('compose');"],
  ['    server = await startServer(api, port, streams);', "    step('server');\n    server = await startServer(api, port, streams);\n    step('started');"],
  ["  phase = 'running';", "  step('running');\n  phase = 'running';"],
  ["    await server?.stop(REQUESTS_MS);", "    step('stopping server');\n    await server?.stop(REQUESTS_MS);\n    step('closing store');"],
  ["    channel?.clear();\n    process.exit(EXIT.clean);", "    channel?.clear();\n    step('exit');\n    process.exit(EXIT.clean);"],
]);
// Which box belongs to the test.
change('test/hub-trust.int.test.ts', [
  ['        const seen = new Set<string>();', `        const seen = new Set<string>();
        const mark = (what: string) => fs.appendFileSync(process.env.PROBE_FILE!, JSON.stringify({ mark: what, at: new Date().toISOString(), box: path.basename(box.home) }) + '\\n');
        mark('begin');`],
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
