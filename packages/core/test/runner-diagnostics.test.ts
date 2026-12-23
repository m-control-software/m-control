import type * as ChildProcess from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessRunner } from '../src/runner/process-runner';
import {
  ResolvedTool,
  RunContext,
  RunnerDiagnostic,
  RunnerOptions,
  ToolEvent,
  ToolInput,
} from '../src/types';

// A failed stdin write also emits 'error' on the stream, which the runner does
// not listen for, so Vitest would report an uncaught EPIPE. The listener added
// here silences only that; the write callback under test still runs.
vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof ChildProcess>();
  const spawn = (
    command: string,
    args: string[],
    options: ChildProcess.SpawnOptions
  ): ChildProcess.ChildProcess => {
    const proc = actual.spawn(command, args, options);
    proc.stdin?.on('error', () => {});
    return proc;
  };
  return { ...actual, spawn, default: { ...actual, spawn } };
});

const context: RunContext = {
  toolId: 'diag-tool',
  config: {},
  workspaceRoot: '/workspace',
};

/** Defines `emit(type, payload)` in a tool script. */
const EMIT = `
  const fs = require('fs');
  const emit = (type, payload) => fs.writeSync(1, JSON.stringify(
    { type, ts: new Date().toISOString(), toolId: 'diag-tool', payload }) + '\\n');
`;

/** Bigger than any OS pipe buffer, so the write cannot finish unread. */
const HUGE_INPUT: ToolInput = { filler: 'x'.repeat(5_000_000) };

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-diag-'));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

function makeTool(script: string, id = 'diag-tool'): ResolvedTool {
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

async function run(
  tool: ResolvedTool,
  options?: RunnerOptions,
  input: ToolInput = {}
): Promise<ToolEvent[]> {
  const out: ToolEvent[] = [];
  for await (const e of new ProcessRunner().run(
    tool,
    context,
    input,
    options
  )) {
    out.push(e);
  }
  return out;
}

/** Everything written to process.stderr, as bytes, without printing it. */
function captureStderr(): () => Buffer {
  const chunks: Buffer[] = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    chunks.push(Buffer.from(chunk as Uint8Array));
    return true;
  });
  return () => Buffer.concat(chunks);
}

/** Makes `ps` and `taskkill` unfindable. Tools run by absolute path. */
function breakTreeKill(): void {
  const empty = path.join(dir, 'empty-path');
  fs.mkdirSync(empty);
  vi.stubEnv('PATH', empty);
}

async function waitFor(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!condition() && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 25));
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** The five places the runner reports from, and what each one says. */
const PLACES: Array<{
  name: string;
  script: string;
  input?: ToolInput;
  options?: RunnerOptions;
  setup?: () => void;
  kind: RunnerDiagnostic['kind'];
  text: RegExp;
}> = [
  {
    name: 'a failed stdin write',
    script: `process.exit(0);`,
    input: HUGE_INPUT,
    kind: 'runner',
    text: /^stdin write error: .+$/,
  },
  {
    name: 'tool stderr',
    script: `require('fs').writeSync(2, 'plain\\ntext');`,
    kind: 'tool-stderr',
    text: /^plain\ntext$/,
  },
  {
    name: 'malformed NDJSON',
    script: `require('fs').writeSync(1, 'not json\\n');`,
    kind: 'runner',
    text: /^malformed NDJSON: not json$/,
  },
  {
    name: 'an unexpected stdout shape',
    script: `require('fs').writeSync(1, '{"a":1}\\n');`,
    kind: 'runner',
    text: /^unexpected stdout shape: \{"a":1\}$/,
  },
  {
    name: 'a failed process tree kill',
    script: `setTimeout(() => {}, 60000);`,
    options: { timeoutMs: 500 },
    setup: breakTreeKill,
    kind: 'runner',
    text: /^could not stop the tool's child processes \((ps|taskkill): .+\); stopping the tool only$/,
  },
];

describe('runner diagnostics without a callback', () => {
  it.each(PLACES)(
    'writes $name to stderr',
    async ({ script, input, options, setup, kind, text }) => {
      setup?.();
      const stderr = captureStderr();
      await run(makeTool(script), options, input);

      const written = stderr().toString('utf-8');
      if (kind === 'tool-stderr') {
        expect(written).toMatch(text);
      } else {
        const prefix = '[runner:diag-tool] ';
        expect(written.startsWith(prefix)).toBe(true);
        expect(written.endsWith('\n')).toBe(true);
        expect(written.slice(prefix.length, -1)).toMatch(text);
      }
    },
    15_000
  );

  it('forwards tool stderr byte for byte, even when it is not UTF-8', async () => {
    const stderr = captureStderr();
    await run(
      makeTool(`
        const fs = require('fs');
        fs.writeSync(2, Buffer.from([0x61, 0xff, 0xe2, 0x82]));
        setTimeout(() => fs.writeSync(2, Buffer.from([0xac, 0x0d, 0x0a, 0xc5])), 200);
      `)
    );
    expect([...stderr()]).toEqual([
      0x61, 0xff, 0xe2, 0x82, 0xac, 0x0d, 0x0a, 0xc5,
    ]);
  });
});

describe('runner diagnostics with a callback', () => {
  it.each(PLACES)(
    'delivers $name and writes nothing to stderr',
    async ({ script, input, options, setup, kind, text }) => {
      setup?.();
      const stderr = captureStderr();
      const seen: RunnerDiagnostic[] = [];
      await run(
        makeTool(script),
        { ...options, onDiagnostic: (d) => seen.push(d) },
        input
      );

      expect(new Set(seen.map((d) => d.kind))).toEqual(new Set([kind]));
      expect(seen.every((d) => d.toolId === 'diag-tool')).toBe(true);
      expect(
        seen.map((d) => (d.kind === 'runner' ? d.message : d.text)).join('')
      ).toMatch(text);
      for (const d of seen)
        if (d.kind === 'runner') expect(d.level).toBe('warn');
      expect(stderr()).toHaveLength(0);
    },
    15_000
  );

  it('keeps two runs at the same time apart', async () => {
    const script = (word: string): string => `
      const fs = require('fs');
      let n = 0;
      const timer = setInterval(() => {
        fs.writeSync(2, '${word} err\\n');
        fs.writeSync(1, '${word} out\\n');
        if (++n === 5) clearInterval(timer);
      }, 20);
    `;
    const seen: Record<string, RunnerDiagnostic[]> = { alpha: [], beta: [] };
    await Promise.all(
      Object.keys(seen).map((id) =>
        run(makeTool(script(id), id), { onDiagnostic: (d) => seen[id].push(d) })
      )
    );

    for (const id of Object.keys(seen)) {
      const text = seen[id]
        .map((d) => (d.kind === 'tool-stderr' ? d.text : ''))
        .join('');
      const warnings = seen[id].flatMap((d) =>
        d.kind === 'runner' ? [d.message] : []
      );
      expect(text).toBe(`${id} err\n`.repeat(5));
      expect(warnings).toEqual(Array(5).fill(`malformed NDJSON: ${id} out`));
      expect(seen[id].every((d) => d.toolId === id)).toBe(true);
    }
  });

  it('joins a UTF-8 character split across two chunks', async () => {
    let text = '';
    await run(
      makeTool(`
        const fs = require('fs');
        const bytes = Buffer.from('zażółć €');
        fs.writeSync(2, bytes.subarray(0, 3)); // ends inside 'ż'
        setTimeout(() => fs.writeSync(2, bytes.subarray(3)), 200);
      `),
      { onDiagnostic: (d) => (text += d.kind === 'tool-stderr' ? d.text : '') }
    );
    expect(text).toBe('zażółć €');
  });

  it('delivers the last piece, even one cut inside a character', async () => {
    let text = '';
    await run(
      makeTool(
        `require('fs').writeSync(2, Buffer.from([0x65, 0x6e, 0x64, 0xe2, 0x82]));`
      ),
      { onDiagnostic: (d) => (text += d.kind === 'tool-stderr' ? d.text : '') }
    );
    expect(text).toBe('end\uFFFD');
  });

  it('delivers a diagnostic that arrives after the consumer stopped reading', async () => {
    breakTreeKill();
    const stderr = captureStderr();
    const seen: RunnerDiagnostic[] = [];
    const tool = makeTool(
      `${EMIT} emit('started', {}); setTimeout(() => {}, 60000);`
    );
    for await (const _event of new ProcessRunner().run(
      tool,
      context,
      {},
      { timeoutMs: 1_500, onDiagnostic: (d) => seen.push(d) }
    )) {
      break;
    }
    expect(seen).toEqual([]);

    await waitFor(() => seen.length > 0);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ kind: 'runner', level: 'warn' });
    expect(stderr()).toHaveLength(0);
  }, 15_000);
});

describe('a diagnostics callback that fails', () => {
  const failures: Array<{
    name: string;
    fail: () => void;
  }> = [
    {
      name: 'throws',
      fail: () => {
        throw new Error('disk full');
      },
    },
    { name: 'rejects', fail: () => Promise.reject(new Error('disk full')) },
  ];

  it.each(failures)(
    'finishes the run and reports it once when it $name',
    async ({ fail }) => {
      const stderr = captureStderr();
      const callback = vi.fn(fail);
      const events = await run(
        makeTool(`
          ${EMIT}
          emit('started', {});
          fs.writeSync(2, 'text');
          fs.writeSync(1, 'junk 1\\njunk 2\\n');
          setTimeout(() => emit('result', { ok: true }), 200);
        `),
        { onDiagnostic: callback }
      );

      expect(callback).toHaveBeenCalledTimes(3); // still called after failing
      expect(events.filter((e) => e.type !== 'log').map((e) => e.type)).toEqual(
        ['started', 'result']
      );
      const logs = events.filter((e) => e.type === 'log');
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({
        toolId: 'diag-tool',
        payload: {
          level: 'warn',
          message: expect.stringContaining('disk full'),
        },
      });
      expect(stderr()).toHaveLength(0);
    }
  );

  it('still stops the tool when it throws during the kill', async () => {
    breakTreeKill();
    const pidFile = path.join(dir, 'tool.pid');
    const events = await run(
      makeTool(`
        require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
        setTimeout(() => {}, 60000);
      `),
      {
        timeoutMs: 1_500,
        onDiagnostic: () => {
          throw new Error('disk full');
        },
      }
    );

    expect(
      events.flatMap((e) => (e.type === 'error' ? [e.payload.code] : []))
    ).toEqual(['RUNNER_TIMEOUT']);
    const pid = Number(fs.readFileSync(pidFile, 'utf-8'));
    await waitFor(() => !isAlive(pid));
    expect(isAlive(pid)).toBe(false);
  }, 15_000);
});
