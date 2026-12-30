import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { ProcessRunner } from '../src/runner/process-runner';
import * as python from '../src/runner/python-version';
import { ErrorEvent, ToolEvent, ToolRuntime } from '../src/types';
import {
  context,
  dir,
  EMIT,
  makeTool,
  useRunnerSandbox,
} from './runner-harness';

// Real code, but a test can declare the Python of this machine too old.
vi.mock('../src/runner/python-version', async (importOriginal) => {
  const real = await importOriginal<typeof python>();
  return { ...real, isPythonTooOld: vi.fn(real.isPythonTooOld) };
});

const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
const hasPython = spawnSync(PYTHON, ['--version']).status === 0;

useRunnerSandbox();

async function runPython(
  script: string,
  command?: string,
  runtime: ToolRuntime = 'python'
) {
  const tool = makeTool(script);
  tool.manifest.runtime = runtime;
  const events: ToolEvent[] = [];
  const runner = new ProcessRunner(
    command ? { [runtime]: command } : undefined
  );
  for await (const event of runner.run(tool, context, {})) events.push(event);
  return events;
}
const lastError = (events: ToolEvent[]) =>
  (events.at(-1) as ErrorEvent).payload;

/**
 * A command that answers `--version` with `version` and runs everything else with
 * Node.js, so the "Python tool" of the test is a script for node. It records how it
 * was called.
 */
function fakePython(version: string): string {
  const file = path.join(dir, 'fake-python');
  fs.writeFileSync(
    file,
    `#!/bin/sh\necho "$1" >> "${dir}/calls"\n` +
      `[ "$1" = --version ] && { ${version}; exit; }\n` +
      `exec "${process.execPath}" "$@"\n`,
    { mode: 0o755 }
  );
  return file;
}
const versionChecks = () =>
  fs
    .readFileSync(path.join(dir, 'calls'), 'utf-8')
    .split('\n')
    .filter((line) => line === '--version').length;

// A script without an extension is no program on Windows. The tests with the real
// Python below run there too.
describe.skipIf(process.platform === 'win32')('a Python tool', () => {
  it.each([
    ['3.10', 'echo Python 3.10.12', '3.10.12'],
    ['2.7, which answers on stderr', 'echo Python 2.7.18 >&2', '2.7.18'],
  ])('that crashes on %s blames the Python', async (_n, answer, version) => {
    const command = fakePython(answer);
    const error = lastError(await runPython('process.exit(1)', command));
    expect(error).toMatchObject({ code: 'TOOL_CRASH', recoverable: true });
    expect(error.message).toContain(python.describeOldPython(command, version));
    expect(error.message).toContain('code 1');
  });

  it('that crashes after its result does too, once', async () => {
    const script = `${EMIT} emit('result', {}); process.exit(3);`;
    const events = await runPython(script, fakePython('echo Python 3.10.12'));
    expect(events.map((e) => e.type)).toEqual(['result', 'error']);
    expect(lastError(events)).toMatchObject({ recoverable: true });
    expect(versionChecks()).toBe(1);
  });

  it.each([
    ['3.11', 'echo Python 3.11.0'],
    ['one that does not say its version', 'echo hello; exit 7'],
  ])('that crashes on %s is a bug', async (_name, answer) => {
    const events = await runPython('process.exit(1)', fakePython(answer));
    expect(lastError(events)).toMatchObject({
      code: 'TOOL_CRASH',
      recoverable: false,
      message: expect.not.stringContaining('3.11'),
    });
  });

  it.each([
    ['works', `emit('result', {});`],
    [
      'reports its own failure',
      `emit('error', { message: 'no', code: 'NOPE', recoverable: true }); process.exitCode = 1;`,
    ],
  ])('that %s on 3.10 is left alone, and never asked', async (_n, script) => {
    const command = fakePython('echo Python 3.10.12');
    const events = await runPython(`${EMIT} ${script}`, command);
    expect(events).toHaveLength(1);
    expect(versionChecks()).toBe(0);
  });

  it('that is killed on 3.10 does not blame the Python', async () => {
    const script = `process.kill(process.pid, 'SIGKILL'); setInterval(() => {}, 99);`;
    const events = await runPython(script, fakePython('echo Python 3.10.12'));
    expect(lastError(events)).toMatchObject({
      message: expect.stringContaining('SIGKILL'),
      recoverable: false,
    });
    expect(versionChecks()).toBe(0);
  });

  it('is the only one whose command is asked for a version', async () => {
    const command = fakePython('echo Python 3.10.12');
    const events = await runPython('process.exit(1)', command, 'node');
    expect(lastError(events)).toMatchObject({ recoverable: false });
    expect(versionChecks()).toBe(0);
  });

  it('does not wait for a command that never says its version', async () => {
    // Ends by itself, should nobody end it.
    const command = fakePython('exec sleep 20');
    expect(await python.askPythonVersion(command, 200)).toBeUndefined();
  });
});

describe.skipIf(!hasPython)('the real Python', () => {
  const CRASH = 'from datetime import NO_SUCH_NAME\n';

  it('is not blamed for a bug of the tool', async () => {
    expect(lastError(await runPython(CRASH))).toMatchObject({
      code: 'TOOL_CRASH',
      recoverable: false,
      message: expect.not.stringContaining('runtimes.python'),
    });
  });

  it('is blamed when it is too old', async () => {
    vi.mocked(python.isPythonTooOld).mockReturnValueOnce(true);
    const error = lastError(await runPython(CRASH));
    expect(error).toMatchObject({ code: 'TOOL_CRASH', recoverable: true });
    expect(error.message).toMatch(/"python3?" is Python 3\.\d+\.\d+/);
  });
});
