# m-control — Agent Guide

Canonical working rules for every AI coding agent (Claude Code, Codex, Cursor,
Copilot, …) and the shortest accurate description of the repo for humans.
`CLAUDE.md`, `.cursor/rules/m-control.mdc` and `.github/copilot-instructions.md`
point here. When a rule changes, change it **here**, not in the pointers.

How the repo stays deterministic, in order of preference: a **script** does
the mechanical work (`pnpm new:tool`, `new:adr`, `release`), a **check** in
`pnpm verify` catches what a script can't prevent, and only what neither can
cover is a rule written here. When you are about to add a rule, first ask
whether it can be a check.

## What this is

A personal CLI orchestrator (`mctl`) that discovers and runs standalone tool
processes, growing into a personal control center for one developer's working
day (ADR-0015). It is a personal tool, not a product (`docs/VISION.md`).

| Path | What it is |
|------|------------|
| `packages/core` | `@m-control/core` — runtime library: types, discovery, config, runner, event sinks. No CLI concerns. Public API = `src/index.ts`. |
| `apps/mctl` | `@m-control/mctl` — the CLI (`init`, `list`, `run`, `doctor`). Bundled by ncc into `apps/mctl/dist/bundle/index.js`. |
| `tools/<category>/<id>/` | Standalone tool processes in any runtime. **Not** npm packages, not in workspaces. |
| `templates/node-tool`, `templates/python-tool` | What `pnpm new:tool` copies. Changing one changes every future tool. |
| `test-support/` | Shared Vitest helpers for tool tests (`runTool`, `expectProtocol`), imported as `@m-control/test-support` — a Vitest/tsconfig alias, not a package. |
| `test/` | Repo-wide tests: every tool's conformance, the scaffolder, docs. |
| `scripts/` | `verify.mjs` (= CI), `boundaries.mjs` + `boundary-rules.mjs`, `openspec.mjs`, `specs.mjs`, `smoke.mjs`, `smoke-install.mjs`, `backlog.mjs`, `new-tool.mjs`, `new-adr.mjs`, `release.mjs`, `setup-linters.mjs`, `lint-powershell.ps1`; the installers `install.ps1` / `install.sh`, which call `install.mjs` to build and install, and `launcher/`, what it puts outside of a version. |
| `docs/` | ADRs, architecture, project context. Index: `docs/README.md`. |
| `openspec/` | `specs/`: what the system does today, per capability. `changes/`: proposals. |
| `.claude/` | Skills (procedures, see below), the verifier agent and hook scripts, shared with Cursor via `.cursor/hooks.json`. |

Tools today: `hello-world` (node) and `hello-python` (python) as protocol
references; `agent-status` (node) — dashboard of AI coding-agent sessions;
`stream-deck` (powershell) — Stream Deck profiles from `*.deck.json` specs;
`logi-options` (python) — MX Master 4 profiles and Actions Ring items from `*.logi.json` specs;
`yt-download` (node) — YouTube video/mp3 downloads via pinned, checksum-verified
yt-dlp + ffmpeg that `action=setup` installs outside the repo;
`chrome-bridge` (node) — Chrome extension + native messaging host that runs
allowlisted browser actions (YouTube tab → mp3) through mctl.

## Commands

Always from the repo root (never `pnpm install` inside a package):

```bash
pnpm install
pnpm verify                 # everything CI checks, in CI order — the definition of green
pnpm verify --from=test     # resume after fixing a failed step (--only=<step> runs one)
pnpm build                  # core first, then mctl (mctl compiles against core/dist)
pnpm typecheck              # workspaces + all tests; needs core built first
pnpm lint                   # ESLint + Prettier on all TS/JS
pnpm boundaries             # who may import whom; the rules: scripts/boundary-rules.mjs
pnpm openspec <command>     # OpenSpec without telemetry or writes to your home; where a skill says `openspec`, run this
pnpm specs                  # every spec and open change in openspec/ is valid
pnpm format                 # fix formatting
pnpm test                   # Vitest: packages/*/test, tools/**/test, test/
pnpm smoke                  # the built bundle end to end, in a throwaway HOME
pnpm new:tool --id=… --category=… --runtime=node|python --description="…"
pnpm new:adr --title="…"
pnpm backlog                # progress and what can start; also next, show, prompt, set, check
pnpm release --version=X.Y.Z   # on main only; see the release skill
pnpm setup:linters          # ruff + PSScriptAnalyzer at the versions in linters.json
node apps/mctl/dist/bundle/index.js <init|list|run|doctor>
scripts/install.ps1         # install this commit for daily use (install.sh on Linux, macOS)
mctl rollback               # back to the version installed before; `mctl --version` shows which
```

The installed `mctl` is a copy of one commit (ADR-0016), so nothing you do in a
checkout changes the tools in use. To try a change, run the bundle of the
checkout as above: it uses the tools of the checkout. Install only when the user
asks. Never edit files in `~/.m-control/app`.

pnpm is pinned in `package.json` (`packageManager`) and nowhere else; pnpm 10 and
newer switch to that version by themselves. Its settings, with their reasons, are
in `pnpm-workspace.yaml`:

- `node_modules` is strict: a package can import only what its own `package.json`
  or the root's declares. Declare what is missing where it is used; never hoist.
- A new version must be public for 7 days, and install scripts of dependencies do
  not run. An exception names the exact version, or the package, and the reason.
- Only `pnpm verify` installs dependencies, with a frozen lockfile. No other
  script does it first: after a pull that changes them (`pnpm-lock.yaml`), run
  `pnpm install`.
- Scripts take their arguments as they are (`pnpm verify --from=test`). Don't put
  `--` before them: pnpm passes it on, and the script refuses it.

When `node --version` is older than `.nvmrc`, put a matching Node first in PATH
in every command (cloud images have one in `/opt/node<major>/bin`): pnpm refuses
to install on an older one.

CI runs `scripts/verify.mjs` and nothing else, so `pnpm verify` passing locally
is the bar before pushing. Its steps: install `--frozen-lockfile`, build core,
typecheck (workspaces, plus every test file via the root `tsconfig.json`),
lint (ESLint + Prettier on all TS/JS including tools and scripts), boundaries
(dependency-cruiser checks every import against the table in `docs/ROADMAP.md`
§3; a new folder under `packages/` or `apps/` fails until it has a rule),
specs (`openspec validate --all --strict`; no spec at all fails too),
lint-python (ruff, `ruff.toml`), lint-powershell (PSScriptAnalyzer checks every `.ps1`
against Windows PowerShell 5.1), test, build, `scripts/smoke.mjs`, then
`scripts/smoke-install.mjs`. The
Python and PowerShell linters are pinned in `linters.json` and installed by
`pnpm setup:linters`; locally a missing one is skipped with a warning, in CI
it fails. The smoke test runs the bundle in a throwaway HOME (it never touches
your real config): `--help`,
`init`, `list`, `doctor` must fail on the fresh config, then pass once every
tool's `<tool>/test/smoke-config.json` is merged in, then `run hello-world` and
`run hello-python`. A tool with `requiredConfig` must ship
`<tool>/test/smoke-config.json` supplying those keys (`${toolDir}` expands to the
tool's directory). `smoke-install.mjs` installs the build from a copy of the
checkout, also into a throwaway HOME: the tools, the Claude hook and the Chrome
host must work without that checkout, and a rollback must go back. Add a new check to `verify.mjs`, never only to the workflow.

## Contracts (source of truth: `packages/core/src/types.ts`)

**Manifest** — `tools/<category>/<id>/manifest.json`, validated at discovery
(`validateManifest` in `packages/core/src/discovery.ts`):

- Required: `manifestVersion: 1`, `id` (kebab-case, unique), `version`, `name`,
  `description`, `runtime` (`node` | `python` | `powershell` | `dotnet`), `entry`
  (path relative to the manifest).
- Optional: `requiredConfig`, `optionalConfig` (arrays of dot-paths),
  `timeoutMs` (positive number), `tags`.
  `tags` is an array of strings.
- An invalid manifest is skipped with a warning; it never breaks discovery.
  `packages/core/test/repo-manifests.test.ts` fails CI for any invalid
  manifest in `tools/` or `templates/`.
- `packages/core/schemas/manifest.v1.schema.json` is the JSON Schema of the
  same rules (VS Code validates manifests with it); `test/manifest-schema.test.ts`
  fails when it and `validateManifest` disagree.

**Tool Protocol v1** — full spec in `docs/architecture/execution-model.md`:

- stdin: one JSON `ToolRequest` `{ context: { toolId, config, workspaceRoot }, input }`.
  Read to EOF before doing anything.
- stdout: NDJSON `ToolEvent` lines **only** (`started` → `log`* → `result` | `error`),
  each with `type`, `ts` (ISO-8601), `toolId`, `payload`. Anything human-readable
  goes in `log` events or stderr. Exactly one outcome (`result` or `error`), as
  the last event; interim values are `log` events.
- Exit: `0` success, `1` expected failure (after an `error` event), `≥2` crash.
  `error.payload.recoverable`: `true` = the user can fix it, `false` = a bug.
- `mctl run` returns the same scale to the shell: `0` success, `1` after an
  `error` event (or when mctl could not start the run), `2` when the tool
  crashed or a guardrail stopped it before its outcome. A non-zero exit with
  no `error` event counts as a crash.
- `mctl run <id> k=v …` puts bare `key=value` pairs into `input` as **strings**.
  `--flags` are consumed by mctl and never reach the tool — tools take options
  from `input` (e.g. `check=true`), never from argv.
- `workspaceRoot` is the directory mctl was invoked from.

**Config** — `~/.m-control/config.json`, optionally merged with
`<cwd>/.m-control/config.json` (project wins per key). `configVersion: 1`.

- `tools` is an **open schema**: a tool adds its own section (`tools.<id>.*`).
  Never add tool-specific types or keys to core.
- A tool receives only the keys its manifest declares in `requiredConfig` +
  `optionalConfig`, as a flat map keyed by the dot-path (`"azdo.token"`),
  resolved against the `tools` section. An undeclared key is always undefined.
- Nothing enforces `requiredConfig` at run time; `mctl doctor` reports missing
  required keys. Tools must still fail with a recoverable `error` event when a
  key they need is empty.
- `runtimes` overrides interpreter commands per machine (e.g. `{ "python": "py" }`).
  An entry that is not a string, or is blank, is an error for every tool of that
  runtime; a `runtimes` that is not an object is an error for every tool. `null`
  counts as not set for both.
- `timeouts` sets run budgets. Precedence, highest first: `timeouts.tools[<id>]`,
  `manifest.timeoutMs`, `timeouts.default`, built-in 30 000 ms. A value that is
  not a positive number counts as not set, also when the layers are merged.
  Other guardrails: 10 MB of stdout, 10 000 events.

**Discovery** — the tools roots are the `tools/` next to the running mctl (of its
checkout, or of its installed version), then `paths.toolsRoots` in config. When
two roots hold the same tool id, the first wins and the other is reported.
`M_CONTROL_TOOLS_ROOT` (several paths joined by the OS path delimiter) replaces
all of them. The same directory in two spellings counts once. Discovery is automatic; there is no registration step. A directory
holding `manifest.json` is a tool, and discovery never descends into it: files
below it (a browser extension's own `manifest.json`) belong to the tool.

**Runtimes** — one `ProcessRunner` for all of them; the runtime only changes the
spawn command (`resolveSpawnCommand`): node → the running Node binary; python →
`python` (Windows) / `python3`; powershell → `powershell` (Windows PowerShell
5.1) / `pwsh`; dotnet → `dotnet <x.dll>` or the executable itself.

## Adding a tool

The `add-tool` skill runs this procedure with its design gate; other agents
read `.claude/skills/add-tool/SKILL.md`.

1. Scaffold — never copy by hand:
   `pnpm new:tool --id=<kebab-id> --category=<kebab> --runtime=<node|python> --description="…"`.
   It fills the id everywhere, adds a protocol test and a CHANGELOG entry.
   `--dry-run` shows the plan. PowerShell has no template: copy the closest
   existing tool.
2. Edit `manifest.json`: config keys, `timeoutMs`, tags. The node and python
   templates read their id and `requiredConfig` from the manifest and fail with
   a recoverable `CONFIG_MISSING` error by themselves, so declaring a key is
   enough for the tool to enforce it.
3. Implement the entry following Tool Protocol v1. Emit `started` first; wrap
   everything so an unexpected exception still ends in an `error` event. Throw
   `ToolFailure(message, code, recoverable)` for expected failures.
4. Runtime conventions:
   - node: plain `.js`, no build step, no TypeScript, no dependencies: an
     installed copy has no `node_modules`.
   - python: `main.py`, standard library only, Python 3.10+.
   - powershell: must parse and run under **Windows PowerShell 5.1** (no
     ternaries, no `??`, no PS7-only cmdlets); that is what `powershell` spawns
     on Windows.
5. Tests go in `tools/<category>/<id>/test/*.test.ts`, spawn the tool through
   `runTool` from `@m-control/test-support`, and assert with `expectProtocol`.
   Tests that need Windows or an installed app skip themselves elsewhere. CI
   runs on Ubuntu and Windows, with no apps installed — keep a
   platform-independent test for anything that can be checked without them. A
   tool with `requiredConfig` also ships `<tool>/test/smoke-config.json` (see
   "Commands").
6. Write the `README.md` (the scaffold has one): usage, config keys, external
   dependencies. The README is where config keys are documented — `mctl init`
   writes no tool sections. Add the tool to "Tools today" above.
7. Personal or client data (packs, names, paths) never goes into this repo. It
   lives in directories the user points the tool at via config (e.g.
   `tools.logi-options.packDirs`).
8. Something outside m-control that has to start a file of the tool (a hook, a
   native messaging host) gets `~/.m-control/app/launch.js <path from the root>`,
   never the tool's own folder: that one changes with every version. A hook gets
   `launch.js --hook <path>`: then a broken install is silent and exits with 0.
9. `pnpm verify`.

## Procedures (skills)

Multi-step procedures live as skills in `.claude/skills/<name>/SKILL.md`
(the open Agent Skills format). Claude Code, GitHub Copilot (cloud agent, code
review, CLI, VS Code, JetBrains) and Cursor all load skills from that directory
by themselves; any other agent should read the matching `SKILL.md` and follow
it. Skills hold the judgment and the approval gates;
mechanical steps are scripts they call. `test/docs.test.ts` fails when a skill
is missing from this list.

| Skill | Use it to | Script it drives |
|-------|-----------|------------------|
| `add-tool` | Design, scaffold, implement, test and document a new tool. | `pnpm new:tool` |
| `change-contract` | Change the manifest, protocol, config, discovery or CLI surface. | — |
| `write-adr` | Record a decision, or change an ADR's status. | `pnpm new:adr` |
| `release` | Cut and tag a version (the known-good state, ADR-0012). | `pnpm release` |
| `author-deck-profile` | Write or change Stream Deck specs (`*.deck.json`) and apply them. | `mctl run stream-deck` |
| `author-logi-profile` | Write or change MX Master 4 profiles (`*.logi.json`) and apply them. | `mctl run logi-options` |
| `orchestrate` | Hold the plan: choose the next item, write prompts for other sessions, check and merge their work. | `pnpm backlog` |
| `implement-item` | Implement one backlog item, or fix findings on it, and hand it over. | `pnpm backlog show` |
| `verify-item` | Judge independently whether a branch delivers its item. | `pnpm backlog show` |
| `openspec` | Start here for OpenSpec when no skill below fits. | `pnpm openspec` |
| `openspec-explore` | Think a change through before proposing it. | `pnpm openspec` |
| `openspec-propose` | Write a change: proposal, design, delta specs, tasks. | `pnpm openspec` |
| `openspec-update-change` | Revise the plan of a change. | `pnpm openspec` |
| `openspec-apply-change` | Implement the tasks of a change. | `pnpm openspec` |
| `openspec-sync-specs` | Merge a change's delta specs and keep it open. | `pnpm openspec` |
| `openspec-archive-change` | Finish a change and archive it. | `pnpm openspec` |

The `openspec*` skills are generated; how to update them is in `.claude/skills/README.md`.

**Roles.** Work on the backlog runs in separate sessions: one orchestrator, and
one implementer, fixer or verifier per item. The role is the skill a session is
told to use; the prompts come from `pnpm backlog prompt <id> --role=…`. This
works the same locally and in the cloud, because all state is in `BACKLOG.md`
and git. `.claude/agents/verifier.md` lets Claude Code run the verifier as a
subagent with a fresh context. A session without a role simply does what the
user asks.

## Code rules

- Throw the error hierarchy from `@m-control/core` (`ConfigError`,
  `ManifestError`, `DiscoveryError`, `RunnerError`, `RunnerGuardrailError`,
  `NotImplementedError`), never a raw `Error`. Messages say what to do next.
- Never swallow an error: rethrow with context, or surface it as a warning.
- `packages/core`: no `console.*`, no `process.exit`, no `process.argv`.
  Terminal writes stay in the `EventSink` implementations and the runner's
  stderr forwarding (see `docs/architecture/constraints.md` §1).
- `apps/mctl`: tool events are rendered only through an `EventSink`
  (`createEventSink`). Command output of mctl itself (`list`, `doctor`, `init`,
  usage errors) is plain console output — that is the CLI's UI.
- Who may import whom: `pnpm boundaries`. A new public export of core goes
  through `packages/core/src/index.ts`.
- No hardcoded paths: `path.join`/`path.resolve`, config, or env. Must work on
  Windows (primary) and Linux.
- A breaking change to `ToolManifest` or `MControlConfig` needs a new
  `manifestVersion`/`configVersion` and a migration path. Additive optional
  fields don't.
- TypeScript strict; `any` only with a comment saying why. Prettier formats;
  ESLint must pass.

## Decisions and docs

- What to work on next, and the status of every item: `BACKLOG.md` (the only
  place status is kept; read it with `pnpm backlog`). Phases, target architecture and open decisions:
  `docs/ROADMAP.md`.
- Architectural decisions get an ADR in `docs/adr/`: `pnpm new:adr` (the
  `write-adr` skill). ADR-0009 says what belongs in this repo, in the personal
  one, or with the client.
  ADR-0010 says why the manifest has no `kind`, `visibility` or `requires`.
  ADR-0015 is the architecture of the hub, the dashboard and the CLI.
  ADR-0016 is how an install is separate from the checkout.
- Where to update what, when you change it:
  - a contract (manifest, protocol, config, CLI surface) → this file,
    `docs/architecture/execution-model.md`, and `CHANGELOG.md`;
  - a hard rule → `docs/architecture/constraints.md` and the "Code rules" above,
    and a check in `test/` or a lint rule if it can be checked;
  - something a reviewer must judge that no check can → `REVIEW.md`;
  - first-run steps → `QUICKSTART.md`.
- Other docs link to these instead of restating them. Restated rules go stale
  (see `LESSONS-LEARNED.md`).
- Branches (ADR-0012): `main` is the only long-lived branch. Work on a
  short-lived branch, run `pnpm verify`, then merge or fast-forward
  into `main`. Never target `develop` (retired). Known-good states are release
  tags `vX.Y.Z`, not a branch.
