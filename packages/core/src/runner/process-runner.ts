import { spawn } from 'child_process';
import {
  Runner,
  ResolvedTool,
  RunContext,
  ToolInput,
  ToolEvent,
  ToolRequest,
  ToolRuntime,
  RunnerOptions,
  EXIT_CODES,
  RUNNER_ERROR_CODES,
} from '../types';
import { RunnerError } from '../errors';
import { DEFAULT_TIMEOUT_MS } from '../config';
import { createDiagnosticsOutput } from './diagnostics';
import { killProcessTree } from './kill-tree';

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
 * argument shape stays the same.
 */
export function resolveSpawnCommand(
  runtime: ToolRuntime,
  entryPath: string,
  overrides?: RuntimeCommandOverrides
): SpawnCommand {
  const override = overrides?.[runtime];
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
 *   - timeoutMs:      after N ms
 *   - maxOutputBytes: if stdout exceeds N bytes
 *   - maxEvents:      after N events yielded
 *
 * Malformed NDJSON lines from stdout are skipped with a warning (which goes
 * where stderr goes) - they never crash the orchestrator.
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
    const request: ToolRequest = { context, input };
    const requestJson = JSON.stringify(request);

    const spawnCommand = resolveSpawnCommand(
      tool.manifest.runtime,
      tool.entryPath,
      this.overrides
    );

    yield* spawnAndStream(spawnCommand, requestJson, tool.manifest.id, opts);
  }
}

// ---------------------------------------------------------------------------
// Core streaming logic
// ---------------------------------------------------------------------------

async function* spawnAndStream(
  spawnCommand: SpawnCommand,
  requestJson: string,
  toolId: string,
  opts: ResolvedOptions
): AsyncIterable<ToolEvent> {
  // Bridge between event-based child process API and async generator:
  // child process pushes items into queue, generator pulls them.
  type QueueItem =
    | { kind: 'event'; event: ToolEvent }
    | { kind: 'done'; exitCode: number | null }
    | { kind: 'error'; err: Error };

  const queue: QueueItem[] = [];
  let wakeUp: (() => void) | null = null;
  const notify = (): void => {
    if (wakeUp) {
      wakeUp();
      wakeUp = null;
    }
  };
  const push = (item: QueueItem): void => {
    queue.push(item);
    notify();
  };

  const diagnostics = createDiagnosticsOutput(
    toolId,
    opts.onDiagnostic,
    (err) =>
      push({
        kind: 'event',
        event: {
          type: 'log',
          ts: new Date().toISOString(),
          toolId,
          payload: {
            level: 'warn',
            message:
              `The onDiagnostic callback failed: ${err instanceof Error ? err.message : String(err)}. ` +
              `Diagnostics of this run may be missing. Handle errors inside ` +
              `the callback; further failures in this run are not reported.`,
          },
        },
      })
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
  // Guardrail: timeout
  // -------------------------------------------------------------------------
  let guardrailHit = false;

  const timeoutHandle = setTimeout(() => {
    guardrailHit = true;
    killProcessTree(proc, diagnostics.warn);
    push({
      kind: 'event',
      event: makeErrorEvent(
        toolId,
        `Tool exceeded timeout of ${opts.timeoutMs}ms. If it needs longer, ` +
          `raise it in ~/.m-control/config.json under ` +
          `timeouts.tools["${toolId}"] (milliseconds).`,
        RUNNER_ERROR_CODES.TIMEOUT
      ),
    });
  }, opts.timeoutMs);

  // -------------------------------------------------------------------------
  // stdin - write request then close
  // -------------------------------------------------------------------------
  proc.stdin!.write(requestJson, 'utf-8', (writeErr) => {
    if (writeErr && !guardrailHit) {
      // Process likely died before reading - will be caught by 'error' or 'close'
      diagnostics.warn(`stdin write error: ${writeErr.message}`);
    }
    proc.stdin!.end();
  });

  // -------------------------------------------------------------------------
  // stderr - forward raw, see diagnostics.ts. 'end' comes before the process's
  // 'close', so the last piece is delivered before the run ends.
  // -------------------------------------------------------------------------
  proc.stderr!.on('data', diagnostics.toolStderr);
  proc.stderr!.on('end', diagnostics.toolStderrEnd);

  // -------------------------------------------------------------------------
  // stdout - NDJSON line parser
  // -------------------------------------------------------------------------
  let bytesRead = 0;
  let eventsEmitted = 0;
  let errorReported = false;
  let lineBuffer = '';

  proc.stdout!.on('data', (chunk: Buffer) => {
    if (guardrailHit) return;

    // Guardrail: maxOutputBytes
    bytesRead += chunk.length;
    if (bytesRead > opts.maxOutputBytes) {
      guardrailHit = true;
      killProcessTree(proc, diagnostics.warn);
      push({
        kind: 'event',
        event: makeErrorEvent(
          toolId,
          `Tool stdout exceeded maxOutputBytes limit (${opts.maxOutputBytes} bytes)`,
          RUNNER_ERROR_CODES.MAX_OUTPUT_BYTES
        ),
      });
      return;
    }

    lineBuffer += chunk.toString('utf-8');
    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop() ?? ''; // last element may be incomplete

    for (const raw of lines) {
      if (guardrailHit) break;
      const line = raw.trim();
      if (!line) continue;

      const event = parseLine(line, diagnostics.warn);
      if (!event) continue; // malformed - warned in parseLine

      // Guardrail: maxEvents
      eventsEmitted++;
      if (eventsEmitted > opts.maxEvents) {
        guardrailHit = true;
        killProcessTree(proc, diagnostics.warn);
        push({
          kind: 'event',
          event: makeErrorEvent(
            toolId,
            `Tool exceeded maxEvents limit (${opts.maxEvents} events)`,
            RUNNER_ERROR_CODES.MAX_EVENTS
          ),
        });
        break;
      }

      if (event.type === 'error') errorReported = true;
      push({ kind: 'event', event });
    }
  });

  proc.stdout!.on('end', () => {
    // Flush any remaining buffered incomplete line
    const line = lineBuffer.trim();
    if (line) {
      const event = parseLine(line, diagnostics.warn);
      if (event) {
        if (event.type === 'error') errorReported = true;
        push({ kind: 'event', event });
      }
    }
  });

  // -------------------------------------------------------------------------
  // Process lifecycle
  // -------------------------------------------------------------------------
  proc.on('error', (err) => {
    clearTimeout(timeoutHandle);
    push({
      kind: 'error',
      err: new RunnerError(
        `Process error for ${toolId} (command: ${spawnCommand.command}): ${err.message}. ` +
          `Is the runtime installed and on PATH? Override the command via config.runtimes if needed.`
      ),
    });
  });

  proc.on('close', (code, signal) => {
    clearTimeout(timeoutHandle);

    // Emit a synthetic crash event when the tool ended badly without saying so
    // itself. Exit 1 needs it too: an uncaught exception ends a node or python
    // tool with 1, which would otherwise look like a quiet success.
    if (!guardrailHit) {
      const crashed = code === null || code >= EXIT_CODES.CRASH_MIN;
      const silentFailure = code !== EXIT_CODES.SUCCESS && !errorReported;
      if (crashed || silentFailure) {
        push({
          kind: 'event',
          event: makeErrorEvent(
            toolId,
            code === null
              ? `Tool was killed by ${signal ?? 'a signal'}`
              : crashed
                ? `Tool crashed with exit code ${code}`
                : `Tool exited with code ${code} without reporting an error. ` +
                  `Its stderr should say why.`,
            RUNNER_ERROR_CODES.CRASH
          ),
        });
      }
    }

    push({ kind: 'done', exitCode: code });
  });

  // -------------------------------------------------------------------------
  // Generator drain loop
  // -------------------------------------------------------------------------
  while (true) {
    while (queue.length > 0) {
      const item = queue.shift()!;

      switch (item.kind) {
        case 'event':
          yield item.event;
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
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function isToolEvent(val: unknown): val is ToolEvent {
  if (typeof val !== 'object' || val === null) return false;
  const o = val as Record<string, unknown>;
  return (
    typeof o['type'] === 'string' &&
    typeof o['ts'] === 'string' &&
    typeof o['toolId'] === 'string' &&
    'payload' in o
  );
}

function makeErrorEvent(
  toolId: string,
  message: string,
  code: string
): ToolEvent {
  return {
    type: 'error',
    ts: new Date().toISOString(),
    toolId,
    payload: { message, code, recoverable: false },
  };
}
