import { ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, onTestFinished, vi } from 'vitest';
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
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    // Also ends what a test let survive on purpose, see stayAlive().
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

/**
 * Like run(), for a guardrail that is hit after the first `count` events of the tool. When they are here, the
 * clock of the runner goes on to the timeout, and onCue() lets the tool go on. Until then it stands still, so a
 * slow machine cannot be late for either.
 */
export async function runOnCue(
  tool: ResolvedTool,
  options: RunnerOptions,
  count: number
): Promise<ToolEvent[]> {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const out: ToolEvent[] = [];
    for await (const e of start(tool, options)) {
      out.push(e);
      if (out.length !== count) continue;
      fs.writeFileSync(path.join(dir, 'cue'), '');
      vi.advanceTimersByTime(options.timeoutMs ?? 0);
    }
    return out;
  } finally {
    vi.useRealTimers();
  }
}

/** Script lines for a tool that does `script` when runOnCue() says so. */
export function onCue(script: string): string {
  return `
    const cue = setInterval(() => {
      if (!fs.existsSync(require('path').join(__dirname, 'cue'))) return;
      clearInterval(cue);
      ${script}
    }, 5);
  `;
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

/**
 * Script lines that keep a process alive for `ms`, or until the test is over and its directory gone. So no
 * test has to end one by its PID, which can be that of somebody else by then.
 */
export function stayAlive(ms: number): string {
  return `
    setTimeout(() => process.exit(), ${ms});
    setInterval(() => require('fs').existsSync(${JSON.stringify(dir)}) || process.exit(), 100);
  `;
}

/**
 * Resolves when this process has seen the exit of this tool. Call it before the start. Only of this
 * one: on Windows, what an earlier test has stopped can end in the middle of the next. And not by its
 * PID, which Windows gives to another process at once.
 */
export function exitOf({ entryPath }: ResolvedTool): Promise<void> {
  const emit = ChildProcess.prototype.emit;
  return new Promise((resolve) => {
    vi.spyOn(ChildProcess.prototype, 'emit').mockImplementation(function (
      this: ChildProcess,
      ...args: unknown[]
    ) {
      const handled = Reflect.apply(emit, this, args) as boolean;
      if (args[0] === 'exit' && this.spawnargs.includes(entryPath)) resolve();
      return handled;
    });
  });
}

/**
 * For a tool whose child has to end with it: script lines that start the child and then do `script`, and when
 * it has ended. The child holds a connection to this test, and the system closes that with it. If nobody ends
 * the child, it ends with the test.
 */
export async function childOfTool(
  script: string
): Promise<{ script: string; ended: Promise<void> }> {
  const server = net.createServer();
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  );
  const { port } = server.address() as net.AddressInfo;
  const ended = new Promise<void>((resolve) =>
    server.once('connection', (socket) => {
      onTestFinished(() => void socket.destroy());
      socket.on('error', () => undefined); // Windows resets it
      socket.on('close', () => resolve());
      socket.resume();
    })
  );
  onTestFinished(() => void server.close());
  const child = `
    require('net').connect(${port}, '127.0.0.1', () => console.log('connected'))
      .on('error', () => undefined).on('close', () => process.exit());`;
  return {
    script: `
      require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}],
        { stdio: ['ignore', 'pipe', 'ignore'] }).stdout.once('data', () => { ${script} });
      setTimeout(() => {}, 60000);
    `,
    ended,
  };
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
