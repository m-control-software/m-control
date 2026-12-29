import { execFile, spawn } from 'child_process';
import { StringDecoder } from 'string_decoder';
import {
  Runner,
  ResolvedTool,
  RunContext,
  ToolInput,
  ToolEvent,
  ErrorEvent,
  ToolRequest,
  ToolRuntime,
  RunnerOptions,
  EXIT_CODES,
  RUNNER_ERROR_CODES,
} from '../types';
import { ConfigError, RunnerError } from '../errors';
import { DEFAULT_TIMEOUT_MS } from '../config';
import { describeType } from '../describe-type';
import { createDiagnosticsOutput } from './diagnostics';
import { killProcessTree } from './kill-tree';
import {
  describeOldPython,
  isPythonTooOld,
  parsePythonVersion,
} from './python-version';

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

/** Options after defaults: every guardrail set, the callback still optional. */
type ResolvedOptions = Required<Omit<RunnerOptions, 'onDiagnostic'>> &
  Pick<RunnerOptions, 'onDiagnostic'>;

const DEFAULTS: ResolvedOptions = {
  timeoutMs: DEFAULT_TIMEOUT_MS,
  maxOutputBytes: 10 * 1024 * 1024, // 10 MB
  maxEvents: 10_000,
};

/**
 * How long the output may stay open after the tool has exited, when a process
 * it started still holds it. Only this case waits: a normal run ends as soon as
 * the output closes, usually within milliseconds of the exit.
 */
const EXIT_GRACE_MS = 500;

/** How long a tool that was stopped may take to exit. */
const KILL_GRACE_MS = 2_000;

/** How long a Python may take to say its version, after a tool has crashed. */
const PYTHON_VERSION_TIMEOUT_MS = 5_000;

/**
 * The longest delay a Node.js timer can hold, about 24.8 days. A longer one
 * becomes 1 ms, which would stop the tool at once.
 */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Per-runtime command overrides, e.g. { python: 'py' }. */
export type RuntimeCommandOverrides = Partial<Record<ToolRuntime, string>>;

// ---------------------------------------------------------------------------
// Runtime → spawn command resolution
// ---------------------------------------------------------------------------

export interface SpawnCommand {
  command: string;
  args: string[];
}

/**
 * Resolve the OS command used to execute a tool entry point for a runtime.
 *
 * Defaults per platform:
 *   node        -> the running Node binary (process.execPath)
 *   python      -> "python" on Windows, "python3" elsewhere
 *   powershell  -> "powershell" on Windows, "pwsh" elsewhere
 *   dotnet      -> "dotnet <entry>" for .dll entries, direct spawn for executables
 *
 * Overrides (from config.runtimes) replace the interpreter command only —
 * argument shape stays the same. Nothing checks the entries when the config is
 * loaded, so one that is not a string, or is blank, is a ConfigError here. Only
 * the entry of `runtime` is looked at: a wrong one for python does not stop a
 * node tool.
 */
export function resolveSpawnCommand(
  runtime: ToolRuntime,
  entryPath: string,
  overrides?: RuntimeCommandOverrides
): SpawnCommand {
  const override = commandOverride(runtime, overrides);
  const isWindows = process.platform === 'win32';

  switch (runtime) {
    case 'node':
      return { command: override ?? process.execPath, args: [entryPath] };

    case 'python':
      return {
        command: override ?? (isWindows ? 'python' : 'python3'),
        args: [entryPath],
      };

    case 'powershell':
      return {
        command: override ?? (isWindows ? 'powershell' : 'pwsh'),
        args: ['-NoProfile', '-NonInteractive', '-File', entryPath],
      };

    case 'dotnet':
      if (entryPath.toLowerCase().endsWith('.dll')) {
        return { command: override ?? 'dotnet', args: [entryPath] };
      }
      // Self-contained executable — spawn directly
      return {
        command: override ?? entryPath,
        args: override ? [entryPath] : [],
      };
  }
}

/** The user's command for `runtime`. null counts as not set. */
function commandOverride(
  runtime: ToolRuntime,
  overrides?: RuntimeCommandOverrides
): string | undefined {
  const value: unknown = overrides?.[runtime];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    // The type, not the value: it may be a token in the wrong place.
    const found =
      typeof value === 'string'
        ? 'an empty or blank string'
        : describeType(value);
    throw new ConfigError(
      `runtimes.${runtime} in the config must be a command, as a string, but ` +
        `it is ${found}. Fix it in a text editor, or remove it to use the default.`
    );
  }
  return value;
}

// ---------------------------------------------------------------------------
// ProcessRunner
// ---------------------------------------------------------------------------

/**
 * ProcessRunner - spawns a tool as a child process and streams its events.
 * Handles every supported runtime; the only runtime-specific part is the
 * spawn command (see resolveSpawnCommand).
 *
 * Protocol (Tool Protocol v1):
 *   stdin  <- JSON ToolRequest (written once, then closed)
 *   stdout -> NDJSON ToolEvent lines (parsed and yielded)
 *   stderr -> raw text (forwarded unparsed: to options.onDiagnostic if set,
 *             else to process.stderr)
 *   exit      0=success, 1=expected failure, >=2=crash
 *
 * Guardrails (each stops the tool and every process it started, see
 * kill-tree.ts):
 *   - timeoutMs:      after N ms, at most MAX_TIMER_MS
 *   - maxOutputBytes: if stdout exceeds N bytes
 *   - maxEvents:      after N events yielded
 *
 * The tool's own exit ends the run. Output still in the pipe is read first, but
 * a process that keeps the output open does not hold the run up.
 *
 * A consumer that leaves the stream stops the tool the same way a guardrail
 * does (see Runner in types.ts).
 *
 * Malformed NDJSON lines from stdout, and events that no consumer could read
 * (see isToolEvent), are skipped with a warning (which goes where stderr goes) -
 * they never crash the orchestrator.
 */
export class ProcessRunner implements Runner {
  constructor(private readonly overrides?: RuntimeCommandOverrides) {}

  async *run(
    tool: ResolvedTool,
    context: RunContext,
    input: ToolInput,
    options?: RunnerOptions
  ): AsyncIterable<ToolEvent> {
    const opts: ResolvedOptions = { ...DEFAULTS, ...options };
    opts.timeoutMs = Math.min(opts.timeoutMs, MAX_TIMER_MS);
    const request: ToolRequest = { context, input };
    const requestJson = JSON.stringify(request);

    const spawnCommand = resolveSpawnCommand(
      tool.manifest.runtime,
      tool.entryPath,
      this.overrides
    );

    yield* spawnAndStream(
      spawnCommand,
      requestJson,
      tool.manifest.id,
      opts,
      tool.manifest.runtime === 'python'
        ? (crash) => blameOldPython(crash, spawnCommand.command)
        : async (crash) => crash
    );
  }
}

// ---------------------------------------------------------------------------
// Core streaming logic
// ---------------------------------------------------------------------------

async function* spawnAndStream(
  spawnCommand: SpawnCommand,
  requestJson: string,
  toolId: string,
  opts: ResolvedOptions,
  /** Gets the event for a tool that exited badly, and returns the one to send. */
  explainCrash: (crash: ErrorEvent) => Promise<ErrorEvent>
): AsyncIterable<ToolEvent> {
  // Bridge between event-based child process API and async generator:
  // child process pushes items into queue, generator pulls them.
  type QueueItem =
    | { kind: 'event'; event: ToolEvent }
    | { kind: 'crash'; event: ErrorEvent }
    | { kind: 'done' }
    | { kind: 'error'; err: Error };

  const queue: QueueItem[] = [];
  let wakeUp: (() => void) | null = null;
  const push = (item: QueueItem): void => {
    queue.push(item);
    if (wakeUp) {
      wakeUp();
      wakeUp = null;
    }
  };

  // -------------------------------------------------------------------------
  // Events - every one goes through sendEvent, which knows whether the run has
  // its outcome and keeps the report of a failed callback in its place: after
  // the first event (a consumer may rely on `started` coming first) and before
  // the outcome (a consumer may stop listening there).
  // -------------------------------------------------------------------------
  let anyEventSent = false;
  let outcomeSent = false;
  let heldWarning: string | null = null;

  const releaseHeldWarning = (): void => {
    if (heldWarning === null) return;
    push({ kind: 'event', event: makeWarnEvent(toolId, heldWarning) });
    heldWarning = null;
  };
  const sendEvent = (
    event: ToolEvent,
    item: QueueItem = { kind: 'event', event }
  ): void => {
    const isOutcome = event.type === 'result' || event.type === 'error';
    if (isOutcome) releaseHeldWarning();
    push(item);
    anyEventSent = true;
    if (isOutcome) outcomeSent = true;
    else releaseHeldWarning();
  };

  const diagnostics = createDiagnosticsOutput(
    toolId,
    opts.onDiagnostic,
    (reason) => {
      if (outcomeSent) return; // documented on RunnerOptions.onDiagnostic
      heldWarning =
        `The onDiagnostic callback failed: ${reason}. ` +
        `Diagnostics of this run may be missing. Handle errors inside ` +
        `the callback; further failures in this run are not reported.`;
      if (anyEventSent) releaseHeldWarning();
    }
  );

  // -------------------------------------------------------------------------
  // Spawn
  // -------------------------------------------------------------------------
  let proc: ReturnType<typeof spawn>;
  try {
    proc = spawn(spawnCommand.command, spawnCommand.args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch (err) {
    throw new RunnerError(
      `Failed to spawn "${spawnCommand.command}" for ${toolId}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // -------------------------------------------------------------------------
  // Run state
  // -------------------------------------------------------------------------
  /** Set once the tool process itself has exited; its children may live on. */
  let exit: { code: number | null; signal: NodeJS.Signals | null } | null =
    null;
  /** A guardrail was hit or the consumer left: no more events from the tool. */
  let stopped = false;
  /** The tool was stopped before it exited, so its exit code says nothing. */
  let killed = false;
  /** The runner has sent the outcome of the run itself, for a guardrail. */
  let guardrailReported = false;
  /** The end of the run is in the queue. */
  let finished = false;
  let graceTimer: NodeJS.Timeout | undefined;

  /** Stop the tool and its children, unless it has already exited. */
  const stopTool = (): void => {
    stopped = true;
    clearTimeout(timeoutTimer);
    // After the exit the PID may belong to another process, and whatever the
    // tool left running is allowed to outlive it (constraints.md, section 4).
    if (exit) return;
    killed = true;
    killProcessTree(proc, diagnostics.warn);
    endAfter(KILL_GRACE_MS);
  };

  const hitGuardrail = (code: string, message: string): void => {
    stopTool();
    if (outcomeSent) {
      diagnostics.warn(
        exit
          ? `${message} The tool had already exited; the rest of its output was not read.`
          : `${message} The tool was stopped; its outcome was already reported.`
      );
    } else {
      guardrailReported = true;
      sendEvent(makeErrorEvent(toolId, message, code));
    }
  };

  /**
   * End the run after `ms` even if the output is still open. Replaces an
   * earlier deadline.
   */
  const endAfter = (ms: number): void => {
    clearTimeout(graceTimer);
    const timer = setTimeout(
      () =>
        afterPendingIo(() => {
          if (finished || timer !== graceTimer) return; // over, or replaced
          if (!exit) {
            diagnostics.warn(
              `the tool did not exit within ${ms}ms of being stopped and may ` +
                `still be running; ended the run without waiting for it`
            );
          } else if (
            !proc.stdout!.readableEnded ||
            !proc.stderr!.readableEnded
          ) {
            diagnostics.warn(
              `the tool exited, but a process it started still holds its ` +
                `output open; ended the run without waiting for it`
            );
          }
          finish();
          // Open pipes and the handle of a live process would keep the caller's
          // process from ending. One case is out of reach: on Windows, closing
          // a pipe waits in libuv until its data is read (FlushFileBuffers), so
          // a tool that never read its request and also survived the kill holds
          // the caller's process, though not the run.
          proc.stdin!.destroy();
          proc.stdout!.destroy();
          proc.stderr!.destroy();
          proc.unref();
        }),
      ms
    );
    graceTimer = timer;
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    clearTimeout(timeoutTimer);
    clearTimeout(graceTimer);
    flushStdout();
    diagnostics.toolStderrEnd();

    // Emit a synthetic crash event when the tool ended badly without saying so
    // itself. Exit 1 needs it too: an uncaught exception ends a node or python
    // tool with 1, which would otherwise look like a quiet success. A guardrail
    // that was hit after the exit does not change how the tool ended.
    if (exit && !killed && !guardrailReported) {
      const { code, signal } = exit;
      const crashed = code === null || code >= EXIT_CODES.CRASH_MIN;
      const silentFailure = code !== EXIT_CODES.SUCCESS && !errorReported;
      if (crashed || silentFailure) {
        const crash = makeErrorEvent(
          toolId,
          code === null
            ? `Tool was killed by ${signal ?? 'a signal'}`
            : crashed
              ? `Tool crashed with exit code ${code}`
              : stopped
                ? `Tool exited with code ${code}, and the end of its output ` +
                  `was not read. Its stderr may say why.`
                : `Tool exited with code ${code} without reporting an error. ` +
                  `Its stderr should say why.`,
          RUNNER_ERROR_CODES.CRASH
        );
        // A signal comes from outside, so the runtime is not to blame for it.
        sendEvent(crash, {
          kind: code === null ? 'event' : 'crash',
          event: crash,
        });
      }
    }

    releaseHeldWarning(); // a run without any event still reports it
    push({ kind: 'done' });
  };

  // -------------------------------------------------------------------------
  // Guardrail: timeout
  // -------------------------------------------------------------------------
  const timeoutTimer = setTimeout(
    () =>
      afterPendingIo(() => {
        if (exit || stopped || finished) return;
        hitGuardrail(
          RUNNER_ERROR_CODES.TIMEOUT,
          `Tool exceeded timeout of ${opts.timeoutMs}ms. If it needs longer, ` +
            `raise it in ~/.m-control/config.json under ` +
            `timeouts.tools["${toolId}"] (milliseconds).`
        );
      }),
    opts.timeoutMs
  );

  // -------------------------------------------------------------------------
  // stdin - write request then close
  // -------------------------------------------------------------------------
  let stdinFailed = false;
  const onStdinError = (err: Error): void => {
    // Reaches us twice, or only through the write callback, depending on
    // whether the tool closed the pipe or its exit destroyed the stream.
    if (stdinFailed || stopped) return;
    stdinFailed = true;
    // The tool did not read its request. That is its own business: the run
    // goes on to whatever outcome the tool reaches.
    diagnostics.warn(`stdin write error: ${err.message}`);
  };
  proc.stdin!.on('error', onStdinError);
  proc.stdin!.write(requestJson, 'utf-8', (writeErr) => {
    if (writeErr) onStdinError(writeErr);
    proc.stdin!.end();
  });

  // -------------------------------------------------------------------------
  // stderr - forward raw, see diagnostics.ts. finish() delivers the last piece.
  // -------------------------------------------------------------------------
  proc.stderr!.on('data', diagnostics.toolStderr);

  // -------------------------------------------------------------------------
  // stdout - NDJSON line parser
  // -------------------------------------------------------------------------
  let bytesRead = 0;
  let eventsEmitted = 0;
  let errorReported = false;
  let lineBuffer = '';
  const decoder = new StringDecoder('utf-8');

  const handleLine = (raw: string): void => {
    const line = raw.trim();
    if (!line) return;

    const event = parseLine(line, diagnostics.warn);
    if (!event) return; // malformed - warned in parseLine

    // Guardrail: maxEvents
    eventsEmitted++;
    if (eventsEmitted > opts.maxEvents) {
      hitGuardrail(
        RUNNER_ERROR_CODES.MAX_EVENTS,
        `Tool exceeded maxEvents limit (${opts.maxEvents} events)`
      );
      return;
    }

    if (event.type === 'error') errorReported = true;
    sendEvent(event);
  };

  /** Handle a last line without a line break. Does nothing the second time. */
  const flushStdout = (): void => {
    if (stopped) return;
    const line = lineBuffer + decoder.end();
    lineBuffer = '';
    handleLine(line);
  };

  proc.stdout!.on('data', (chunk: Buffer) => {
    if (stopped) return;

    // Guardrail: maxOutputBytes
    bytesRead += chunk.length;
    if (bytesRead > opts.maxOutputBytes) {
      hitGuardrail(
        RUNNER_ERROR_CODES.MAX_OUTPUT_BYTES,
        `Tool stdout exceeded maxOutputBytes limit (${opts.maxOutputBytes} bytes)`
      );
      return;
    }

    lineBuffer += decoder.write(chunk);
    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop() ?? ''; // last element may be incomplete

    for (const line of lines) {
      if (stopped) break;
      handleLine(line);
    }
  });

  proc.stdout!.on('end', flushStdout);

  // -------------------------------------------------------------------------
  // Process lifecycle
  // -------------------------------------------------------------------------
  proc.on('error', (err) => {
    if (proc.pid !== undefined) {
      // The tool is running, so this is a kill that the OS refused. The run
      // already has its outcome and ends at the deadline stopTool set.
      diagnostics.warn(`could not stop the tool: ${err.message}`);
      return;
    }
    finished = true; // it never started: nothing to stop or wait for
    clearTimeout(timeoutTimer);
    push({
      kind: 'error',
      err: new RunnerError(
        `Process error for ${toolId} (command: ${spawnCommand.command}): ${err.message}. ` +
          `Is the runtime installed and on PATH? Override the command via config.runtimes if needed.`
      ),
    });
  });

  proc.on('exit', (code, signal) => {
    exit = { code, signal }; // from here on the timeout does nothing
    if (!finished) endAfter(EXIT_GRACE_MS);
  });

  proc.on('close', finish);

  // -------------------------------------------------------------------------
  // Generator drain loop
  // -------------------------------------------------------------------------
  try {
    while (true) {
      while (queue.length > 0) {
        const item = queue.shift()!;

        switch (item.kind) {
          case 'event':
            yield item.event;
            break;
          case 'crash':
            yield await explainCrash(item.event);
            break;
          case 'done':
            return;
          case 'error':
            throw item.err;
        }
      }

      // Queue empty - suspend until child process pushes something
      await new Promise<void>((r) => {
        wakeUp = r;
      });
    }
  } finally {
    // Reached with the run still going only when the consumer left: break,
    // return, or a throw in its loop.
    if (!finished && !stopped) stopTool();
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Run `fn` once the I/O that is already waiting has been handled. Timers come
 * before I/O in the event loop, so after a blocked loop a timer fires although
 * the tool's exit or its last output has long arrived.
 */
function afterPendingIo(fn: () => void): void {
  setImmediate(fn);
}

/**
 * A tool that a Python is too old for ends in an exception while it loads, which
 * looks like a bug of the tool. So after a crash, and only then because it costs a
 * process, look at the version, and say that instead when it explains the crash.
 */
async function blameOldPython(
  crash: ErrorEvent,
  command: string
): Promise<ErrorEvent> {
  const version = await new Promise<string | undefined>((resolve) => {
    execFile(
      command,
      ['--version'],
      {
        timeout: PYTHON_VERSION_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        windowsHide: true,
      },
      // Python 2 answers on stderr. Without an answer it stays a plain crash.
      (_err, stdout, stderr) => resolve(parsePythonVersion(stdout + stderr))
    );
  });
  if (version === undefined || !isPythonTooOld(version)) return crash;
  const { message } = crash.payload;
  return {
    ...crash,
    payload: {
      ...crash.payload,
      message: `${describeOldPython(command, version)} ${message}`,
      recoverable: true,
    },
  };
}

function parseLine(
  line: string,
  warn: (message: string) => void
): ToolEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    warn(`malformed NDJSON: ${line}`);
    return null;
  }

  if (!isToolEvent(parsed)) {
    warn(`unexpected stdout shape: ${line}`);
    return null;
  }

  return parsed;
}

/** The events whose payload has fields that a consumer reads. */
const TYPES_WITH_FIELDS = ['started', 'log', 'error'];

function isToolEvent(val: unknown): val is ToolEvent {
  if (typeof val !== 'object' || val === null) return false;
  const o = val as Record<string, unknown>;
  return (
    typeof o['type'] === 'string' &&
    typeof o['ts'] === 'string' &&
    typeof o['toolId'] === 'string' &&
    'payload' in o &&
    (!TYPES_WITH_FIELDS.includes(o['type']) || isPlainObject(o['payload']))
  );
}

function isPlainObject(val: unknown): boolean {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function makeErrorEvent(
  toolId: string,
  message: string,
  code: string
): ErrorEvent {
  return {
    type: 'error',
    ts: new Date().toISOString(),
    toolId,
    payload: { message, code, recoverable: false },
  };
}

function makeWarnEvent(toolId: string, message: string): ToolEvent {
  return {
    type: 'log',
    ts: new Date().toISOString(),
    toolId,
    payload: { level: 'warn', message },
  };
}
