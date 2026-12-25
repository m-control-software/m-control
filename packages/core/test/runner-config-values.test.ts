import { inspect } from 'util';
import { describe, expect, it, vi } from 'vitest';
import { ConfigError } from '../src/errors';
import {
  ProcessRunner,
  resolveSpawnCommand,
  RuntimeCommandOverrides,
} from '../src/runner/process-runner';
import { RunnerDiagnostic, ToolEvent, ToolRuntime } from '../src/types';
import {
  captureStderr,
  context,
  EMIT,
  makeTool,
  run,
  useRunnerSandbox,
} from './runner-harness';

/**
 * What the runner does with values from the config that nobody checked before:
 * `runtimes` can hold anything, also a token in the wrong place, and a timeout
 * can be larger than a timer can hold.
 */

useRunnerSandbox();

const FAKE_TOKEN = 'fake-token-1234567890';

const RUNTIMES: Array<[ToolRuntime, string]> = [
  ['node', '/t/index.js'],
  ['python', '/t/main.py'],
  ['powershell', '/t/run.ps1'],
  ['dotnet', '/t/Tool.dll'],
  ['dotnet', '/t/Tool.exe'],
];

const WRONG: Array<[string, unknown]> = [
  ['an array', [FAKE_TOKEN]],
  ['an object', { token: FAKE_TOKEN }],
  ['a number', 4242424242],
  ['a boolean', false],
];

const overrides = (runtimes: Record<string, unknown>) =>
  runtimes as RuntimeCommandOverrides;

function thrownBy(fn: () => unknown): unknown {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return undefined;
}

describe.each(RUNTIMES)('runtimes.%s for %s', (runtime, entry) => {
  it.each(WRONG)('is refused when it is %s', (type, value) => {
    const err = thrownBy(() =>
      resolveSpawnCommand(runtime, entry, overrides({ [runtime]: value }))
    );
    expect(err).toBeInstanceOf(ConfigError);
    expect((err as Error).message).toBe(
      `runtimes.${runtime} in the config must be a command, as a string, but ` +
        `it is ${type}. Fix it in a text editor, or remove it to use the default.`
    );
    expect(inspect(err)).not.toMatch(/fake-token|4242424242/);
  });

  it.each(['', ' ', '\t\n'])('is refused when it is %j', (value) => {
    const err = thrownBy(() =>
      resolveSpawnCommand(runtime, entry, overrides({ [runtime]: value }))
    );
    expect(err).toBeInstanceOf(ConfigError);
    expect((err as Error).message).toBe(
      `runtimes.${runtime} in the config must be a command, as a string, but ` +
        `it is an empty or blank string. Fix it in a text editor, or remove it ` +
        `to use the default.`
    );
  });

  it('counts as not set when it is null', () => {
    expect(
      resolveSpawnCommand(runtime, entry, overrides({ [runtime]: null }))
    ).toEqual(resolveSpawnCommand(runtime, entry));
  });
});

describe('a run with a wrong entry in runtimes', () => {
  it.each(WRONG)(
    'starts nothing and shows no value for %s',
    async (_t, value) => {
      const stderr = captureStderr();
      const seen: Array<ToolEvent | RunnerDiagnostic> = [];
      const runner = new ProcessRunner(overrides({ node: value }));
      const events = runner.run(
        makeTool(`${EMIT} emit('result', {});`),
        context,
        {},
        { onDiagnostic: (d) => seen.push(d) }
      );

      let error: unknown;
      try {
        for await (const event of events) seen.push(event);
      } catch (err) {
        error = err;
      }
      expect(error).toBeInstanceOf(ConfigError);
      expect(inspect(error)).not.toMatch(/fake-token|4242424242/);
      expect(seen).toEqual([]);
      expect(stderr()).toHaveLength(0);
    }
  );

  it('works when the entry is for another runtime', async () => {
    const runner = new ProcessRunner(
      overrides({
        python: [FAKE_TOKEN],
        powershell: { token: FAKE_TOKEN },
        dotnet: 7,
      })
    );
    const events: ToolEvent[] = [];
    for await (const event of runner.run(
      makeTool(`${EMIT} emit('result', { ok: true });`),
      context,
      {}
    )) {
      events.push(event);
    }
    expect(events.map((e) => e.type)).toEqual(['result']);
  });
});

describe('a timeout that a timer cannot hold', () => {
  const MAX = 2 ** 31 - 1;

  // Node.js turns anything above MAX into 1 ms and prints a warning.
  it.each([MAX, MAX + 1, 2 ** 32 + 1, 1e15, Number.MAX_VALUE])(
    'lets the tool finish with timeoutMs %d',
    async (timeoutMs) => {
      const warnings = vi.spyOn(process, 'emitWarning');
      const timers = vi.spyOn(globalThis, 'setTimeout');
      const events = await run(
        makeTool(
          `${EMIT} emit('started', {}); setTimeout(() => emit('result', {}), 100);`
        ),
        { timeoutMs }
      );
      expect(events.map((e) => e.type)).toEqual(['started', 'result']);
      expect(warnings).not.toHaveBeenCalled();
      expect(timers.mock.calls.map(([, ms]) => ms)).toContain(MAX);
    }
  );
});
