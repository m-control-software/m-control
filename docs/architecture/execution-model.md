# Execution Model — Tool Protocol v1

How a run works inside, and why. **What** a tool, a script or a user can rely on is
in the specs, and only there:

| Question | Spec |
|----------|------|
| What a tool reads, writes and exits with; the limits of a run | [tool-protocol](../../openspec/specs/tool-protocol/spec.md) |
| What `manifest.json` says | [tool-manifest](../../openspec/specs/tool-manifest/spec.md) |
| Where tools are found | [tool-discovery](../../openspec/specs/tool-discovery/spec.md) |
| What a tool sees of the config; the time budget | [config](../../openspec/specs/config/spec.md) |
| Arguments, output and exit code of `mctl run` | [cli](../../openspec/specs/cli/spec.md) |

The types are in `packages/core/src/types.ts`. Why NDJSON over stdin and stdout:
[ADR-0003](../adr/0003-ndjson-protocol.md).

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

The rules are in [tool-protocol](../../openspec/specs/tool-protocol/spec.md). This is
what the messages look like, and why some rules are as they are.

### stdin — ToolRequest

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
    "prId": "42"
  }
}
```

### stdout — ToolEvent NDJSON stream

```json
{"type":"started","ts":"2025-02-25T10:00:00.000Z","toolId":"hello-world","payload":{}}
{"type":"log","ts":"...","toolId":"hello-world","payload":{"level":"info","message":"Fetching PR #42"}}
{"type":"result","ts":"...","toolId":"hello-world","payload":{"review":"LGTM"}}
```

A failed run ends with an `error` in place of the `result`:

```json
{"type":"error","ts":"...","toolId":"hello-world","payload":{"message":"PAT expired","code":"AUTH_FAILED","recoverable":true}}
```

The tool sets `ts`, at the time it sends the event.

Why exactly one outcome, when the runner does not enforce it: a guardrail after the
first outcome only warns, so a tool that sends a `result` early and is then cut off
looks finished.

### Exit codes

Why a non-zero exit without an `error` event counts as a crash: that is what an
uncaught exception looks like in node and python, exit `1` and nothing on stdout.

`mctl run` derives its own exit code from the events, not from that of the tool, so
scripts and macros can rely on it (`exitCodeForEvent` in
`packages/core/src/events.ts`). The codes are in
[cli](../../openspec/specs/cli/spec.md) → "Requirement: The exit code of run".

---

## Runner Guardrails

The limits, their error codes and what a stop covers are in
[tool-protocol](../../openspec/specs/tool-protocol/spec.md) → "Requirement: A run has limits",
"Requirement: Stopping covers what the tool started" and
"Requirement: A stop that leaves something behind is reported".

How a tool and what it started are stopped (`packages/core/src/runner/kill-tree.ts`):
on Windows with `taskkill /T /F`, which is TerminateProcess for each, so no cleanup
runs; elsewhere with SIGTERM to the tool and to each descendant found in a `ps`
snapshot taken just before. A process that must outlive the run must therefore not be
a descendant of the tool (`constraints.md` §4).

`maxOutputBytes` and `maxEvents` can also be hit after the tool has exited, by
what is left in the output. If the runner already knew of the exit, the exit code
still counts: a `TOOL_CRASH` follows the tool's own outcome, but never the
guardrail's `error` event. An exit that comes after the runner stopped the tool
is not a crash, whatever its code.

### When a run ends

When the tool exits, not when its output closes:
[tool-protocol](../../openspec/specs/tool-protocol/spec.md) →
"Requirement: A run ends when the tool exits".

If a process the tool started still holds the output open, the run ends half a second
after the exit, with a warning. The process loses that output, so give a process that
must live on its own stdout and stderr (or none).

### Resolving `timeoutMs`

The order of the sources and what counts as usable are in
[config](../../openspec/specs/config/spec.md) → "Requirement: The time budget of a run" and
"Requirement: A project cannot hide a time limit with an unusable one".

- The 30s default suits a tool that calls an API. It does not suit one that renders
  93 icons or drives a desktop app, so the budget is per tool.
- A manifest budget wins over `timeouts.default`: the default covers tools that
  never said what they need, it is not a cap on the ones that did.
- Only a positive finite number is a budget, because a zero budget would kill every
  run instantly.
- The cap of 2^31-1 ms (about 24.8 days) is the most a Node.js timer can hold.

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

Why a tool gets no `--flags`: they belong to `mctl`. A tool takes `check=true`, not
`--check`. The rules are in [cli](../../openspec/specs/cli/spec.md) →
"Requirement: Pairs become the input" and "Requirement: Other arguments of run are ignored".

---

## Related Docs

- [Architecture Overview](OVERVIEW.md) — components and the full `mctl run` flow
- [ADR-0003](../adr/0003-ndjson-protocol.md) — protocol design rationale
- [ADR-0002](../adr/0002-monorepo-workspaces.md) — monorepo structure

---

**Last updated:** 2026-12-26 — rules that a spec has are links now  
**Supersedes:** Previous temp-file-based execution model (`docs/archive/plugin-contract.md`)
