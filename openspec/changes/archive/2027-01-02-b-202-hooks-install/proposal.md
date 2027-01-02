# Proposal

Part 2 of B-202. Part 1, `b-202-hook-ingest`, brings the program for hooks and what the hub does with an event. This
part writes the command of that program into the settings of Claude Code, and takes it out again. It is built after
part 1, as a pull request of its own.

## Why

Without it nobody starts the program of part 1. The settings file of an agent belongs to the user and to other tools,
so the one piece of m-control that writes there has to be small, careful and easy to undo. The hooks that
`agent-status` once wrote are still in such files: since B-031 nothing needs them, and each starts PowerShell.

## What it is worth, and to whom

- **Where a managed policy blocks the hooks of Claude Code,** which is the one machine that runs m-control today:
  `mctl hub hooks status` says "blocked by policy", `install` refuses, and `remove` takes the old hooks out. The board
  does not change. The old hooks can also be removed today, with `mctl run agent-status setup=remove-claude-hooks`.
- **Where hooks run:** after `install`, a tile names the kind of a wait at once and for sure, and shows a wait that the
  files miss (part 1).
- **For B-214:** nothing. Its hook is in the managed configuration, which an administrator writes (O-9).

## What Changes

- **`mctl hub hooks install`, `remove` and `status`,** for Claude Code, for every profile of the user config or for one
  (`--profile=<label>`). Only `mctl` does this, with or without a hub (ADR-0015).
- **What `install` writes:** for each of the two events of part 1, one handler in `hooks` of `settings.json` in the
  config folder: `command` and `args`, so no shell, through `app/launch.js --hook`, with a time limit of 5 s.
- **What it never touches:** every other key, every other handler, also in the same event, and their order.
- **A backup before every change,** next to the file. No change, no backup.
- **A file that it cannot be sure about is left alone:** not JSON, JSON with comments, something that JSON.parse would lose, a
  link, one that changed while `mctl` worked. The message says which, and quotes nothing.
- **The hooks of `agent-status` are taken out** by `install` and by `remove`, those from before ADR-0016 too.
- **`status` says one word for each profile,** and changes nothing. "blocked by policy" comes with what cannot be known.
- **`install` refuses where it sees such a policy.**
- `packages/agents` gets the code that makes the new text of a settings file from the old one, and the look for a
  policy. `mctl` reads and writes the file.

## What this part leaves out, and who gets it

| Left out | Goes to |
|---|---|
| The settings of Copilot, Grok Build, Cursor and Codex | B-204, B-205, B-206. Each adds a file of its own where the agent has a folder for that, and never edits one of somebody else |
| `setup=claude-hooks` of `agent-status` | Stays as it is until B-213 retires the tool. Whoever runs it again gets the old hooks back, and `status` says so |
| The file `claude-sessions.json` that the old hooks wrote into the state folder | B-213: `agent-status` still reads it |
| The dashboard shows the command | Nobody yet |
| The hooks in a managed configuration | O-9 and B-214: an administrator writes them |

## Capabilities

### New Capabilities

- `agent-hook-settings`: what m-control writes into the settings of an agent, what it leaves alone, and how it is undone.

### Modified Capabilities

- `cli`: `mctl hub hooks install`, `remove` and `status`.
- `installation`: the hooks that `mctl` installs run the current version after an update.

## Contract changes, classified

| Change | Kind |
|---|---|
| Three commands of `mctl hub hooks`, with exit codes | Additive |
| The contract of the hub, the config, the local channel | Unchanged |

No ADR: ADR-0015 decided who installs hooks, and ADR-0016 how they start.

## Impact

- New: `packages/agents/src/claude-hooks.ts`, `claude-version.ts` and `claude-policy.ts` with `node/policy.ts` for its files and
  the registry of Windows, `apps/mctl/src/foreign-file.ts` and `apps/mctl/src/commands/hub-hooks-settings.ts`.
- `packages/agents/AGENTS.md`: the rule "nothing here changes a file of an agent" stays true, because the write is in
  `mctl`; the guide says so.
- **Files on the computer of a user that change:** `settings.json` in each config folder of Claude Code that `install`
  or `remove` is run for, and a backup next to it. Nothing else, and only when the user runs the command.
- No new dependency.
