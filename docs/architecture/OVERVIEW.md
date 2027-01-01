# Architecture Overview

How m-control is put together today, and [where it is going](#target-state). For the
rules, see
[`constraints.md`](constraints.md); for the wire protocol, see
[`execution-model.md`](execution-model.md); for the reasons, see the
[ADRs](../adr/).

## Shape

```
user
 │  mctl <init | list | run | doctor | rollback>
 ▼
apps/mctl  (@m-control/mctl)  ── the CLI: argument parsing, terminal output,
 │                                exit codes; bundled to dist/bundle/index.js
 │  imports
 ▼
packages/core  (@m-control/core) ── library: types, config, discovery,
 │                                   runner, event sinks
 │  spawns (one process per run)
 ▼
tools/<category>/<id>/  ── standalone processes in node | python |
                           powershell | dotnet, speaking Tool Protocol v1
```

- **Core coordinates, tools execute.** Core never embeds tool logic, and a tool
  never imports core; the protocol is the only coupling. A crash stays in the
  tool's process.
- **Adding a tool never touches core or mctl.** Discovery finds manifests; the
  config schema is open under `tools.*`.
- **One runner for every runtime** (ADR-0006). The runtime only picks the
  spawn command.

## Components

| Module | Responsibility |
|--------|----------------|
| `core/src/types.ts` | Every contract: `ToolManifest`, `ToolEvent`, `ToolRequest`/`RunContext`, `Runner`, `MControlConfig`, exit codes |
| `core/src/discovery.ts` | Recursively scans tools roots for `manifest.json`, validates each, returns `{ tools, errors }` |
| `core/src/config.ts` | Loads global + project config, extracts a tool's declared keys, resolves tools roots and run budgets, writes the initial config |
| `core/src/runner/` | `ProcessRunner`: spawn, write the request, parse NDJSON, enforce guardrails; `getRunner()`, `resolveSpawnCommand()` |
| `core/src/events.ts` | `EventSink` plus `ConsoleEventSink` (human) and `JsonEventSink` (`--json` passthrough) |
| `core/src/errors.ts` | `MControlError` hierarchy |
| `core/src/installation.ts`, `hub-place.ts` | Which copy of m-control runs, a checkout or an installed version, and where its hub lives |
| `core/src/hub-channel.ts` | The local channel to the hub: how `mctl` asks and stops it, and gets its credential |
| `mctl/src/commands/` | `init`, `list`, `run`, `doctor`, `hub`, `version`. `rollback` is in `scripts/launcher/` |
| `mctl/src/paths.ts` | Tools-root resolution for the CLI |

## Run flow

```
mctl run <id> k=v … [--json]
  1. load config            ~/.m-control/config.json (+ <cwd>/.m-control/config.json)
                            missing → "run mctl init"
  2. resolve tools roots    tools/ next to this mctl + paths.toolsRoots
                            (M_CONTROL_TOOLS_ROOT replaces both)
  3. discover + find <id>   invalid manifests → warnings, not failures
  4. build RunContext       declared config keys only, workspaceRoot = cwd
  5. resolve budget         timeouts.tools[id] | manifest.timeoutMs | timeouts.default | 30 s
  6. run                    spawn → stdin ToolRequest → stdout NDJSON → EventSink
  7. exit                   0 ok | 1 expected failure | 2 crash / guardrail
```

`mctl doctor` runs steps 1–3 without executing anything, then checks that each
runtime in use is on PATH and that every `requiredConfig` key is set.

## Shapes of tools

There is one kind of tool: a task that runs, reports and exits
([ADR-0010](../adr/0010-tool-kinds-task-app-artifact.md)). Long-running parts of the
control center are not tools (ADR-0015). One pattern has a name, the **generated
artifact**: a task that turns declarative specs into a device or app config. Today:

| Tool | Runtime | Shape |
|------|---------|-------|
| `hello-world`, `hello-python` | node, python | protocol reference |
| `agent-status` | node | task — reads local agent logs and APIs, reports |
| `stream-deck` | powershell | generated artifact — specs → Stream Deck profile, installed live |
| `logi-options` | python | generated artifact — specs → Options+ settings, applied to a running agent (ADR-0011) |
| `chrome-bridge` | node | task — installs a native messaging host for a Chrome extension (ADR-0014) |
| `yt-download` | node | task — downloads with binaries it installs itself |

Generated-artifact tools share a pattern: declarative specs in personal pack
directories outside the repo, a `check=true` dry run, backup before write, and
verification after.

## Target state

A resident hub joins the CLI, with a web dashboard. The hub does the work, and the
dashboard and the CLI are its clients. Everything above stays as it is: the hub runs
tools through `core`, over the same protocol, and the CLI needs no hub for what it
does today.

- Why: [ADR-0015](../adr/0015-control-center-a-hub-with-clients-in-this-monorepo.md)
- The parts, which of them exist, and who may import whom:
  [ROADMAP §3](../ROADMAP.md#3-target-architecture)
- In which order they come: [ROADMAP §4](../ROADMAP.md#4-phases)

## Local and cloud

Everything runs on the owner's machine, and that is the plan, not a stage: there
will be no cloud backend ([VISION.md](../VISION.md)). Tools may call cloud APIs, as
`agent-status` does. Config, including credentials, is a plaintext file in
`~/.m-control/`. The hub runs locally too (ADR-0015, `apps/hub/AGENTS.md`); reaching it from other
trusted devices is Phase 7 in [ROADMAP §4](../ROADMAP.md#4-phases).

## Distribution

`pnpm build` produces two self-contained files, `apps/mctl/dist/bundle/index.js` and
`apps/hub/dist/bundle/index.js` (ncc, ADR-0004). `scripts/install.ps1` /
`scripts/install.sh` copy them, together with `tools/`, to a folder of its own:
`~/.m-control/app/<version>-<commit>/`. `app/current.json` names the current
version and the one before it. `mctl`, `mm`, the Claude hooks and the native
messaging host start through launchers whose path never changes, so an update or
`mctl rollback` only replaces that file
([ADR-0016](../adr/0016-versioned-install-separate-from-the-checkout.md)). Then `after-switch.js` of
the new version does what is left: it refreshes the Chrome extension, and replaces a hub that runs by
the one of its version.

**Last updated:** 2026-12-29
