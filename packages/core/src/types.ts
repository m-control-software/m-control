/**
 * @m-control/core - Type definitions
 * Tool Protocol v1
 *
 * These types define the full contract between the orchestrator and tools.
 * Breaking changes require a new manifestVersion / configVersion and migration path.
 */

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

/** Supported runtimes for tool execution. */
export type ToolRuntime = 'node' | 'python' | 'dotnet' | 'powershell';

/**
 * Tool manifest - metadata descriptor read from tools/{category}/{tool}/manifest.json.
 *
 * `manifestVersion` is a literal type so TypeScript enforces the version
 * field is always explicitly set to the known constant (not just any number).
 */
export interface ToolManifest {
  /** Schema version. Increment when breaking changes are made to this interface. */
  manifestVersion: 1;
  /**
   * Unique tool identifier. kebab-case. Used in `mctl run <id>`. mctl does not
   * compare it with the name of the tool's folder.
   */
  id: string;
  /** Tool version. Semver by convention: mctl checks only that it is a string. */
  version: string;
  /** Human-readable display name. */
  name: string;
  /** One-line description shown in `mctl list`. */
  description: string;
  /** Runtime that executes the tool entry point. */
  runtime: ToolRuntime;
  /**
   * Path of the file to start, relative to the manifest's folder. Never the name
   * of a command: "MyTool.exe" is a file next to the manifest, not one in PATH.
   * Examples: "index.js", "main.py", "MyTool.exe"
   */
  entry: string;
  /**
   * Config keys this tool needs in order to work (dot-notation).
   *
   * Listing a key here is what makes it visible to the tool: the orchestrator
   * passes only the union of `requiredConfig` and `optionalConfig` in
   * `RunContext.config`, so a key the tool reads but never declares is always
   * undefined.
   */
  requiredConfig?: string[];
  /**
   * Config keys the tool reads when present but works without (dot-notation).
   *
   * Same delivery as `requiredConfig`; kept separate because `mctl doctor`
   * reports a missing required key as a failure, and never an optional one.
   */
  optionalConfig?: string[];
  /**
   * Wall-clock budget for one run, in milliseconds.
   *
   * The tool declares what it costs, because the author knows and the user
   * would otherwise only find out from a failed run. A user can still override
   * it per tool via config.timeouts. Omitted means the orchestrator default.
   */
  timeoutMs?: number;
  /** Optional tags for filtering / future UI grouping. */
  tags?: string[];
}

// ---------------------------------------------------------------------------
// Tool Protocol v1 - Event Stream
// ---------------------------------------------------------------------------

/**
 * Every event emitted to stdout (NDJSON) by a tool must include these fields.
 *
 * stdout = ONLY ToolEvent NDJSON lines.
 * Human-readable messages go into `log` events or stderr.
 */
export interface BaseEvent {
  /** Discriminant for the event union. */
  type: ToolEventType;
  /** ISO-8601 timestamp set by the tool at emission time. */
  ts: string;
  /**
   * The tool's own manifest.id. A tool must send it, but the runner checks only
   * that it is a string. Allows multiplexing in the future.
   */
  toolId: string;
  payload: unknown;
}

export type ToolEventType = 'started' | 'log' | 'result' | 'error';

/** Emitted immediately after the tool process initialises. */
export interface StartedEvent extends BaseEvent {
  type: 'started';
  payload: {
    /** Optional metadata the tool wants to surface at startup. */
    meta?: Record<string, unknown>;
  };
}

/** Structured log line. All human output must go through this, not raw stdout. */
export interface LogEvent extends BaseEvent {
  type: 'log';
  payload: {
    level: 'debug' | 'info' | 'warn' | 'error';
    message: string;
    /** Optional structured context. */
    data?: unknown;
  };
}

/**
 * The outcome of a successful run. A tool sends exactly one outcome, a `result`
 * or an `error`, as its last event; interim values go into `log` events. The
 * runner passes more outcomes on as they are, but a guardrail after the first
 * one only warns.
 */
export interface ResultEvent extends BaseEvent {
  type: 'result';
  payload: unknown;
}

/**
 * Emitted when the tool encounters an error.
 *
 * `recoverable: true`  -> user can fix (e.g. missing config, bad input)
 * `recoverable: false` -> bug or unrecoverable state; report to developer
 *
 * After an error event the tool should exit with code 1 (expected failure)
 * or 2+ (crash). Emitting an error event and exiting 0 is invalid.
 */
export interface ErrorEvent extends BaseEvent {
  type: 'error';
  payload: {
    message: string;
    /** Machine-readable error code. e.g. "CONFIG_MISSING", "AUTH_FAILED" */
    code?: string;
    recoverable: boolean;
  };
}

/** Discriminated union of all tool events. */
export type ToolEvent = StartedEvent | LogEvent | ResultEvent | ErrorEvent;

// ---------------------------------------------------------------------------
// Tool Protocol v1 - Request (stdin)
// ---------------------------------------------------------------------------

/**
 * Arbitrary input passed by the user / orchestrator to the tool.
 * Tools define their own input schema; the orchestrator passes it through.
 */
export type ToolInput = Record<string, unknown>;

/**
 * Context the orchestrator provides to every tool execution.
 * Written to the tool's stdin as part of ToolRequest.
 */
export interface RunContext {
  /** Tool ID being invoked. */
  toolId: string;
  /**
   * Relevant config slice for this tool.
   * Orchestrator extracts only what the tool's manifest declares, in
   * requiredConfig or optionalConfig. Tools receive a flat key-value map, not
   * the raw config structure.
   */
  config: Record<string, unknown>;
  /**
   * Absolute path to the workspace/project root.
   * Tools may use this to resolve relative paths.
   */
  workspaceRoot: string;
}

/**
 * The full request payload written to stdin.
 * Tools must read stdin to EOF and parse as JSON before executing.
 */
export interface ToolRequest {
  context: RunContext;
  input: ToolInput;
}

// ---------------------------------------------------------------------------
// Runner Interface
// ---------------------------------------------------------------------------

/**
 * Something a run reports that is not a ToolEvent.
 *
 * Treat `message` and `text` as untrusted: both can quote the tool's raw
 * output, which may hold secrets or terminal escape codes. Redact and escape
 * before storing or showing them.
 */
export type RunnerDiagnostic =
  | {
      /** A warning from the runner itself, e.g. malformed NDJSON on stdout. */
      kind: 'runner';
      /** ID of the tool this run executes. */
      toolId: string;
      /** Same scale as `log` events. The runner only reports `warn` today. */
      level: LogEvent['payload']['level'];
      /** One whole message, without `[runner:<id>]` or a trailing line break. */
      message: string;
    }
  | {
      /** Raw stderr output of the tool. */
      kind: 'tool-stderr';
      /** ID of the tool this run executes. */
      toolId: string;
      /**
       * A piece of the output as it arrived, NOT a whole line: it can hold
       * several lines, or start and end in the middle of one. It never splits
       * a UTF-8 character, so joining the pieces of a run gives the full text
       * (invalid UTF-8 becomes U+FFFD). `maxOutputBytes` does not limit it.
       */
      text: string;
    };

/** Options for one run: guardrails, and where its diagnostics go. */
export interface RunnerOptions {
  /**
   * Maximum execution time in milliseconds, counted until the tool process
   * itself exits. The run ends at most a few seconds later, even when a process
   * the tool started keeps its output open. More than 2^31-1 (about 24.8 days)
   * counts as 2^31-1, the most a timer can hold.
   * @default 30_000
   */
  timeoutMs?: number;
  /**
   * Maximum stdout bytes the runner will consume.
   * Excess stops the tool and triggers an `error` event.
   * @default 10_485_760 (10 MB)
   */
  maxOutputBytes?: number;
  /**
   * Maximum number of events the runner will relay.
   * Excess stops the tool and triggers an `error` event.
   * @default 10_000
   */
  maxEvents?: number;
  /**
   * Receives this run's diagnostics. When set, the runner writes nothing to
   * process.stderr for this run.
   *
   * Called synchronously, in order of arrival. It can still be called after
   * the event stream has ended or the consumer stopped reading it.
   *
   * If it throws (or returns a promise that rejects), the run goes on and the
   * callback keeps being called. The first failure is reported as a `log`
   * event of level `warn` in the event stream: after the tool's first event
   * and before the outcome (the first `result` or `error`). Only when the
   * outcome is the first event, or there is no event, does it come first. A
   * failure after the outcome is dropped, so handle errors in the callback
   * itself.
   * @default undefined - diagnostics are written to process.stderr
   */
  onDiagnostic?: (diagnostic: RunnerDiagnostic) => void;
}

/**
 * A discovered tool ready for execution - manifest + resolved filesystem paths.
 * Defined here (not in discovery.ts) to avoid circular dependency:
 * Runner interface lives in types.ts, and discovery.ts imports from types.ts.
 */
export interface ResolvedTool {
  manifest: ToolManifest;
  /** Absolute path to the directory containing manifest.json. */
  dir: string;
  /** Absolute path to the entry point (manifest.entry resolved from dir). */
  entryPath: string;
}

/**
 * Runner - the interface every runtime implementation must satisfy.
 *
 * Returns an AsyncIterable so consumers can stream events as they arrive,
 * enabling live output, early abort, and parallel execution. What a consumer
 * can rely on is in docs/architecture/execution-model.md, "Runner Interface".
 *
 * Leaving the stream (`break`, `return` or a throw inside `for await`) stops
 * the tool and every process it started, unless the tool has already exited.
 * It does not wait for them to be gone.
 *
 * This works only between two events. Calling `return()` on the iterator while
 * a `next()` is pending waits for that `next()`, so a silent tool runs on until
 * its next event or its timeout. There is no way to abort such a run yet.
 *
 * ProcessRunner is the implementation for all four runtimes. The runtime only
 * decides which command starts the tool.
 */
export interface Runner {
  run(
    tool: ResolvedTool,
    context: RunContext,
    input: ToolInput,
    options?: RunnerOptions
  ): AsyncIterable<ToolEvent>;
}

// ---------------------------------------------------------------------------
// Exit Codes (documented here as constants, enforced by runners)
// ---------------------------------------------------------------------------

export const EXIT_CODES = {
  /** Tool completed successfully. */
  SUCCESS: 0,
  /** Expected failure - tool emitted an error event and exited cleanly. */
  EXPECTED_FAILURE: 1,
  /** Crash - unhandled exception, OOM, signal, etc. Exit code >= this value. */
  CRASH_MIN: 2,
} as const;

/**
 * `error.payload.code` values the runner itself emits, as opposed to codes a
 * tool chooses. They mean the run did not end the way the protocol allows.
 */
export const RUNNER_ERROR_CODES = {
  TIMEOUT: 'RUNNER_TIMEOUT',
  MAX_OUTPUT_BYTES: 'RUNNER_MAX_OUTPUT_BYTES',
  MAX_EVENTS: 'RUNNER_MAX_EVENTS',
  /** Exit >= 2, killed by a signal, or a non-zero exit with no error event. */
  CRASH: 'TOOL_CRASH',
} as const;

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

/**
 * A single tool's config section. Tools define their own keys —
 * the orchestrator treats sections as opaque.
 */
export type ToolConfigSection = Record<string, unknown>;

/**
 * Global user config stored at ~/.m-control/config.json.
 * `configVersion` is a literal type for the same reason as manifestVersion.
 *
 * `tools` is an OPEN schema on purpose: adding a new tool must never require
 * a change to @m-control/core. Sections are keyed by tool section name
 * (usually the manifest id or a shared service name like "azdo").
 */
export interface MControlConfig {
  /** Schema version. Fail fast if this doesn't match expected version. */
  configVersion: 1;
  /** Per-tool config sections. Keys declared by a tool's manifest. */
  tools: Record<string, ToolConfigSection | undefined>;
  /** Orchestrator path configuration. */
  paths?: {
    /**
     * Absolute paths to further directories scanned for tool manifests, such
     * as a personal repo. The tools of the running mctl need no entry: they
     * always come first. Earlier roots win when tool ids collide.
     */
    toolsRoots?: string[];
  };
  /**
   * Per-runtime command overrides, e.g. { "python": "py" } on Windows.
   * Defaults are chosen per platform by the runner. Loading the config
   * checks only that this is an object: the runner throws a ConfigError when
   * the entry it needs is not a string, or is blank.
   */
  runtimes?: Partial<Record<ToolRuntime, string>>;
  /**
   * Wall-clock run budgets in milliseconds.
   *
   * `tools` is keyed by tool id and wins over everything, so a slow machine can
   * be accommodated without editing a manifest. `default` replaces the built-in
   * for tools that declare no budget of their own.
   */
  timeouts?: {
    default?: number;
    tools?: Record<string, number>;
  };
  /**
   * For each AI agent the config folders that are read, with the words of the user for them. It
   * counts only in the user config, and only the hub and `mctl doctor` read it: see
   * loadUserConfig(). Core knows no agent, so what it means is in packages/agents.
   */
  agents?: unknown;
}

export const CONFIG_VERSION = 1 as const;
export const MANIFEST_VERSION = 1 as const;
