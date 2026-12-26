import { runInNewContext } from 'vm';
import { describe, expect, it, vi } from 'vitest';
import {
  RunnerDiagnostic,
  RunnerOptions,
  ToolEvent,
  ToolInput,
} from '../src/types';
import {
  breakTreeKill,
  captureStderr,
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

describe('an event whose payload is not an object', () => {
  it.each(['started', 'log', 'error'])(
    'is skipped with a warning, and the run goes on: %s',
    async (type) => {
      const seen: RunnerDiagnostic[] = [];
      const events = await run(
        makeTool(`${EMIT}
          for (const payload of [null, 'text', 7, ['a']]) emit('${type}', payload);
          emit('result', { done: true });`),
        { onDiagnostic: (d) => seen.push(d) }
      );
      expect(events.map((e) => [e.type, e.payload])).toEqual([
        ['result', { done: true }],
      ]);
      const shown = seen.map((d) => (d.kind === 'runner' ? d.message : d.kind));
      expect(shown).toEqual(
        ['null', '"text"', '7', '["a"]'].map((payload) =>
          expect.stringContaining(`"payload":${payload}}`)
        )
      );
    }
  );

  it('is passed on when it is a result', async () => {
    const events = await run(makeTool(`${EMIT} emit('result', null);`));
    expect(events.map((e) => [e.type, e.payload])).toEqual([['result', null]]);
  });

  it('does not count as the error of a tool that exits with 1', async () => {
    captureStderr();
    const events = await run(
      makeTool(`${EMIT} emit('error', null); process.exitCode = 1;`)
    );
    expect(events.map((e) => e.payload)).toEqual([
      expect.objectContaining({ code: 'TOOL_CRASH' }),
    ]);
  });
});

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
        const prefix = '[runner:test-tool] ';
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
      expect(seen.every((d) => d.toolId === 'test-tool')).toBe(true);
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

  it('keeps the split characters of two runs at the same time apart', async () => {
    // Both tools stop inside a character while the other one writes, so one
    // decoder shared by the runs would mix their bytes.
    const script = (word: string): string => `
      const fs = require('fs');
      const bytes = Buffer.from('${word}'.repeat(10));
      let at = 0;
      const timer = setInterval(() => {
        fs.writeSync(2, bytes.subarray(at, ++at));
        if (at === bytes.length) clearInterval(timer);
      }, 10);
    `;
    const words: Record<string, string> = { alpha: 'żółć', beta: '€漢🎉' };
    const text: Record<string, string> = { alpha: '', beta: '' };
    await Promise.all(
      Object.keys(words).map((id) =>
        run(makeTool(script(words[id]), id), {
          onDiagnostic: (d) => {
            if (d.kind === 'tool-stderr') text[id] += d.text;
          },
        })
      )
    );
    expect(text).toEqual({
      alpha: words.alpha.repeat(10),
      beta: words.beta.repeat(10),
    });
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

  it('delivers what the tool still says after the consumer left', async () => {
    breakTreeKill();
    const stderr = captureStderr();
    const seen: RunnerDiagnostic[] = [];
    const tool = makeTool(
      `${EMIT} emit('started', {}); setTimeout(() => {}, 60000);`
    );
    for await (const event of start(tool, {
      timeoutMs: 1_500,
      onDiagnostic: (d) => seen.push(d),
    })) {
      expect(event.type).toBe('started');
      break;
    }

    // One warning, from stopping the tool; none later from the timeout.
    await waitFor(() => seen.length > 0);
    await sleep(2_000);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ kind: 'runner', level: 'warn' });
    expect(stderr()).toHaveLength(0);
  }, 15_000);
});

describe('a diagnostics callback that fails', () => {
  const failures: Array<{
    name: string;
    fail: () => unknown;
  }> = [
    {
      name: 'throws',
      fail: () => {
        throw new Error('disk full');
      },
    },
    { name: 'rejects', fail: () => Promise.reject(new Error('disk full')) },
    {
      name: 'rejects with a promise from another realm',
      fail: () =>
        runInNewContext(`Promise.reject(new Error('disk full'))`) as unknown,
    },
    {
      name: 'returns a thenable that rejects',
      fail: () => ({
        then: (_: unknown, reject: (err: Error) => void) =>
          reject(new Error('disk full')),
      }),
    },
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
        toolId: 'test-tool',
        payload: {
          level: 'warn',
          message: expect.stringContaining('disk full'),
        },
      });
      expect(stderr()).toHaveLength(0);
    }
  );

  const unprintable: Array<{ name: string; value: unknown }> = [
    { name: 'an object without a prototype', value: Object.create(null) },
    { name: 'a symbol', value: Symbol('disk full') },
    {
      name: 'an error whose message throws',
      value: Object.defineProperty(new Error(), 'message', {
        get: () => {
          throw new Error('no message for you');
        },
      }),
    },
    {
      name: 'an error whose message is not text',
      value: Object.assign(new Error(), { message: Object.create(null) }),
    },
  ];

  it.each(unprintable)(
    'finishes the run when it throws $name',
    async ({ value }) => {
      const events = await run(
        makeTool(`
          ${EMIT}
          emit('started', {});
          fs.writeSync(2, 'text');
          setTimeout(() => emit('result', {}), 200);
        `),
        {
          onDiagnostic: () => {
            throw value;
          },
        }
      );
      expect(events.map((e) => e.type)).toEqual(['started', 'log', 'result']);
      expect((events[1].payload as { message: string }).message).toMatch(
        /^The onDiagnostic callback failed: ./
      );
    }
  );

  /** Fails on every diagnostic, and counts them. */
  function failing(): { onDiagnostic: () => void; calls: () => number } {
    let calls = 0;
    return {
      onDiagnostic: () => {
        calls++;
        throw new Error('disk full');
      },
      calls: () => calls,
    };
  }

  it('reports it after `started`, even when it failed before', async () => {
    const callback = failing();
    const events = await run(
      makeTool(`
        ${EMIT}
        fs.writeSync(2, 'text');
        setTimeout(() => {
          emit('started', {});
          setTimeout(() => emit('result', {}), 200);
        }, 200);
      `),
      callback
    );
    expect(callback.calls()).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['started', 'log', 'result']);
  });

  it('reports nothing once the outcome is out', async () => {
    const callback = failing();
    const events = await run(
      makeTool(`
        ${EMIT}
        emit('started', {});
        emit('result', {});
        setTimeout(() => fs.writeSync(2, 'text'), 200);
      `),
      callback
    );
    expect(callback.calls()).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['started', 'result']);
  });

  it('reports it before the outcome when the outcome is the first event', async () => {
    const callback = failing();
    const events = await run(
      makeTool(`
        ${EMIT}
        fs.writeSync(2, 'text');
        setTimeout(() => emit('error', { message: 'no', recoverable: true }), 200);
        setTimeout(() => process.exit(1), 300);
      `),
      callback
    );
    expect(events.map((e) => e.type)).toEqual(['log', 'error']);
  });

  it('reports it when the tool sends no event at all', async () => {
    const events = await run(
      makeTool(`require('fs').writeSync(2, 'text');`),
      failing()
    );
    expect(events.map((e) => e.type)).toEqual(['log']);
  });

  it('finishes the run when it throws in the flush at the end of stdout', async () => {
    const callback = failing();
    const events = await run(
      makeTool(
        `${EMIT} emit('started', {}); fs.writeSync(1, 'no line break');`
      ),
      callback
    );
    expect(callback.calls()).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['started', 'log']);
  });

  const kills: Array<{
    name: string;
    script: string;
    options: RunnerOptions;
    code: string;
  }> = [
    {
      name: 'timeoutMs',
      script: '',
      options: { timeoutMs: 1_500 },
      code: 'RUNNER_TIMEOUT',
    },
    {
      name: 'maxOutputBytes',
      script: `setTimeout(() => fs.writeSync(1, 'x'.repeat(5_000)), 200);`,
      options: { maxOutputBytes: 4_000 },
      code: 'RUNNER_MAX_OUTPUT_BYTES',
    },
    {
      name: 'maxEvents',
      script: `emit('log', {}); emit('log', {});`,
      options: { maxEvents: 2 },
      code: 'RUNNER_MAX_EVENTS',
    },
  ];

  it.each(kills)(
    'still stops the tool when it throws during the $name kill',
    async ({ script, options, code }) => {
      breakTreeKill();
      const callback = failing();
      const events = await run(
        makeTool(`
          ${EMIT}
          ${writePid('tool')}
          emit('started', {});
          ${script}
          setTimeout(() => {}, 60000);
        `),
        { ...options, ...callback }
      );

      expect(errorCodes(events)).toEqual([code]);
      expect(events[0].type).toBe('started');
      expect(events.at(-1)!.type).toBe('error'); // no log after the outcome
      expect(callback.calls()).toBeGreaterThan(0);
      const pid = readPid('tool');
      await waitFor(() => !isAlive(pid));
      expect(isAlive(pid)).toBe(false);
    },
    15_000
  );
});

function errorCodes(events: ToolEvent[]): Array<string | undefined> {
  return events.flatMap((e) => (e.type === 'error' ? [e.payload.code] : []));
}
