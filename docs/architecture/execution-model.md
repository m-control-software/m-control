# Execution Model — Tool Protocol v1

How the orchestrator discovers, invokes, and processes output from tools.

> **Decision reference:** [ADR-0003](../adr/0003-ndjson-protocol.md) — why NDJSON over stdin/stdout

---

## Overview

```
mctl run <id>
     │
     ▼
[Config] load ~/.m-control/config.json, with the project's on top
     │  gives: the tools roots, runtimes, timeouts
     ▼
[Discovery] scan each tools root for manifest.json, stopping at each
     │      tool's directory, and find <id>
     │  reads: the whole manifest
     ▼
[Context] take the keys this tool declares out of the config
     │    (manifest.requiredConfig + manifest.optionalConfig)
     ▼
[Runner] spawn child process
     │  writes: ToolRequest JSON → stdin
     │  reads:  ToolEvent NDJSON ← stdout (line by line)
     │  reads:  raw text ← stderr (logged, not parsed)
     ▼
[EventSink] renders events → terminal (or passthrough with --json)
     │
     ▼
exit code of mctl → 0 ok / 1 expected failure / 2 crash or guardrail
```

---

## Tool Protocol v1

### Channels

| Channel | Direction | Format | Purpose |
|---------|-----------|--------|---------|
| `stdin` | orchestrator → tool | Single JSON object | `ToolRequest` (context + input) |
| `stdout` | tool → orchestrator | NDJSON (one event per line) | `ToolEvent` stream |
| `stderr` | tool → orchestrator | Raw text | Diagnostic logs, stack traces |
| Exit code | tool → OS | Integer | `0` success / `1` expected failure / `≥2` crash |

**Critical rule:** `stdout` is exclusively NDJSON `ToolEvent` lines.  
All human-readable messages must be `log` events or go to `stderr`.  
A tool emitting raw text to stdout breaks the orchestrator's parser.

---

### stdin — ToolRequest

Written once by the orchestrator before the tool starts executing.  
Tools must read stdin to EOF, then parse as JSON.

```typescript
interface ToolRequest {
  context: RunContext;
  input: ToolInput;   // arbitrary, tool-defined
}

interface RunContext {
  toolId: string;
  config: Record<string, unknown>; // flat key-value, e.g. { "azdo.token": "..." }
  workspaceRoot: string;           // absolute path mctl was invoked from (cwd)
}
```

**Example:**
```json
{
  "context": {
    "toolId": "azdo-pr-review",
    "config": {
      "azdo.token": "pat-xxxx",
      "azdo.organization": "myorg"
    },
    "workspaceRoot": "/home/user/projects/myrepo"
  },
  "input": {
    "prId": 42
  }
}
```

---

### stdout — ToolEvent NDJSON stream

Every line is a complete JSON object. No partial lines. No blank lines.

```typescript
interface BaseEvent {
  type: 'started' | 'log' | 'result' | 'error';
  ts: string;       // ISO-8601, set by the TOOL at emission time
  toolId: string;   // must match manifest.id
  payload: unknown;
}
```

#### Event types

A tool sends exactly one **outcome**, a `result` or an `error`, as its last
event. Interim values go into `log` events. The runner does not enforce this:
more outcomes are passed on as they are, but a guardrail after the first one only
warns, so a tool that is then cut off looks finished.

**`started`** — emitted immediately after tool init, before any work:
```json
{"type":"started","ts":"2025-02-25T10:00:00.000Z","toolId":"hello-world","payload":{}}
```

**`log`** — structured human output:
```json
{"type":"log","ts":"...","toolId":"hello-world","payload":{"level":"info","message":"Fetching PR #42"}}
```
Levels: `debug | info | warn | error`

**`result`** — the outcome of a successful run:
```json
{"type":"result","ts":"...","toolId":"hello-world","payload":{"review":"LGTM"}}
```

**`error`** — the outcome of a failed run:
```json
{"type":"error","ts":"...","toolId":"hello-world","payload":{"message":"PAT expired","code":"AUTH_FAILED","recoverable":true}}
```
`recoverable: true` = user can fix  
`recoverable: false` = bug, should be reported

---

### Exit codes

| Code | Meaning | Expected events |
|------|---------|-----------------|
| `0` | Success | `started`, optional `log`s, `result` |
| `1` | Expected failure | `started`, optional `log`s, `error` |
| `≥2` | Crash | Anything or nothing — treat as unrecoverable |

The runner adds a `TOOL_CRASH` error event, also after a `result` or `error`
of the tool (except exit `1` after an `error`), when a tool ends with `≥2`, is
killed by a signal, or exits non-zero without an `error` event of its own. The
last case is what an uncaught exception looks like in node and python: exit
`1` and nothing on stdout.

**What `mctl run` returns to the shell** is derived from the events, so scripts
and macros can rely on it (`exitCodeForEvent` in `packages/core/src/events.ts`):

| Code | When |
|------|------|
| `0` | No `error` event. A tool that only logged a problem still succeeded. |
| `1` | The tool emitted an `error` event, or mctl could not start the run (unknown tool, invalid config, missing interpreter). |
| `2` | The runner emitted the error: `TOOL_CRASH`, or a guardrail (`RUNNER_*`). |

---

## Runner Guardrails

| Guardrail | Default | Behaviour when hit |
|-----------|---------|-------------------|
| `timeoutMs` | 30,000ms | tool tree stopped → `RUNNER_TIMEOUT` error event |
| `maxOutputBytes` | 10 MB | tool tree stopped → `RUNNER_MAX_OUTPUT_BYTES` error event |
| `maxEvents` | 10,000 | tool tree stopped → `RUNNER_MAX_EVENTS` error event |

"Tool tree stopped" means the tool **and every process it started**
(`packages/core/src/runner/kill-tree.ts`): on Windows `taskkill /T /F`
(TerminateProcess for each, so no cleanup runs); elsewhere SIGTERM to the tool
and to each descendant found in a `ps` snapshot taken just before. A process
that must outlive the run must therefore not be a descendant of the tool
(`constraints.md` §4).

When the tool has already reported its outcome, a guardrail still stops it, but
adds no `error` event; the reason is a warning in the diagnostics.

`maxOutputBytes` and `maxEvents` can also be hit after the tool has exited, by
what is left in the output. If the runner already knew of the exit, the exit code
still counts: a `TOOL_CRASH` follows the tool's own outcome, but never the
guardrail's `error` event. An exit that comes after the runner stopped the tool
is not a crash, whatever its code.

### When a run ends

The tool's own exit decides the outcome, and `RUNNER_TIMEOUT` cannot come after
it. The runner then reads what is left in the output. If a process the tool
started still holds that output open, the run ends after half a second anyway,
with a warning; the process is not killed. It loses its output, though, so give
a process that must live on its own stdout and stderr (or none).

After a guardrail stops a tool, the run ends within about two seconds, even if
the tool or a child of it survived. A warning says so when the tool itself did
not exit, when its children could not be stopped, or when a child still holds the
output open. Not every survivor is noticed: on Linux and macOS, a child that
ignores SIGTERM and does not hold the output lives on without a warning.

### Resolving `timeoutMs`

The 30s default suits a tool that calls an API. It does not suit one that
renders 93 icons or drives a desktop app, so the budget is per tool.
`mctl run` resolves it highest-precedence first:

| Source | Meaning |
|--------|---------|
| `config.timeouts.tools["<id>"]` | the user's decision for this tool, on this machine |
| `manifest.timeoutMs` | what the tool author measured it to cost |
| `config.timeouts.default` | the user's blanket preference |
| built-in `30_000` | |

A manifest budget wins over `timeouts.default`: the default covers tools that
never said what they need, it is not a cap on the ones that did.

A zero budget would kill every run instantly, so only a positive finite number
is a budget. A manifest with any other `timeoutMs` is rejected at discovery. In
the config, any other value counts as not set, and the next source in the table
is used. The same holds when the project config is merged over the user's: such a
value in the project, or a whole `timeouts` that is not an object, does not hide
the user's limits.

The runner takes a budget above 2^31-1 ms (about 24.8 days) for 2^31-1, the most
a Node.js timer can hold.

---

## Runner Interface

```typescript
interface Runner {
  run(
    tool: ResolvedTool,        // manifest + absolute dir + entryPath
    context: RunContext,
    input: ToolInput,
    options?: RunnerOptions,
  ): AsyncIterable<ToolEvent>;
}
```

What a consumer of `run()` can rely on:

- **The runner never adds a second outcome.** An outcome is a `result` or
  `error` event. The one exception is a tool that ends badly after its outcome:
  a `TOOL_CRASH` follows, and it overrides what came before. It never follows the
  `error` event of a guardrail.
- **The first outcome of a tool that follows the protocol is its only one.** The
  runner does not check that. If a tool sends more, they are passed on as they
  are, and a guardrail that then cuts it off shows only as a warning.
- **A run can end without an outcome**: a tool that exits `0` and says nothing.
  The stream then just ends.
- **The iteration throws** only when the tool could not be started: a
  `RunnerError`, or a `ConfigError` when the `runtimes` entry for the tool's
  runtime is not a string or is blank. (A `runtimes` that is not an object never
  gets this far: `loadConfig` refuses it.) A tool that exits without reading its
  input is not an error of the run: that is one warning, and the tool's own events
  and exit code count.
- **Nothing from the tool follows an `error` event of a guardrail.**
- **Leaving the stream stops the tool** and its children, like a guardrail does,
  unless the tool has already exited. So read to the end if the tool should
  finish on its own, also after its `result`. A `return()` during a pending
  `next()` waits; see the comment on `Runner` in `packages/core/src/types.ts`.

`getRunner(manifest, runtimes)` returns a `ProcessRunner` for every runtime;
`resolveSpawnCommand` is the only runtime-specific part (see
`openspec/specs/tool-manifest/spec.md` → "Requirement: The runtime decides how the tool is started").

### Diagnostics

The runner's own warnings (malformed NDJSON, a failed stdin write, a process
tree it could not stop) and the tool's stderr are not events. By default both
go to `process.stderr`, warnings as `[runner:<id>] …` lines and tool stderr as
the same bytes; `mctl run` relies on that.

A consumer that runs many tools at once passes `options.onDiagnostic`, per run.
It then receives each one as a `RunnerDiagnostic` (`kind: 'runner'` or
`'tool-stderr'`), and the runner writes nothing to `process.stderr` for that
run. The comments on both types in `packages/core/src/types.ts` say what a
piece of stderr is, when a diagnostic can arrive late, and what happens when
the callback fails. Treat the text as untrusted: it quotes raw tool output.

---

## CLI Modes

```bash
# Pretty-print (default)
mctl run hello-world

# NDJSON passthrough — for piping / scripting
mctl run hello-world --json

# Tool input: bare key=value pairs become ToolRequest.input (values are strings)
mctl run hello-world name=Michal
```

`--flags` are consumed by mctl (`--json` is the only one today) and never reach
the tool. A tool takes options from `input`, never from argv: `check=true`,
not `--check`.

---

## Tool Implementation Checklist

- [ ] Read all of stdin, parse as `ToolRequest` JSON
- [ ] Emit `started` event before doing any work
- [ ] All human output → `log` events or stderr (never raw stdout)
- [ ] Emit exactly one outcome, as the last event: `result` on success, `error` on expected failure
- [ ] Set `ts` (ISO string) and `toolId` in every event
- [ ] Exit 0 / 1 / ≥2 appropriately

---

## Related Docs

- [Architecture Overview](OVERVIEW.md) — components and the full `mctl run` flow
- [ADR-0003](../adr/0003-ndjson-protocol.md) — protocol design rationale
- [ADR-0002](../adr/0002-monorepo-workspaces.md) — monorepo structure

---

**Last updated:** 2026-12-25 — the diagram shows the config before discovery  
**Supersedes:** Previous temp-file-based execution model (`docs/archive/plugin-contract.md`)
