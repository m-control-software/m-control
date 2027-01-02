# m-control — Agent Guide

The working rules for every AI coding agent (Claude Code, Codex, Cursor,
Copilot, …). `CLAUDE.md`, `.cursor/rules/m-control.mdc` and
`.github/copilot-instructions.md` point here. Change a rule **here**, not there.

Before you add a rule, ask whether a **script** can do the work or a **check** in
`pnpm verify` can catch the mistake. Only what neither can cover is written here.

## What this is

A personal CLI orchestrator (`mctl`) that discovers and runs standalone tool
processes, growing into a control center for one developer's working day
(ADR-0015). It is a personal tool, not a product (`docs/VISION.md`).

| Path | What it is |
|------|------------|
| `packages/core` | `@m-control/core`, the runtime library. No CLI concerns. |
| `packages/contracts` | `@m-control/contracts`, what the hub and its clients send each other. |
| `packages/agents` | `@m-control/agents`, the sessions of AI agents: what is known about each, and the status that follows. It reads Claude Code. |
| `packages/tokens` | `@m-control/tokens`, the design as data, and the CSS made from it. |
| `apps/hub` | `@m-control/hub`, the process that runs all day and serves the API. So far its health, the sign-in of a browser, the event stream, the settings that all screens share, the page of the dashboard, the sessions of Claude Code and what its hooks say, and two actions that show a window and open a folder. |
| `apps/dashboard` | `@m-control/dashboard`, the page that the hub serves, in Angular. |
| `apps/kiosk` | The program that looks after the hub from the logon on, and covers one screen with the page, on Windows: C#, no npm package. It never takes the keyboard. |
| `apps/hook` | `report.js`, which an agent runs for a hook: one file, no npm package. It tells the hub three words. |
| `apps/mctl` | `@m-control/mctl`, the CLI. Built into `apps/mctl/dist/bundle/index.js`. |
| `tools/<category>/<id>/` | Standalone tool processes in any runtime. **Not** npm packages, not workspaces. |
| `templates/` | What `pnpm new:tool` copies. A change here changes every future tool. |
| `test-support/` | Vitest helpers for the tests of tools and of the event stream, imported as `@m-control/test-support`: an alias, not a package. Also the guard of the unit tests, and `demo-hub.mts`, a demo hub for a browser. |
| `test/` | Repo-wide tests: conformance of every tool, scripts, docs. |
| `scripts/` | What the commands below run, the installers, and `launcher/`, which an install puts outside of a version. |
| `openspec/` | `specs/`: what the system does today. `changes/`: proposals. |
| `docs/` | Decisions, architecture, plans. Index: `docs/README.md`. |
| `.claude/` | Skills, the verifier agent and hooks. Cursor uses the hooks too. |

**Some folders have a guide of their own. Read it before you change anything
there:** `packages/core/AGENTS.md`, `packages/contracts/AGENTS.md`, `packages/agents/AGENTS.md`, `packages/tokens/AGENTS.md`,
`apps/dashboard/AGENTS.md`, `apps/hook/AGENTS.md`, `apps/hub/AGENTS.md`, `apps/kiosk/AGENTS.md`, `apps/mctl/AGENTS.md`, `tools/AGENTS.md`. Not every assistant loads them by itself.

### Tools today

- `hello-world` (node), `hello-python` (python): references for the protocol
- `agent-status` (node): dashboard of AI coding-agent sessions
- `stream-deck` (powershell): Stream Deck profiles from `*.deck.json` specs
- `logi-options` (python): MX Master 4 profiles and Actions Ring from `*.logi.json` specs
- `yt-download` (node): YouTube video and mp3 downloads
- `chrome-bridge` (node): runs allowlisted browser actions through `mctl`

## Commands

Always from the repo root (never `pnpm install` inside a package):

```bash
pnpm install
pnpm verify                 # everything CI checks, in CI order: the definition of green
pnpm verify --from=lint     # resume after fixing a failed step (--only=<step> runs one)
pnpm build                  # core, contracts, agents, tokens and the page first, then mctl and the hub
pnpm typecheck              # workspaces and all tests; needs core, contracts and agents built first
pnpm lint                   # ESLint + Prettier on all TS/JS; `pnpm format` fixes formatting
pnpm boundaries             # who may import whom
pnpm raw-values             # components take their colours and sizes from packages/tokens
pnpm leaks                  # no path with a user's folder, no mail address, no token in any file
pnpm commits                # no mail address of a person in a commit; `git config core.hooksPath .githooks` checks each push
pnpm look                   # every screen and the real tiles in every font, in the installed Chrome; after pnpm build
pnpm contracts              # after a change in packages/contracts: writes its JSON Schema and openapi.json
pnpm specs                  # every spec and open change in openspec/ is valid
pnpm openspec <command>     # where a skill says `openspec`, run this
pnpm test                   # Vitest: test:unit and test:integration run one half
pnpm mutation               # mutation tests of core and agents, some minutes; never start Stryker directly
pnpm smoke                  # the built bundle end to end, in a throwaway HOME
node scripts/smoke-page.mjs # the built page from the built hub, in the installed Chrome
node scripts/smoke-kiosk.mjs # the window that covers one screen, with a finger; only on the Windows of CI, see CONTRIBUTING.md
node scripts/smoke-front.mjs # both buttons of an open session, with real windows; only on the Windows of CI, as the one before
node scripts/measure-sessions.mjs # what reading the sessions costs on this machine; needs pnpm build
pnpm e2e                    # journeys on the built page with the demo's sessions; needs pnpm build
pnpm ui:shot                # builds, and writes pictures of the page: look at them after a change of its looks
pnpm new:tool --id=… --category=… --runtime=node|python --description="…"
pnpm new:adr --title="…"
pnpm backlog                # progress and what can start; also next, show, prompt, set, check
pnpm release --version=X.Y.Z   # on main only; see the release skill
pnpm setup:linters          # ruff + PSScriptAnalyzer at the versions in linters.json
node apps/mctl/dist/bundle/index.js <init|list|run|doctor|hub|autostart>   # the mctl of this checkout
```

`pnpm verify` must pass before you push. CI runs `scripts/verify.mjs`, so add
a new check there, never only to a workflow. The one exception is `pnpm mutation`,
for a pull request that changes core or agents. The commit message of a new check gives its cost
in seconds and the failure it prevents. What each step checks: `CONTRIBUTING.md` →
"CI pipeline".

**pnpm** is pinned in `package.json` and nowhere else; pnpm 10 and newer switch to
that version by themselves. Its settings are in `pnpm-workspace.yaml`, with their
reasons.

- A package can import only what its own `package.json` or the root's declares.
  Declare what is missing where it is used; never hoist.
- A new version must be public for 7 days, and dependencies run no install
  scripts. An exception names the exact version, or the package, and the reason.
- After a pull that changes `pnpm-lock.yaml`, run `pnpm install`.
- Don't put `--` before the arguments of a script: pnpm passes it on, and the
  script refuses it.

**Node:** when `node --version` is older than `engines` in `package.json` allows, put a
matching one first in PATH in every command (cloud images have it in `/opt/node<major>/bin`). pnpm
refuses to install on an older one.

## Installed is not checked out

The `mctl` that the user runs every day is a copy of one commit (ADR-0016), so
nothing you do in a checkout changes it. To try a change, run the bundle of the
checkout. Run the installer (`scripts/install.ps1`, `scripts/install.sh`) only when
the user asks: it also replaces a hub that runs. It asks a question about a download, so say `-Window yes` or `-Window no`, as the user has said.
Never run `mctl autostart on` or `off`, or `mctl hub hooks install` or `remove`, unless the user asks: they change Windows and the settings of Claude Code. On Windows, run it with `pwsh -File`, and neither it
nor `mctl hub start` in a pipeline or in Windows PowerShell 5.1: whoever reads the output there waits
until the hub ends.
Never edit files in `~/.m-control/app`.

## Contracts

What `mctl` and a tool can rely on is in `openspec/specs/`, checked against the
code: `tool-manifest`, `tool-protocol`, `config`, `tool-discovery`, `cli` and
`installation`. The types are in `packages/core/src/types.ts`. What the hub and its
clients send each other is `hub-api`, and its shapes are in `packages/contracts`. Broken most often:

- A tool reads all of stdin first. Its stdout carries `ToolEvent` lines and
  nothing else: text for people goes into `log` events or to stderr.
- A tool ends with exactly one outcome: `result` and exit code 0, or `error` and
  exit code 1.
- Options reach a tool as strings in `input` (`check=true`). `--flags` never do.
- A tool sees only the config keys that its manifest declares. Any other is
  always undefined, and a missing required key does not stop the run.
- `tools.*` in the config is an open schema: no tool-specific type or key in core.
- `agents` in the config names the config folders of AI agents. Only the hub and `mctl doctor` read it, and only from the user config.
  Its rules are in `packages/agents/src/profiles.ts`, and core knows nothing of them.
- `window.screen` in the config names the screen for the window. Only `apps/kiosk` reads it, and its rules are in `apps/kiosk/src/Screens.cs`.
- A breaking change to the manifest or the config needs a new `manifestVersion` or
  `configVersion` and a migration path. An additive optional field does not.

Use the `change-contract` skill to change one.

## Adding a tool

Use the `add-tool` skill. Scaffold with `pnpm new:tool`, never by hand. The rules
for tools and for each runtime are in `tools/AGENTS.md`.

## Procedures (skills)

Procedures with several steps are skills in `.claude/skills/<name>/SKILL.md`.
Claude Code, GitHub Copilot and Cursor load them by themselves; any other agent
reads the matching `SKILL.md` and follows it. Skills hold the judgment and the
approval gates, and call scripts for the rest.

| Skill | Use it to | Script it drives |
|-------|-----------|------------------|
| `add-tool` | Design, build, test and document a new tool. | `pnpm new:tool` |
| `change-contract` | Change the manifest, protocol, config, discovery or CLI. | `pnpm openspec` |
| `write-adr` | Record a decision, or change an ADR's status. | `pnpm new:adr` |
| `release` | Cut and tag a version. | `pnpm release` |
| `author-deck-profile` | Write or change Stream Deck specs and apply them. | `mctl run stream-deck` |
| `author-logi-profile` | Write or change MX Master 4 specs and apply them. | `mctl run logi-options` |
| `orchestrate` | Choose the next item, write prompts, check and merge. | `pnpm backlog` |
| `implement-item` | Implement one backlog item, or fix findings on it. | `pnpm backlog show` |
| `verify-item` | Judge independently whether a branch delivers its item. | `pnpm backlog show` |
| `openspec` | Start here for OpenSpec when no skill below fits. | `pnpm openspec` |
| `openspec-explore`, `openspec-propose`, `openspec-update-change`, `openspec-apply-change`, `openspec-sync-specs`, `openspec-archive-change` | One step in the life of a change, as the name says. | `pnpm openspec` |

The `openspec*` skills are generated; `.claude/skills/README.md` says how to update
them.

**Roles.** Backlog work runs in separate sessions, or in subagents of the
orchestrator: one orchestrator, and one implementer, fixer or verifier per item. The
role is the skill a session is told to use, and its prompt comes from
`pnpm backlog prompt <id> --role=…`. All state is in `BACKLOG.md` and git, so this
works the same locally and in the cloud.
`.claude/agents/verifier.md` runs the verifier as a subagent of Claude Code. A
session without a role simply does what the user asks.

## Code rules

- How to name a test and where to put it: `docs/ai/CODING-GUIDELINES.md` → "Tests".
- In `packages/` and `apps/`, throw the error classes of `@m-control/core`, never a
  raw `Error`. Exception: code that may not import `core`: the
  contracts and the `domain` of the hub, and the dashboard (ADR-0015).
- Error messages say what to do next.
- Never swallow an error: rethrow it with context, or show it as a warning.
- `pnpm boundaries` decides who may import whom. The table is in `docs/ROADMAP.md`
  §3, and a new folder under `packages/` or `apps/` needs a rule.
- Colours, text sizes, spaces and durations come from `packages/tokens`, never from a
  component. What a status looks like is `STATUSES` there.
- No hardcoded paths: `path.join`, config or env. Everything must work on Windows
  (primary) and Linux.
- Credentials stay in the config file, and those that the hub issues stay with whoever got them.
  Never print, log, copy or commit one
  (ADR-0009, rule 4; `docs/architecture/constraints.md` §3).
- This repo is public. Personal and client data (packs, names, paths) lives in
  directories that the config points to, never here. `pnpm leaks` finds paths, addresses and tokens, and no names.
  `pnpm commits` finds addresses in commits.
- TypeScript is strict; `any` only with a comment saying why.

## Decisions and docs

- What to work on, and the status of every item: `BACKLOG.md`, the only place
  status is kept. Read it with `pnpm backlog`. Phases, target architecture and open
  decisions: `docs/ROADMAP.md`.
- Architectural decisions are ADRs in `docs/adr/`. Read these before you decide
  something close to them: ADR-0009 (what belongs in this repo, the personal one, or
  with the client), ADR-0010 (why the manifest has no `kind`, `visibility` or
  `requires`), ADR-0015 (hub, dashboard and CLI), ADR-0016 (installation).
- What to update when you change something:
  - behaviour → its spec in `openspec/specs/`, through an OpenSpec change that is
    archived on the same branch (`implement-item` has the steps), and `CHANGELOG.md`.
    Refactors, docs, tests, dependency bumps and fixes back to what the spec says
    need no OpenSpec change;
  - a contract → the same, and "Contracts" above if a rule there changes;
  - a hard rule → `docs/architecture/constraints.md`, the guide that has it, and a
    check in `test/` or a lint rule if it can be checked;
  - something only a reviewer can judge → `REVIEW.md`;
  - first-run steps → `QUICKSTART.md`.
- Other docs link to these. Restated rules go stale (`LESSONS-LEARNED.md`).
- Branches (ADR-0012): `main` is the only long-lived one. Work on a short-lived
  branch, run `pnpm verify`, then merge or fast-forward into `main`. Never target
  `develop` (retired). A known-good state is a release tag `vX.Y.Z`, not a branch.
