import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, vi } from 'vitest';
import { ProcessRunner } from '../src/runner/process-runner';
import {
  ResolvedTool,
  RunContext,
  RunnerOptions,
  ToolEvent,
  ToolInput,
} from '../src/types';

/** Shared by the test files that run throwaway node tools through the runner. */

export const context: RunContext = {
  toolId: 'test-tool',
  config: {},
  workspaceRoot: '/workspace',
};

/** Defines `emit(type, payload)` in a tool script. */
export const EMIT = `
  const fs = require('fs');
  const emit = (type, payload) => fs.writeSync(1, JSON.stringify(
    { type, ts: new Date().toISOString(), toolId: 'test-tool', payload }) + '\\n');
`;

/** Bigger than any OS pipe buffer, so the write cannot finish unread. */
export const HUGE_INPUT: ToolInput = { filler: 'x'.repeat(5_000_000) };

/** The current test's own directory; set and removed around every test. */
export let dir: string;

/** Call once at the top of a test file. */
export function useRunnerSandbox(): void {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-runner-'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    // Whatever a test let survive on purpose must not outlive the test.
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.pid')) continue;
      try {
        process.kill(readPid(file.slice(0, -'.pid'.length)), 'SIGKILL');
      } catch {
        // already gone
      }
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
}

export function makeTool(script: string, id = 'test-tool'): ResolvedTool {
  const entryPath = path.join(dir, `${id}.js`);
  fs.writeFileSync(entryPath, script);
  return {
    manifest: {
      manifestVersion: 1,
      id,
      version: '0.1.0',
      name: id,
      description: 'test tool',
      runtime: 'node',
      entry: `${id}.js`,
    },
    dir,
    entryPath,
  };
}

export function start(
  tool: ResolvedTool,
  options?: RunnerOptions,
  input: ToolInput = {}
): AsyncIterable<ToolEvent> {
  return new ProcessRunner().run(tool, context, input, options);
}

export async function run(
  tool: ResolvedTool,
  options?: RunnerOptions,
  input?: ToolInput
): Promise<ToolEvent[]> {
  const out: ToolEvent[] = [];
  for await (const e of start(tool, options, input)) out.push(e);
  return out;
}

/** Everything written to process.stderr, as bytes, without printing it. */
export function captureStderr(): () => Buffer {
  const chunks: Buffer[] = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    chunks.push(Buffer.from(chunk as Uint8Array));
    return true;
  });
  return () => Buffer.concat(chunks);
}

/** Makes `ps` and `taskkill` unfindable. Tools run by absolute path. */
export function breakTreeKill(): void {
  const empty = path.join(dir, 'empty-path');
  fs.mkdirSync(empty);
  vi.stubEnv('PATH', empty);
}

/** Script line that records a process id for `readPid`. */
export function writePid(name: string, expression = 'process.pid'): string {
  const file = JSON.stringify(path.join(dir, `${name}.pid`));
  return `require('fs').writeFileSync(${file}, String(${expression}));`;
}

export function readPid(name: string): number {
  return Number(fs.readFileSync(path.join(dir, `${name}.pid`), 'utf-8'));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function waitFor(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!condition() && Date.now() < deadline) await sleep(25);
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
