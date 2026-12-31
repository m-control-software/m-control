# Proposal

## Why

The hub shows tiles, and every one of them is made up. The model that turns facts into a status is there (B-201), the
page that shows it is there (B-125), and a recording of what Claude Code really writes is there (B-133, O-16). What is
missing is the piece in between: a reader of the real session files, and the hub that runs it. This is the first time
that the owner sees his own work on the page.

## What Changes

- **A reader of Claude Code's session files** in `packages/agents`, ported from the tool `agent-status` onto the model
  of B-201. It reads `<config folder>/sessions/<pid>.json`, one file after another, picks its fields one by one, and
  never opens a `.key` file.
- **The process of each session is checked:** is the PID there, and is its start time the one in the file. On Linux
  from `/proc`. On Windows from one hidden Windows PowerShell, which starts with the first session and then stays
  open as long as the hub. Without a start time a session is still shown, as "Probably working". One variable,
  `M_CONTROL_START_TIMES=off`, turns that PowerShell off.
- **The hub runs the reader,** in the one place where a demo hub takes its scenes instead. A change of a status goes to
  the page at once; a new reading time alone at most every 5 s. An ended session stays for 5 minutes.
- **The reader is asked once a second,** by its timer alone. Nothing watches the folder in this item.
- **The page says "No sessions"** where it said that this version reads no agent yet. Nothing else of the page
  changes.
- **Nothing in the contract.** Real sessions are `local-only`: no other machine gets them.

## What a user notices

1. He starts `claude` in a terminal: a tile "Idle" appears within about two seconds, with the name of the folder.
2. He sends a prompt: "Working". Claude asks for a permission: the tile lights up as "Needs permission", and says
   where to answer.
3. He closes the terminal: "Ended", for five minutes, then the tile is gone.
4. The desktop app and VS Code show up in the same way, with their place on the tile.
5. Where Windows does not let the hub read start times, or the owner turned them off, every tile says "Probably …",
   and the log says why once.
6. `mctl hub start --demo` shows only made-up sessions, as before.
7. With no session running, the page says so, and does not claim that none runs: it says that the hub sees none.
8. A hub that is started while sessions run shows them when PowerShell has answered, and after ten seconds at the
   latest.

## What the owner decided

On 2026-12-31: a status at once and a reading time at most every 5 s; an ended session for 5 minutes; one helper
process on Windows, and "Probably working" without it; real sessions without any setting, none in a demo hub.
**One exception from the five minutes is proposed and has to be told to him:** a session that never got past
"Starting" leaves no "Ended" tile, because the desktop app writes such a file for 15 s at every start.
[design.md](design.md#choices-taken-beside-the-decided-ones) lists the choices that were taken beside these, each with
what undoing it costs.

## Where the item is wrong, too small or too early

- **The item is an M, not an S.** It brings a reader, a child process on Windows with its whole life, a part of the
  hub, a text of the page, and tests on three kinds of ground. The owner has agreed to that.
- **"Watch Claude's session registry"** is done by reading it once a second. Watching the folder stays with B-203: the
  recording shows more events than changes, and once the timer was first, so a watcher needs the timer anyway.
- **"The page needs no change"** does not hold: its two texts for an empty board say that this version reads no agent.
- **The helper process for start times** moves from B-203 to this item, as the item says. B-203 keeps the watcher, the
  log of a session and the rule for `dialog open`.

## Not part of this change

| What | Item |
|---|---|
| Watching the folder; the end of the log, so "Done, not read"; the rule for `dialog open`; the wait reason on the tile | B-203 |
| More than one config folder; a sensitivity other than `local-only` | B-208, B-217 |
| The page tells that a source has failed or that nothing is set up | the item that B-201 asked for: "The stream tells the state of every source" |
| The branch of a session: no session file has it | B-203 or B-211 |
| Start times on macOS | when somebody uses it there |
| `agent-status` uses the reader of the hub | B-213 |

## Capabilities

### New Capabilities

- `claude-sessions`: what m-control reads of Claude Code's session files and processes, what it never reads, and what
  each thing that a file can say becomes on a tile.

### Modified Capabilities

- `agent-sessions`: whoever runs the sources hears when a read has ended.
- `hub`: a real hub shows the sessions that it reads, holds back a reading time, keeps an ended session for a while,
  ends its helper process with itself, and tries the reader in the trial of a version.
- `dashboard`: what the page says while the hub has no session.

## Impact

- **Code:** `packages/agents` (the reader, the processes, the helper), `apps/hub` (`runHub()`, one use case in `app/`,
  `check.ts`, `package.json`), two texts in `apps/dashboard`.
- **Build and tools:** `@m-control/agents` is built in the step `build-core`, in the session-start hook and in
  `copilot-setup-steps.yml`. The trial hub of the tests compiles it too. `pnpm mutation --only=agents` covers the new
  files.
- **Tests:** every place that starts a hub in a throwaway home also takes `CLAUDE_CONFIG_DIR` away, or a test hub would
  read the sessions of whoever runs the tests.
- **Dependencies:** none is added. The helper is the Windows PowerShell that every Windows has.
- **Environment:** one new variable of the hub, `M_CONTROL_START_TIMES`.
- **Stored data, routes, the contract, `mctl`:** nothing.
- **Docs:** listed in [design.md](design.md#documents).
