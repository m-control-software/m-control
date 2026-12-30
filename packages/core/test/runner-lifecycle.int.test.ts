import { ChildProcess, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import {
  ResolvedTool,
  RunnerDiagnostic,
  RunnerOptions,
  ToolEvent,
} from '../src/types';
import {
  breakTreeKill,
  captureStderr,
  dir,
  EMIT,
  HUGE_INPUT,
  isAlive,
  makeTool,
  readPid,
  run,
  sleep,
  start,
  useRunnerSandbox,
  waitFor,
  writePid,
} from './runner-harness';

useRunnerSandbox();

/** `started`, `RUNNER_TIMEOUT`, …: an error event by its code, others by type. */
function names(events: ToolEvent[]): string[] {
  return events.map((e) =>
    e.type === 'error' ? (e.payload.code ?? 'error') : e.type
  );
}

/** Collects the runner's own warnings of a run. */
function warnings(): {
  list: string[];
  onDiagnostic: (d: RunnerDiagnostic) => void;
} {
  const list: string[] = [];
  return {
    list,
    onDiagnostic: (d) => {
      if (d.kind === 'runner') list.push(d.message);
    },
  };
}

/**
 * Script lines that start a child which holds the tool's stdout and stderr
 * open for `ms`. Detached, because on Windows a child of a node process
 * otherwise ends with it.
 */
function holdOutputOpen(ms: number): string {
  return `
    const child = require('child_process').spawn(
      process.execPath, ['-e', 'setTimeout(() => {}, ${ms})'],
      { stdio: ['ignore', 'inherit', 'inherit'], detached: true, windowsHide: true });
    child.unref();
    ${writePid('child', 'child.pid')}
  `;
}

const STILL_OPEN = /still holds its output open/;

/** An event line of a tool script, without its line break. */
function line(type: ToolEvent['type'], payload: unknown = {}): string {
  return JSON.stringify({ type, ts: 'now', toolId: 'test-tool', payload });
}

/**
 * Lets the child of the tool write `text` to the tool's stdout after the runner
 * has seen the exit, and before the runner does anything else: the order that a
 * full pipe produces only sometimes. Returns the script lines that start the
 * child; the tool must exit by itself after them.
 */
function writeAfterExit(text: string): string {
  const go = path.join(dir, 'go');
  const written = path.join(dir, 'written');
  const emit = ChildProcess.prototype.emit;
  vi.spyOn(ChildProcess.prototype, 'emit').mockImplementation(function (
    this: ChildProcess,
    ...args: unknown[]
  ) {
    const handled = Reflect.apply(emit, this, args) as boolean;
    if (args[0] === 'exit' && this.spawnfile === process.execPath) {
      fs.writeFileSync(go, '');
      const deadline = Date.now() + 10_000;
      while (!fs.existsSync(written) && Date.now() < deadline) block(5);
    }
    return handled;
  });
  const child = `
    const fs = require('fs');
    const timer = setInterval(() => {
      if (!fs.existsSync(${JSON.stringify(go)})) return;
      clearInterval(timer);
      fs.writeSync(1, ${JSON.stringify(text)});
      fs.writeFileSync(${JSON.stringify(written)}, '');
    }, 5);
    setTimeout(() => {}, 20000);`;
  return `
    const child = require('child_process').spawn(
      process.execPath, ['-e', ${JSON.stringify(child)}],
      { stdio: ['ignore', 'inherit', 'inherit'], detached: true, windowsHide: true });
    child.unref();
    ${writePid('child', 'child.pid')}
  `;
}

/**
 * Resolves when the runner has seen the exit of this tool. Call it before the start. Only of this
 * one: on Windows, what an earlier test has stopped can end in the middle of the next.
 */
function exitOf({ entryPath }: ResolvedTool): Promise<void> {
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

/** Blocks this process, event loop included. */
function block(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

describe('a tool that does not read its input', () => {
  const cases: Array<{ name: string; script: string; events: string[] }> = [
    {
      name: 'exits without a word',
      script: `process.exit(0);`,
      events: [],
    },
    {
      name: 'reports its own failure and exits',
      script: `
        ${EMIT}
        emit('started', {});
        emit('error', { message: 'no', code: 'NOPE', recoverable: true });
        process.exit(1);
      `,
      events: ['started', 'NOPE'],
    },
    {
      name: 'crashes',
      script: `process.exit(3);`,
      events: ['TOOL_CRASH'],
    },
    {
      name: 'closes its input and goes on',
      script: `
        ${EMIT}
        fs.closeSync(0);
        emit('started', {});
        setTimeout(() => { emit('result', {}); process.exit(0); }, 500);
      `,
      events: ['started', 'result'],
    },
  ];

  it.each(cases)(
    'keeps the run and the process alive when it $name',
    async ({ script, events }) => {
      const uncaught = vi.fn();
      process.on('uncaughtException', uncaught);
      try {
        const seen = warnings();
        expect(names(await run(makeTool(script), seen, HUGE_INPUT))).toEqual(
          events
        );
        await sleep(50);
        expect(seen.list).toEqual([
          expect.stringMatching(/^stdin write error: ./),
        ]);
        expect(uncaught).not.toHaveBeenCalled();
      } finally {
        process.off('uncaughtException', uncaught);
      }
    }
  );
});

describe('stdout decoding', () => {
  it('joins a UTF-8 character split across two chunks', async () => {
    const events = await run(
      makeTool(`
        const fs = require('fs');
        const line = Buffer.from(JSON.stringify({ type: 'result', ts: 'now',
          toolId: 'test-tool', payload: 'zażółć € 🎉' }) + '\\n');
        let at = 0;
        const timer = setInterval(() => {
          fs.writeSync(1, line.subarray(at, ++at));
          if (at === line.length) clearInterval(timer);
        }, 2);
      `)
    );
    expect(events.map((e) => e.payload)).toEqual(['zażółć € 🎉']);
  });

  it('counts bytes, not characters, for maxOutputBytes', async () => {
    const script = `${EMIT} emit('result', '€'.repeat(1_000)); setTimeout(() => {}, 300);`;
    const limit = (maxOutputBytes: number): Promise<ToolEvent[]> =>
      run(makeTool(script), { maxOutputBytes, onDiagnostic: () => {} });
    expect(names(await limit(2_000))).toEqual(['RUNNER_MAX_OUTPUT_BYTES']);
    expect(names(await limit(4_000))).toEqual(['result']);
  });
});

describe('a consumer that leaves the stream', () => {
  /** Hangs, with a child that hangs too. */
  const hanging = (): string => `
    ${EMIT}
    const child = require('child_process').spawn(
      process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
    ${writePid('child', 'child.pid')}
    ${writePid('tool')}
    emit('started', {});
    setTimeout(() => {}, 60000);
  `;

  const leave: Array<{
    name: string;
    consume: (events: AsyncIterable<ToolEvent>) => Promise<void>;
  }> = [
    {
      name: 'break',
      consume: async (events) => {
        for await (const event of events) {
          expect(event.type).toBe('started');
          break;
        }
      },
    },
    {
      name: 'return',
      consume: async (events) => {
        for await (const event of events) {
          expect(event.type).toBe('started');
          return;
        }
      },
    },
    {
      name: 'a throw',
      consume: async (events) => {
        const loop = async (): Promise<void> => {
          for await (const event of events) {
            throw new Error(`consumer bug after ${event.type}`);
          }
        };
        await expect(loop()).rejects.toThrow('consumer bug after started');
      },
    },
  ];

  it.each(leave)(
    'stops the tool and its children on $name',
    async ({ consume }) => {
      const seen = warnings();
      await consume(start(makeTool(hanging()), seen));

      const pids = [readPid('tool'), readPid('child')];
      await waitFor(() => !pids.some(isAlive));
      expect(pids.filter(isAlive)).toEqual([]);
      expect(seen.list).toEqual([]);
    },
    15_000
  );

  it('kills nothing when the tool has already exited', async () => {
    const kill = vi.spyOn(ChildProcess.prototype, 'kill');
    breakTreeKill(); // a tree kill would now leave a warning
    const seen = warnings();
    const tool = makeTool(`
      ${EMIT}
      ${holdOutputOpen(20_000)}
      emit('started', {});
      process.exit(0);
    `);
    // What counts is that the runner has seen the exit. The system calls a process gone before it
    // tells the one that started it, on a busy Windows machine more than 100 ms before.
    const exit = exitOf(tool);
    for await (const event of start(tool, seen)) {
      expect(event.type).toBe('started');
      await exit;
      break;
    }
    await sleep(1_500);
    expect(isAlive(readPid('child'))).toBe(true);
    expect(kill).not.toHaveBeenCalled();
    expect(seen.list.filter((m) => !STILL_OPEN.test(m))).toEqual([]);
  }, 15_000);
});

describe('a child that keeps the output open', () => {
  const HOLD_MS = 20_000;
  /** Far below HOLD_MS, far above what a slow CI machine needs. */
  const SOON_MS = 8_000;

  const exits: Array<{ name: string; end: string; events: string[] }> = [
    {
      name: 'a result',
      end: `emit('result', {}); process.exit(0);`,
      events: ['started', 'result'],
    },
    {
      name: 'its own error',
      end: `emit('error', { message: 'no', code: 'NOPE', recoverable: true }); process.exit(1);`,
      events: ['started', 'NOPE'],
    },
    {
      name: 'a crash',
      end: `process.exit(3);`,
      events: ['started', 'TOOL_CRASH'],
    },
    {
      name: 'a last event without a line break',
      end: `
        fs.writeSync(1, JSON.stringify({ type: 'result', ts: 'now', toolId: 'test-tool', payload: {} }));
        process.exit(0);`,
      events: ['started', 'result'],
    },
  ];

  it.each(exits)(
    'does not hold up a run that ended with $name',
    async ({ end, events }) => {
      const seen = warnings();
      const startedAt = Date.now();
      const got = await run(
        makeTool(
          `${EMIT} ${holdOutputOpen(HOLD_MS)} emit('started', {}); ${end}`
        ),
        { timeoutMs: 5_000, ...seen }
      );

      expect(names(got)).toEqual(events);
      expect(Date.now() - startedAt).toBeLessThan(SOON_MS);
      expect(seen.list).toEqual([expect.stringMatching(STILL_OPEN)]);
      expect(isAlive(readPid('child'))).toBe(true); // it may outlive the tool
    },
    30_000
  );

  it('does not turn into a timeout that passes after the exit', async () => {
    // The clock of the runner stands still until the exit has arrived. On the real one, the exit
    // had 300 ms to arrive before the timeout. A busy Windows machine needs that long: the
    // timeout was then right, and the test was not.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const timeoutMs = 300; // less than what the runner waits for the output
      const tool = makeTool(
        `${EMIT} ${holdOutputOpen(HOLD_MS)} emit('started', {}); process.exit(0);`
      );
      const exit = exitOf(tool);
      const got: ToolEvent[] = [];
      let isOver = false;
      const seen = warnings();
      const consumer = (async () => {
        for await (const event of start(tool, { timeoutMs, ...seen }))
          got.push(event);
        isOver = true;
      })();
      await exit;
      while (got.length === 0) await new Promise(setImmediate);
      vi.advanceTimersByTime(timeoutMs);
      // The runner looks at the I/O that waits before it believes a timer.
      for (let i = 0; i < 3; i++) await new Promise(setImmediate);
      expect(isOver).toBe(false);
      vi.advanceTimersByTime(1_000);
      await consumer;
      // Without an outcome of the tool, a timeout would be an event.
      expect(names(got)).toEqual(['started']);
      expect(seen.list).toEqual([expect.stringMatching(STILL_OPEN)]);
    } finally {
      vi.useRealTimers();
    }
  }, 15_000);

  it('does not hold up a run whose guardrail could not stop it', async () => {
    breakTreeKill(); // stops the tool only
    const startedAt = Date.now();
    const seen = warnings();
    const got = await run(
      makeTool(`
        ${EMIT} ${holdOutputOpen(HOLD_MS)}
        emit('started', {});
        setTimeout(() => {}, 60000);
      `),
      { timeoutMs: 1_500, ...seen }
    );
    expect(names(got)).toEqual(['started', 'RUNNER_TIMEOUT']);
    expect(Date.now() - startedAt).toBeLessThan(SOON_MS);
    expect(seen.list.at(-1)).toMatch(STILL_OPEN);
  }, 30_000);

  it('ends in time when the tool itself cannot be stopped', async () => {
    breakTreeKill();
    // What node does when the OS refuses: an 'error' event, and no kill.
    vi.spyOn(ChildProcess.prototype, 'kill').mockImplementation(function (
      this: ChildProcess
    ) {
      this.emit('error', new Error('kill EPERM'));
      return false;
    });
    const startedAt = Date.now();
    const seen = warnings();
    const got = await run(
      makeTool(`
        ${EMIT} ${writePid('tool')}
        emit('started', {});
        setTimeout(() => {}, 60000);
      `),
      { timeoutMs: 1_500, ...seen }
    );
    expect(names(got)).toEqual(['started', 'RUNNER_TIMEOUT']);
    expect(Date.now() - startedAt).toBeLessThan(SOON_MS);
    expect(isAlive(readPid('tool'))).toBe(true);
    expect(seen.list).toEqual([
      expect.stringMatching(/^could not stop the tool's child processes/),
      expect.stringMatching(/^could not stop the tool: kill EPERM/),
      expect.stringMatching(/may still be running/),
    ]);
  }, 30_000);
});

describe('a run that is over does not keep the caller alive', () => {
  // In a process of its own, because only its natural end shows that no pipe,
  // timer or process handle was left behind.
  const BUDGET_MS = 25_000;

  /** Runs `consumer` (it sees `events`) and returns how long node took to end. */
  function timeCaller(tool: string, consumer: string): number {
    const { entryPath } = makeTool(tool);
    const runner = path.join(compileCore(), 'runner', 'process-runner.js');
    const caller = path.join(dir, 'caller.js');
    fs.writeFileSync(
      caller,
      `
      const { ProcessRunner } = require(${JSON.stringify(runner)});
      const events = new ProcessRunner().run(
        { manifest: { id: 'test-tool', runtime: 'node' }, entryPath: ${JSON.stringify(entryPath)} },
        { toolId: 'test-tool', config: {}, workspaceRoot: '/' }, {},
        { timeoutMs: ${BUDGET_MS}, onDiagnostic: () => {} });
      (async () => { ${consumer} })();
      `
    );
    const startedAt = Date.now();
    const { status, stderr } = spawnSync(process.execPath, [caller], {
      encoding: 'utf-8',
      timeout: BUDGET_MS,
    });
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    return Date.now() - startedAt;
  }

  /** Core's sources as plain CommonJS files in the sandbox. */
  function compileCore(): string {
    const from = path.resolve(__dirname, '../src');
    const to = path.join(dir, 'core');
    for (const file of fs.readdirSync(from, { recursive: true }) as string[]) {
      if (!file.endsWith('.ts')) continue;
      const target = path.join(to, file.replace(/\.ts$/, '.js'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const { outputText } = ts.transpileModule(
        fs.readFileSync(path.join(from, file), 'utf-8'),
        {
          compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
          },
        }
      );
      fs.writeFileSync(target, outputText);
    }
    return to;
  }

  it('after a child kept the output open', () => {
    const tool = `${EMIT} ${holdOutputOpen(20_000)} emit('result', {}); process.exit(0);`;
    expect(timeCaller(tool, `for await (const e of events);`)).toBeLessThan(
      10_000
    );
  }, 30_000);

  it('after the consumer left', () => {
    const tool = `${EMIT} emit('started', {}); setTimeout(() => {}, 20000);`;
    expect(
      timeCaller(tool, `for await (const e of events) break;`)
    ).toBeLessThan(10_000);
  }, 30_000);

  it('after a tool that could not be stopped', () => {
    // Reads its request, as the protocol demands: on Windows an unread one holds
    // the caller whatever the runner does (see endAfter in process-runner.ts).
    const tool = `${EMIT} ${writePid('tool')} fs.readFileSync(0); emit('started', {}); setTimeout(() => {}, 20000);`;
    // Checked while the caller ends, not later: on Windows a child that is not
    // detached ends together with the node process that started it.
    const pidFile = JSON.stringify(path.join(dir, 'tool.pid'));
    const survivor = `
      process.env.PATH = '';
      require('child_process').ChildProcess.prototype.kill = () => false;
      process.on('exit', () => {
        process.kill(Number(require('fs').readFileSync(${pidFile}, 'utf-8')), 0);
      });`;
    expect(
      timeCaller(tool, `${survivor} for await (const e of events) break;`)
    ).toBeLessThan(10_000);
  }, 30_000);
});

describe('the last events of a tool that exits right after writing them', () => {
  const payload = '€'.repeat(400_000);
  const script = `
    ${EMIT}
    emit('started', {});
    emit('result', '€'.repeat(400_000));
    process.exit(0);
  `;

  it('arrive whole', async () => {
    const seen = warnings();
    const events = await run(makeTool(script), seen);
    expect(names(events)).toEqual(['started', 'result']);
    expect(events[1].payload === payload).toBe(true);
    expect(seen.list).toEqual([]);
  });

  it('arrive whole while a child keeps the output open', async () => {
    const events = await run(
      makeTool(`${holdOutputOpen(10_000)} ${script}`),
      warnings()
    );
    expect(names(events)).toEqual(['started', 'result']);
    expect(events[1].payload === payload).toBe(true);
  }, 15_000);

  it('are not replaced by a timeout when the consumer blocked the process', async () => {
    // The tool is done long before its budget; this process only looks late.
    const events: ToolEvent[] = [];
    for await (const event of start(
      makeTool(`
        ${EMIT}
        emit('started', {});
        setTimeout(() => { emit('result', {}); process.exit(0); }, 200);
      `),
      { timeoutMs: 1_500, ...warnings() }
    )) {
      events.push(event);
      if (event.type === 'started') {
        block(2_500);
      }
    }
    expect(names(events)).toEqual(['started', 'result']);
  }, 15_000);
});

describe('one outcome per run', () => {
  const stopped: Array<{
    name: string;
    script: string;
    options: RunnerOptions;
    events: string[];
    warning: RegExp;
  }> = [
    {
      name: 'timeoutMs after a result',
      script: `emit('result', {});`,
      options: { timeoutMs: 1_500 },
      events: ['started', 'result'],
      warning: /exceeded timeout of 1500ms/,
    },
    {
      name: 'timeoutMs after an error',
      script: `emit('error', { message: 'no', code: 'NOPE', recoverable: true });`,
      options: { timeoutMs: 1_500 },
      events: ['started', 'NOPE'],
      warning: /exceeded timeout of 1500ms/,
    },
    {
      name: 'maxEvents after a result',
      script: `emit('result', {}); emit('log', {});`,
      options: { maxEvents: 2 },
      events: ['started', 'result'],
      warning: /exceeded maxEvents limit/,
    },
    {
      name: 'maxOutputBytes after a result',
      script: `emit('result', {}); setTimeout(() => emit('log', 'x'.repeat(5_000)), 200);`,
      options: { maxOutputBytes: 4_000 },
      events: ['started', 'result'],
      warning: /exceeded maxOutputBytes limit/,
    },
  ];

  it.each(stopped)(
    'stops the tool, but only warns, on $name',
    async ({ script, options, events, warning }) => {
      const seen = warnings();
      const got = await run(
        makeTool(`
          ${EMIT} ${writePid('tool')}
          emit('started', {});
          ${script}
          setTimeout(() => {}, 60000);
        `),
        { ...options, ...seen }
      );
      expect(names(got)).toEqual(events);
      expect(seen.list).toEqual([expect.stringMatching(warning)]);
      expect(isAlive(readPid('tool'))).toBe(false);
    },
    15_000
  );

  it('ignores a half-written event when a guardrail stops the tool', async () => {
    const events = await run(
      makeTool(`
        const fs = require('fs');
        fs.writeSync(1, JSON.stringify({ type: 'result', ts: 'now', toolId: 'test-tool', payload: {} }));
        setTimeout(() => {}, 60000);
      `),
      { timeoutMs: 1_500, ...warnings() }
    );
    expect(names(events)).toEqual(['RUNNER_TIMEOUT']);
  }, 15_000);

  it('still reports a tool that crashes after its result', async () => {
    const events = await run(
      makeTool(
        `${EMIT} emit('started', {}); emit('result', {}); process.exit(3);`
      )
    );
    expect(names(events)).toEqual(['started', 'result', 'TOOL_CRASH']);
  });

  it('applies maxEvents to a last event without a line break', async () => {
    captureStderr();
    const events = await run(
      makeTool(`
        ${EMIT}
        emit('started', {});
        fs.writeSync(1, JSON.stringify({ type: 'result', ts: 'now', toolId: 'test-tool', payload: {} }));
      `),
      { maxEvents: 1 }
    );
    expect(names(events)).toEqual(['started', 'RUNNER_MAX_EVENTS']);
  });
});

describe('a guardrail and the exit code of the tool', () => {
  /** `started` counts too, so the first event after the script's own is over. */
  const cases: Array<{
    name: string;
    script: string;
    exitCode: number;
    options: RunnerOptions;
    events: string[];
    message: RegExp;
  }> = [
    {
      name: 'a crash after a result',
      script: `emit('result', {});`,
      exitCode: 3,
      options: { maxEvents: 2 },
      events: ['started', 'result', 'TOOL_CRASH'],
      message: /^Tool crashed with exit code 3$/,
    },
    {
      name: 'a crash after its own error',
      script: `emit('error', { message: 'no', code: 'NOPE', recoverable: true });`,
      exitCode: 3,
      options: { maxEvents: 2 },
      events: ['started', 'NOPE', 'TOOL_CRASH'],
      message: /^Tool crashed with exit code 3$/,
    },
    {
      // The error that explains exit 1 may be in the part that was not read.
      name: 'exit 1 after a result',
      script: `emit('result', {});`,
      exitCode: 1,
      options: { maxEvents: 2 },
      events: ['started', 'result', 'TOOL_CRASH'],
      message: /^Tool exited with code 1, .* not read/,
    },
    {
      name: 'exit 1 after its own error',
      script: `emit('error', { message: 'no', code: 'NOPE', recoverable: true });`,
      exitCode: 1,
      options: { maxEvents: 2 },
      events: ['started', 'NOPE'],
      message: /^no$/,
    },
    {
      name: 'a crash without an outcome',
      script: ``,
      exitCode: 3,
      options: { maxEvents: 1 },
      events: ['started', 'RUNNER_MAX_EVENTS'],
      message: /maxEvents/,
    },
    {
      name: 'a crash after a result, over maxOutputBytes',
      script: `emit('result', {});`,
      exitCode: 3,
      options: { maxOutputBytes: 300 },
      events: ['started', 'result', 'TOOL_CRASH'],
      message: /^Tool crashed with exit code 3$/,
    },
  ];
  const extra = line('log', { level: 'info', message: 'x'.repeat(300) });

  it.each(cases)(
    'keeps $name when the tool had exited before',
    async ({ script, exitCode, options, events, message }) => {
      const seen = warnings();
      const got = await run(
        makeTool(`
          ${EMIT} ${writeAfterExit(extra + '\n')}
          emit('started', {});
          ${script}
          process.exit(${exitCode});
        `),
        { ...options, ...seen }
      );
      expect(names(got)).toEqual(events);
      const last = got.at(-1)!;
      expect(last.type === 'error' && last.payload.message).toMatch(message);
      expect(isAlive(readPid('child'))).toBe(true); // nothing was killed
      // Shows that the guardrail was hit, unless its error event already does.
      if (!events.includes('RUNNER_MAX_EVENTS')) {
        expect(seen.list[0]).toMatch(/limit .* had already exited/);
      }
    },
    20_000
  );

  it('keeps a crash when the last line of the output hits the guardrail', async () => {
    // Without a line break, that line is only read when the run ends.
    const seen = warnings();
    const got = await run(
      makeTool(`
        ${EMIT} ${holdOutputOpen(20_000)}
        emit('started', {});
        emit('result', {});
        fs.writeSync(1, ${JSON.stringify(extra)});
        process.exit(3);
      `),
      { maxEvents: 2, ...seen }
    );
    expect(names(got)).toEqual(['started', 'result', 'TOOL_CRASH']);
    expect(seen.list).toEqual([
      expect.stringMatching(STILL_OPEN),
      expect.stringMatching(/maxEvents limit .* had already exited/),
    ]);
  }, 15_000);

  it('does not take an exit that the runner caused for a crash', async () => {
    const seen = warnings();
    const got = await run(
      makeTool(`
        ${EMIT} ${writePid('tool')}
        process.on('SIGTERM', () => process.exit(3)); // Windows: just ends, with 1
        emit('started', {});
        emit('result', {});
        emit('log', {});
        setTimeout(() => {}, 60000);
      `),
      { maxEvents: 2, ...seen }
    );
    expect(names(got)).toEqual(['started', 'result']);
    expect(seen.list).toEqual([
      expect.stringMatching(/maxEvents limit .* The tool was stopped/),
    ]);
    expect(isAlive(readPid('tool'))).toBe(false);
  }, 15_000);
});
