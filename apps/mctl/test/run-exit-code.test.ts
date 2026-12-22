import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runRun } from '../src/commands/run';

/**
 * `mctl run` is called by scripts, macros and the chrome-bridge host. Its exit
 * code is the only thing most of them look at, so every way a run can end has
 * to map to the right one.
 *
 * HOME points at a sandbox and M_CONTROL_TOOLS_ROOT at throwaway tools, so the
 * tests never read the machine's own config.
 */

const TOOL_ID = 'probe';

let sandbox: string;

function writeConfig(config: Record<string, unknown> = {}): void {
  const dir = path.join(sandbox, '.m-control');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'config.json'),
    JSON.stringify({ configVersion: 1, tools: {}, ...config })
  );
}

/** A node tool whose body can call `emit(type, payload)`. */
function writeTool(body: string): void {
  const dir = path.join(sandbox, 'tools', 'test', TOOL_ID);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'manifest.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: TOOL_ID,
      version: '0.1.0',
      name: 'Probe',
      description: 'Ends the way the test tells it to',
      runtime: 'node',
      entry: 'index.js',
    })
  );
  fs.writeFileSync(
    path.join(dir, 'index.js'),
    `const emit = (type, payload) => process.stdout.write(
       JSON.stringify({ type, ts: new Date().toISOString(), toolId: '${TOOL_ID}', payload }) + '\\n'
     );
     process.stdin.resume();
     process.stdin.on('end', () => {
       emit('started', { meta: {} });
       ${body}
     });`
  );
}

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-run-'));
  vi.stubEnv('HOME', sandbox);
  vi.stubEnv('USERPROFILE', sandbox);
  vi.stubEnv('M_CONTROL_TOOLS_ROOT', path.join(sandbox, 'tools'));
  // Keep the command's own output out of the test report.
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  writeConfig();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe('mctl run exit code', () => {
  it('is 0 when the tool succeeds', async () => {
    writeTool(`emit('result', { ok: true });`);
    expect(await runRun([TOOL_ID, '--json'])).toBe(0);
  });

  it('stays 0 when the tool only logged a problem and still succeeded', async () => {
    writeTool(
      `emit('log', { level: 'error', message: 'one item failed' });
       emit('result', { failed: 1 });`
    );
    expect(await runRun([TOOL_ID, '--json'])).toBe(0);
  });

  it('is 1 when the tool reports an expected failure', async () => {
    writeTool(
      `emit('error', { message: 'no token', code: 'CONFIG_MISSING', recoverable: true });
       process.exitCode = 1;`
    );
    expect(await runRun([TOOL_ID, '--json'])).toBe(1);
  });

  it('is 1 after an error event even if the tool wrongly exits 0', async () => {
    writeTool(
      `emit('error', { message: 'no token', code: 'CONFIG_MISSING', recoverable: true });`
    );
    expect(await runRun([TOOL_ID, '--json'])).toBe(1);
  });

  it('is 2 when the tool crashes', async () => {
    writeTool(`process.exit(3);`);
    expect(await runRun([TOOL_ID, '--json'])).toBe(2);
  });

  it('is 2 when the tool reports an error and then crashes', async () => {
    writeTool(
      `emit('error', { message: 'bug', code: 'UNHANDLED_ERROR', recoverable: false });
       process.exitCode = 2;`
    );
    expect(await runRun([TOOL_ID, '--json'])).toBe(2);
  });

  it('is 2 when an uncaught exception ends the tool with exit 1 and no error event', async () => {
    writeTool(`throw new Error('nobody caught me');`);
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    expect(await runRun([TOOL_ID, '--json'])).toBe(2);
    stderr.mockRestore();
  });

  it('is 2 when a guardrail stops the tool', async () => {
    writeConfig({ timeouts: { tools: { [TOOL_ID]: 500 } } });
    writeTool(`setTimeout(() => {}, 60000);`);
    expect(await runRun([TOOL_ID, '--json'])).toBe(2);
  }, 15_000);

  it('is 1 when mctl cannot start the run at all', async () => {
    expect(await runRun([])).toBe(1);
    expect(await runRun(['no-such-tool'])).toBe(1);
    fs.rmSync(path.join(sandbox, '.m-control'), { recursive: true });
    expect(await runRun([TOOL_ID])).toBe(1);
  });
});
