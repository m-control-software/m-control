# Proposal

B-202 is split in two. This change is part 1: the way from a hook to the hub, and what an event may do to a tile. Part
2 is `b-202-hooks-install`: what `mctl` writes into the settings of an agent. This part changes no settings file, and
can be merged alone.

## Why

The board knows the sessions of Claude Code from their files (B-109, B-203). Two things the files cannot say: what
kind of wait a `dialog open` is, and a wait that the files do not show at all, which was seen in auto mode. A hook of
the agent says both, in the moment in which it happens. The next agents need the same way in: for Codex a hook is the
only live source (B-206), and an answer from the dashboard to a permission (B-214) is an answer to a hook.

## What it is worth, and to whom

| Agent, machine | Has today | Gets from this part | Gets from all of B-202 |
|---|---|---|---|
| Claude Code where a managed policy blocks user hooks, which is the one machine that runs m-control today (B-024) | Every status, from the files | Nothing on the board. `mctl hub hooks try` says how long a hook takes there | The same, and `status` says "blocked by policy" |
| Claude Code where hooks run | Every status; a dialog that the log does not explain is "Probably needs an answer" or calm | Nothing yet: nobody installs the hook | The kind of a wait at once and for sure, and a wait that the files do not show |
| Copilot (B-204) | Nothing: no reader | Nothing | Nothing. Its files say what its hooks say, a second later |
| Grok Build, Cursor (B-205) | Nothing: no reader | The way in, if its waits can be read from hooks alone, which is not proven | The same |
| Codex (B-206) | Nothing: no reader, and not installed on that machine | The way in for its only live source | The same |
| Remote approve (B-214) | Cannot be built | The program that the owner of the organization is asked to allow (O-9), and the credential that an answer needs | The same |

**So nothing in B-202 changes the board on the machine that is used today.** The owner has decided to build both parts now
(O-28).

**What the recording of 2027-01-02 adds to that:** in none of the situations that were played did the files of Claude Code
miss a wait. What was seen in auto mode before is a `dialog open` in the file. So for Claude Code, a wait that only a hook
knows is an insurance, and nothing that could be shown. What a hook is good for there is the kind of such a dialog.

## What Changes

- **A program for hooks,** one file of plain JavaScript in a version (`apps/hook/`). An agent starts it with the payload
  of an event on standard input. It takes three words out of the payload, asks the hub for a credential over the local
  channel, and sends them. It prints nothing, always exits with 0, starts no other program and ends within a second.
- **No hook of the type `http`,** for any agent, although the item asked for it where an agent supports it. The reasons
  are in `design.md`, decision 1.
- **A credential for hooks, in no file.** The local channel gets the command `hook`, which hands out a credential with
  the scope `ingest` alone. It ends with the hub.
- **A route `POST /api/hook-event`** with the scope `ingest`: the first route that uses it. Its body has a harness, the
  name of an event, the id that the agent gives its session, and one more word. It has no field for a text or a path.
- **A hook event is no action:** no idempotency key, nothing kept, no record in the audit.
- **The rule for two sources of one session.** An event belongs to the session that the files show with the same id of
  the agent. It can name the kind of a wait, and add a wait that the files do not show. It never takes a wait away,
  never ends a session and never makes one.
- **The events of Claude Code:** three of its 35, listed in the delta of `claude-sessions`. Only a notification may add a
  wait, because `PermissionRequest` also runs when nobody can be asked. `Stop` is not one of them: it comes while a helper
  still waits.
- **`mctl hub hooks try`** runs the program as an agent would, and says whether the hub got the event and how long it
  took. It is how the 200 ms of the item are measured.
- **A demo hub takes no hook event.**
- **`pnpm boundaries` gets a rule for `apps/hook/`:** Node built-ins only.
- **A recording of hook events,** made new by the recorder of B-133, with the check that `pnpm leaks` runs on it.

## What this part leaves out, and who gets it

| Left out | Goes to |
|---|---|
| `mctl hub hooks install`, `remove`, `status`; the backup; the old hooks of `agent-status`; "blocked by policy" | Part 2, `b-202-hooks-install` |
| Hooks of Copilot, and its own file under `~/.copilot/hooks/` | B-204, which does not need them to show a status |
| Hooks of Grok Build and Cursor, and their own files | B-205 |
| Hooks of Codex, their trust in Codex, and a session that only a hook knows | B-206 |
| A hook that waits for an answer; the text of a request; an id for each request | B-214 |
| The number of open requests in the contract, and "2 requests are open" | The first item whose source can count two: B-204 or B-214. Claude's files never show two, and its `PermissionRequest` has no id |
| "The process is gone" for a session that ends by the word of its source | B-207, whose sessions have no process. No source of today ends one by its word |
| The dashboard shows the command of a hook | Nobody yet. ADR-0015 allows it |
| A hook event from another machine | Phase 7 |

## Capabilities

### New Capabilities

- `agent-hooks`: what the program does that an agent runs for a hook: what it sends, to whom, and what it never does.

### Modified Capabilities

- `hub-api`: the route for a hook event, its body, and that it is no action.
- `hub`: the credential for hooks on the local channel; nothing of an event on disk; a demo hub; the trial of a version.
- `agent-sessions`: what a hook event may do to a session that the files show.
- `claude-sessions`: what each event of Claude Code means.
- `cli`: `mctl hub hooks try`.
- `installation`: a version brings the program.

## Contract changes, classified

| Change | Kind |
|---|---|
| Route `hookEvent`, shapes `HookEvent` and `HookEventTaken`, `CONTRACT_VERSION` 11 to 12 | Additive |
| "Every `POST` with a scope is an action" gets an exception for the scope `ingest` | Additive: no request of today changes |
| Local channel: the command `hook`. An older hub answers it as any unknown command | Additive |
| Local channel: the field `hookTrials` in the answer to `status`, by which `try` learns what the program cannot say | Additive |
| `mctl hub hooks try` | Additive |
| `AgentSession` | Unchanged. `statusSource` has `hooks` since B-113 |

No ADR. ADR-0015 already says that a hook is a client with the scope `ingest`; it gets a dated note, as B-104, B-114
and B-115 left one: a hook reaches the hub through the program alone, and its credential is in no file.

## Impact

- New: `apps/hook/`, `packages/contracts/src/hook-event.ts`, a module for hook facts and the list of Claude's events in
  `packages/agents`, a use case and a handler in `apps/hub`, `apps/mctl/src/commands/hub-hooks.ts`.
- Changed: `packages/core/src/hub-channel.ts` (one command), `apps/hub/src/adapters/channel.ts`, `api.ts`, `check.ts`,
  `packages/agents/src/sources.ts`, `scripts/boundary-rules.mjs`, `scripts/record-claude-sessions.mjs`,
  `scripts/install.mjs`. `scripts/leaks-rules.mjs` needs no change: it uses the rules of the recorder.
- It builds on #93, which has #90 in it: the contract version after them, `isAction()` and the trial of actions in the hub, and
  `Sources`, which #93 gave two more questions to a source.
- No new dependency. No table and no column in the store.
- No file on the computer of the owner changes: the program is a file of a version, and nothing starts it.
