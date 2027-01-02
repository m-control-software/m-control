# Proposal

B-205 is split. This change is part 1: the local agents of the Agents window of the desktop app of Grok Build, which
is what the owner uses every day, and the hooks of that app. The `grok` CLI, the CLI of Cursor and the cloud are left
out, and the table below says who gets them.

**One thing is not known, and the design does not hide it: what the app writes on disk about an agent.** No public page
says it, and B-024 found only Cursor under its old name. `scripts/probe-grok-build.mjs` asks the machine
(`docs/prompts/grok-build-probe.md`). `design.md` says what is built for each answer. Nothing is built before the
report is in. The deltas are written for a store that can be read; `design.md`, decision 1, says what they become with
every other answer, and they are corrected on the branch before any code.

## Why

The board shows every session of Claude Code and not one of the agent that the owner uses most. He finds out that an
agent of the Agents window has finished, or waits for him, by looking at that window.

## What it is worth

| The probe finds | The board shows for an agent of the Agents window |
|---|---|
| A local store with the state of a turn and a field for a wait | Everything: works, waits for a permission or an answer, done, failed, ended |
| A local store with the state of a turn, and no wait | That it is there, done, failed and ended for sure. While a turn runs: `unknown`, never "working" (open question 2) |
| No store that can be read, and hooks that run | The same as the line above, from hooks alone, and only for agents that started after the hook was set up |
| Neither | Nothing. The source says "not visible", and the item stops there |

## What Changes

- **A reader for the desktop app of Grok Build** in `packages/agents`, next to the one of Claude Code. One tile for each
  local agent of the app that has changed in the last 12 hours, with the agent `grok-build` and the surface `desktop`.
- **The app is the process of all its agents.** When it is closed, they end; nothing else ends one but the word of the
  app.
- **A database of the app is read in a process of its own,** read-only, by exact key and through an index, with a limit
  of 5 s. It is never copied and never scanned. This is the rule of B-023, now for the hub.
- **A store that cannot be read is a failed source,** and its tiles get old. It is never "no sessions".
- **A fixed list of fields leaves the store.** No text of a conversation, and never the mail address that the app keeps
  there.
- **An agent in the cloud, or on another computer, is no session of this reader.** Where the app cannot tell, the agent
  is shown, and not hidden.
- **A major version of the app that no recording exists for is read, and everything is marked "probably".** The state
  of the app is not documented. Within a major version, a field that has changed is "not known" by itself.
- **Two hook events of the app, `stop` and `sessionEnd`,** go through the program of B-202. `stop` says how a turn
  ended. **No hook on an event that decides a permission,** because the app takes the answer of such a hook as the
  decision.
- **`mctl hub hooks install`, `remove` and `status` know Grok Build:** one entry for each of the two events in
  `hooks.json` of the user, with the care that part 2 of B-202 takes with the settings of Claude Code.
- **A hook says how a turn ended that the files show as over.** This is one sentence more than the rule of B-202
  allows a hook; `design.md`, decision 6, says why it hides no wait.
- **A recording** of the situations of B-201 for this agent, made new as B-133 makes Claude's, and the table of
  situations run on it.

## What this part leaves out, and who gets it

| Left out | Why | Goes to |
|---|---|---|
| The `grok` CLI (`~/.grok`: its list of sessions, its event log, its hook folder) | The owner named no CLI. It is another store, another hook format and another recording | A part 2 of B-205, proposed when he wants it |
| The CLI of Cursor (`agent`, `cursor-agent`) | Its list needs a terminal (B-024). Not used | The same part 2, or nobody |
| The editor window of the same app | Comes for free if its chats are in the same store: then they are tiles too. No work is done for it alone | This part, as far as the probe says |
| Cloud agents, and agents on another computer | They have no process here, and a list that only the vendor's API has | B-207 |
| The providers `cursor` and `cursor-ide` of `agent-status` | The tool stays as it is until it is retired. Its reader counts every process that names `cursor`, and scans by time: nothing of it is reused but the query by key | B-213 |
| Opening the conversation of an agent (B-211) | It reads the text of a conversation out of a store that nobody documents | An item of its own, after the recording |
| "Show the window" and "Open the folder" (B-142) | One window holds all agents: the button could bring the app to the front and not the agent. No link to one agent is documented | The same item. The probe says which link scheme is registered |
| Profiles for this agent (B-208) | The app has two folders for one install. Nobody has asked for two installs | When somebody has two |
| A wait that only a hook tells | The app has no event for it. See `design.md`, decision 5 | Nobody: it does not exist |

## Capabilities

### New Capabilities

- `grok-build-sessions`: what is read of the desktop app of Grok Build, what leaves its store, and what a tile says
  where the store cannot say.
- `grok-build-hooks`: which events of the app m-control listens to, what it writes into the hooks file of the app, and
  what it never does there.

### Modified Capabilities

- `agent-sessions`: a hook may say how a turn ended that the files show as over.

## Contract changes, classified

| Change | Kind |
|---|---|
| `AgentSession` | Unchanged: `grok-build`, `desktop` and every status are there |
| The body of a hook event (B-202): the harness `grok-build` | Additive |
| `mctl hub hooks install`, `remove`, `status`: one more agent | Additive |
| The config | Unchanged |

No ADR.

## Impact

- New in `packages/agents`: the reader, the list of what leaves the store, the program that reads a database, and the
  list of the two events. `AGENTS` of `profiles.ts` gets its line.
- Changed: `apps/hook/report.js` (which two fields of this app's payload are the id and the word), the hub puts the
  new sources next to Claude's, `mctl hub hooks`, `mctl doctor`.
- `scripts/probe-grok-build.mjs` and its test are on this branch already. They change nothing of the product.
- **It builds on B-202, both parts, and on #93.** Without B-202 the reader can still be built; the hooks cannot.
- **Files on the computer of a user that change:** `hooks.json` of the app in the home folder, and a backup next to
  it, only when he runs `mctl hub hooks install` or `remove`.
- No new dependency: `node:sqlite` is in the Node that the hub needs.
