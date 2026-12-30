// Who calls kill() in "kills nothing when the tool has already exited"?
import { readFileSync, writeFileSync } from 'node:fs';
const change = (file, pairs) => {
  let text = readFileSync(file, 'utf-8').replaceAll('\r\n', '\n');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(file, text);
};
const log = (what) => `require('fs').appendFileSync(process.env.PROBE_FILE, JSON.stringify({ at: Date.now(), ${what} }) + '\\n');`;
change('packages/core/src/runner/kill-tree.ts', [
  ["    killer.on('exit', (code) => {", `    const spawnedAt = Date.now();
    killer.on('exit', (code) => {
      ${log("what: 'taskkill ended', of: pid, code, after: Date.now() - spawnedAt, toolExitSeen: proc.exitCode !== null || proc.signalCode !== null")}`],
  ["    proc.kill('SIGTERM');\n  };", `    ${log("what: 'fallback', of: pid, why, toolExitSeen: proc.exitCode !== null || proc.signalCode !== null")}
    proc.kill('SIGTERM');\n  };`],
]);
change('packages/core/src/runner/process-runner.ts', [
  ['    exit = { code, signal };', `    ${log("what: 'exit seen', of: proc.pid")}\n    exit = { code, signal };`],
]);
change('packages/core/test/runner-lifecycle.int.test.ts', [
  ["    const kill = vi.spyOn(ChildProcess.prototype, 'kill');", `    ${log("what: 'TEST begins'")}
    const kill = vi.spyOn(ChildProcess.prototype, 'kill');`],
  ['      await exit;\n      break;', `      ${log("what: 'the tool of the TEST', of: 0 + readPid('child')")}
      await exit;
      ${log("what: 'TEST leaves'")}
      break;`],
  ['    expect(kill).not.toHaveBeenCalled();\n    expect(seen.list.filter', `    ${log("what: 'TEST ends', killed: kill.mock.contexts.map((c) => (c as ChildProcess).pid), list: seen.list")}
    expect(kill).not.toHaveBeenCalled();\n    expect(seen.list.filter`],
]);
