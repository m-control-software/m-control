# Design

## The gist

- **What this is.** The part that turns what m-control can read about an agent into the one status on its tile. It is
  a new package, `packages/agents`, with no screen and no agent of its own: facts go in, a status comes out.
- **Facts stay apart.** Is the process there, does a turn run, which requests are open, is there a result that nobody
  read, and how old is the last good reading. One table of 13 rows makes the status
  ([the table](#3-the-table-facts-in-status-out)), and a test goes through every combination.
- **Nothing is guessed silently.** What a source cannot say comes out as "Status unknown" or with "Probably". A wait is
  never hidden by another fact, and only a process that is gone ends a session.
- **A source that hangs or breaks blinds nobody else,** within limits that are said. One file that cannot be read costs
  only its own session.
- **Built before the first real reader on purpose.** Only what the repository can carry is fixed; the rest is marked
  with the item that settles it ([what carries what](#what-carries-each-part)).
- **One question is yours.** The package is built as its advice says, and another answer changes one rule.
- **Changed after the attack of a second model** ([what changed](#what-the-attack-changed)): no field in the contract,
  no rule for two sources, and new rules for the end of a session.
- **Built, and completed by that** ([what the building added](#what-the-building-added)), with the cases that it
  [cannot tell](#what-it-cannot-tell).

## The question for the owner

Words: a **turn** is one piece of work of an agent, from your message to its answer. A **source** is one place that
m-control reads, such as the folder where Claude Code keeps a file for every running session (the **registry**).

### "Done, not read": when does the band appear, and when does it go?

A session that you answer in its terminal cannot tell m-control that you have read its result. The registry says only
that no turn runs any more. It does not say why: the agent finished, you stopped it, or it broke. The log of the
session can say more: `agent-status` reads its last line today, without hooks, and calls a turn finished when the
agent spoke last and the line is no error. **Not seen on a real machine:** how the log ends after Esc.

| | When the band appears | When it goes | Leads to |
|---|---|---|---|
| a | Whenever a turn was seen to end | With your next message, the end of the session, or when you open it on the dashboard (B-211) | A band also after Esc and after a turn that broke |
| b | As a | As a, and after 30 min (a setting) | A tidy board, and a silent guess that you read it |
| c | Only when a hook says that the turn finished | As a | Nothing inferred. Hooks are blocked on the work machine, so no band there, ever |
| **d** | Only when a source says that the agent finished: a hook, or the last line of the log. Otherwise "Idle" | As a | "Probably done, not read" on the work machine too. It costs one read of the end of a log when a turn ends |

Another answer changes: **one rule** (a: the band needs no word of a source; b: also a timer, and a setting that waits
for B-111; c is d without the log, so the same code here).
**Advice: d, and it stays as in a.** The band raises no alert, so nothing has to end it by a guess. Until a reader of
the log exists (B-203, which also records what Esc leaves), every finished turn is "Idle".
After a start of the hub an old result is "Idle" in every option, as decided for B-210.

**Decided, and told here:**

- **A wait whose reason m-control does not know** (Claude Code names the reason as a text, and only two texts were
  seen) is shown as "Probably needs an answer", lit as a wait. "Never lie by looking calm" of the design decides it.
- **A helper that an agent starts inside its session (a subagent) gets no tile of its own.** Nothing in the repository
  shows how a helper looks in any source. You are asked when a recording shows one.

## Context

[proposal.md](proposal.md) says why and what. From here on, this file is for whoever writes the code and knows only the
repository. Read first: `packages/contracts/src/session.ts`, `apps/hub/src/app/board.ts`,
`tools/agents/agent-status/lib/claude-sessions.js`, `lastTurnOf()` in `tools/agents/agent-status/index.js`, and "Rules
this gives us" in `docs/research/2026-12-22-market-research.md`.

**Tried** means: run by the second model, with these decisions written down as throwaway code, on Linux. Nothing was
run on Windows. Everything else is read or reasoning. No product code is on the branch.

## Goals / Non-Goals

**Goals:** "Done when" of the item, as corrected in the proposal: the model is specified, unit-tested and under
mutation tests; six situations and two open requests are tested for every kind of source.

**Non-Goals:** reading any real file or process (B-109, B-203); hooks, and two sources about one session (B-202); the
board of the hub (B-109); any change of the contract; a route or an action; stored data; the attention items (B-209).

## What carries each part

**Seen** means: on the real machine, in the probes of B-024 and B-031. The tests of B-031 use invented files, so no
recording exists yet: B-203 makes the first.

| Part | Carried by | Guess? |
|---|---|---|
| Facts kept apart, requests as a set | Research rules 1 and 2; the design: "2 requests are open" | No agent was seen with two requests, and the registry names one reason. Tested with made-up facts; B-202 and B-204 bring real ones |
| Working, waiting for a permission, idle | Seen: `busy`, `waiting` with "permission prompt", `idle` after a deny | No |
| Killed, a reused PID | Seen: the start time in the file equalled the one of the process, for three processes. Windows only | On Linux nobody reads a start time yet, so every status there is "Probably". B-203 |
| A file that cannot be read, a status that is not known | B-031: both are `unknown`, and the other sessions stay | No |
| "dialog open" | Seen: it can be a menu, and it can stop a turn (B-203) | The rule is B-203's own; the model has the fact for it (decision 2) |
| A reason for a wait that is not known | The field is seen, its values are not listed in the repository | Decided: "Probably needs an answer" |
| "Done, not read" | `agent-status` infers "finished" from the last line of the log, with invented files. Esc was not seen | **Inferred.** The question |
| "Failed" | `agent-status` knows the line of an API error or a usage limit, and calls it `unknown` | **Guess.** The row is there. A reader that says "failed" from a log says "Probably", and comes with B-203 |
| "Starting" | Seen: in VS Code the file came 14 s after the process | The row is there. B-203 decides whether a process without a file is shown |
| Subagent | The name of a row in another project's table, which could not be read from here | **Guess.** Built as one session |
| One process, one session | Seen for Claude: one file for each PID. `codex app-server` has several threads in one process (ROADMAP §3). Not known for Copilot in VS Code | The source says which it is (decision 5) |
| A source that hangs | B-023: a store of 10.6 GB, a child process, a time limit. Tried: four file reads that hang stop every other one | No |

## Decisions

### 1. The package, and the line to B-109

`packages/agents` is `@m-control/agents`: a workspace as `packages/core` is one, TypeScript, built to `dist/`, with an
`AGENTS.md` and its `CLAUDE.md`. `pnpm boundaries` has its rule already. It imports `core` (the error classes) and the
types of `contracts`, and no zod at run time: the board of the hub checks what goes out.

| | B-201 (this change) | B-109 | B-203 |
|---|---|---|---|
| The workspace, its build, its place in `pnpm build`, `typecheck`, the aliases of Vitest and `tsconfig.json`, the mutation tests | **yes** | | |
| Facts, the table, sessions over time, ids, the runner of sources | **yes** | | |
| The six situations as a table that a test of any reader can use | **yes** | uses it | uses it |
| The reader of Claude's registry, ported from `agent-status`, with its licence text, **reading one file after another** (decision 6) | | **yes** | |
| From a file of the registry to facts (today `mapStatus()` and `processState()`) | | **yes** | |
| The hub runs the sources and puts sessions on the board; `sensitivity`; the project from the folder | | **yes** | |
| How long a new `readAt` is held back, and how long an ended session is shown | | **yes** (its item says so) | |
| Watching the folder, the rescan, the helper process for start times, profiles, recordings; the end of the log for "finished" | | | **yes** |

**The order: B-201 first, then B-109.** Not both as one.

- B-109 waits for B-108 and B-125, and B-108 for a check on the real machine. B-201 depends on nothing that is open.
- If B-109 came first, it would port `mapStatus()`, which makes one status straight from a file. That is the mixing of
  facts that this item removes, so the port and the adapter of the hub would be written twice.
- B-109 is done when something shows on the Xeneon. B-201 can be proven on Linux, in unit tests.
- For B-109 the sentence "This item starts `packages/agents`" becomes "It adds the reader to `packages/agents`". The
  orchestrator changes the item.

### 2. The facts

One **reading** is what a source says about one session in one read that worked.

| Fact | Values | `null` means |
|---|---|---|
| `process` | `running`: the PID is there and its start time is the one of the session. `unchecked`: the PID is there, and the start time could not be compared. `gone`. `replaced`: the PID is there with another start time | The source knows no process (a cloud session, a hook) |
| `ended` | `true`: the source itself says that the session is over. For a source without a process, nothing else can end a session | Never; `false` otherwise |
| `turn` | `starting`, `running`, `over`, `failed`: the last turn ended in a failure and none runs | The source cannot say |
| `requests` | A list, each with a key that is its own in the session, a kind and since when. Empty: none is open. The kinds: `permission`, `input`, `unknown` (it waits, and not for what), `dialog` (something is open that can be a menu of the user) | The source cannot see requests. Never the same as empty |
| `finished` | `true`: the source says that the last turn came to its end by itself. `false`: it says that it did not | It cannot say, as the registry |
| `since` | Since when the session is as it is, if the source has a time | Not known |
| `verified` | `false`: the source infers what it says (a log) | Never |

Next to them, a reading carries what a tile names and the model only passes on: `surface`, `project`, `title`,
`branch`, each `null` when not known. The agent is not in it: it is a field of the source, so the two cannot contradict
each other. `readAt` is not in it either: the runner sets it, when the read begins.

**A source can also say "this one is there, and I could not read it":** only the parts of a key that it has, such as a
PID, and what it knows of the process, or a killed session with a broken file could never end. That session gets no new reading (decision 6). If it was never read, it is shown as `unknown`, and when it can be
read later, the session with the full key takes its place, with every part that was known: the first one is removed, not
ended.

**Two facts are the model's own,** because only it knows what was before:

- **`dialog` becomes `unknown` or a menu.** When a turn was running before, by the last reading that could say, the
  dialog stopped that turn: it counts as a request of the kind `unknown`, for as long as it is open. Otherwise, and at the first look, it
  is a `menu`: no wait, no result, and the status says "Probably" (row 9). This is the rule of B-203, and its reader
  only hands in `dialog`.
- **Unread result.** True from a reading with turn `over` and `finished: true`, when the reading before was another
  state: the turn was not over, a request was open, or `since` was another time. It ends with the next turn and with
  the end of the session. Never at the first look at a session: a start is silent. With `finished` `false` nothing is
  unread, and `null` makes nothing unread (the advice of the question; with answer a, `null` counts as well). A `null`
  after a `true` for the same turn takes nothing back, and the `true` can come some reads after the end of the turn.
  **A limit:** a turn that starts and ends between two reads is seen only when the source gives `since`.

### 3. The table: facts in, status out

One pure function. The first row that fits decides. "Fresh" is in decision 6. In the column of requests, a list with
only a `menu` counts as empty in rows 6 and 7, and has its own row 9.

| # | Process, `ended` | Reading | Turn | Requests | Unread | Status | `verified` is false when |
|---|---|---|---|---|---|---|---|
| 1 | `gone`, `replaced`, or `ended` is true | fresh | any | any | any | `ended` | never |
| 2 | any other | old | any | any | any | `stale`, with `lastStatus` | `lastStatus` was not verified |
| 3 | | fresh | any | a `permission` among them | any | `awaiting-permission` | A |
| 4 | | fresh | any | no `permission`, an `input` among them | any | `awaiting-input` | A |
| 5 | | fresh | any | no `permission`, no `input`, an `unknown` among them | any | `awaiting-input` | always |
| 6 | | fresh | `failed` | empty, or `null` | any | `failed` | A |
| 7 | | fresh | `starting` | empty, or `null` | any | `starting` | A |
| 8 | | fresh | `running`, `over` | `null` | any | `unknown` | never |
| 9 | | fresh | `running`, `over`, `null` | only a `menu` | any | `idle` | always |
| 10 | | fresh | `running` | empty | any | `working` | A |
| 11 | | fresh | `over` | empty | yes | `done` | A |
| 12 | | fresh | `over` | empty | no | `idle` | A |
| 13 | | fresh | `null` | empty, or `null` | any | `unknown` | never |

**A:** the reading is not `verified`, or `process` is `unchecked`.

- **Rows 3 to 5 stand before every turn,** so a wait is never hidden, also when a source says "over" and "waits" at
  once.
- **Row 8: a source that cannot see requests never says "Working" and never "Idle".** The tile says "It cannot say if
  it waits", and the lane of B-125 counts it among those, with no new field. This is the rule of B-205 for a running
  turn, and "Never lie by looking calm" for a turn that is over: whether an agent can wait without a turn is not known
  for any agent but Claude. B-205 may change the row with a recording.
- **`unknown` and `ended` claim nothing, so they are never inferred** (B-113).
- **`lastStatus`** is what rows 3 to 12 gave at the last good reading, and `null` when that was row 8 or 13.
- **`statusSince`:** with a request, since the oldest open one. Otherwise `since` of the reading, or the time of the
  read at which the model saw the status change. An end by the process counts since the read that found it, because the
  time in the file is from when it still lived. A status that the hub found when it first saw the session, without a
  time from the source: `null`. With `stale`: the last good reading.
- **The number of open requests** is part of what the model gives for a session: the list without a `menu`, `null`
  when `requests` is `null`. Nothing sends it yet (decision 8).
- **The test** goes through every combination: 5 values of `process`, `ended` or not, fresh or old, 5 of `turn`, 8
  lists of requests (`null`, empty, one of each of the four kinds, a `permission` with an `input`, a `menu` with an
  `input`), unread or not, verified or not. That is 3,200. Each gets exactly one row, and the row of this table, which
  the test has a second time as data. Tried on the first draft: every row was hit, and every mutant of the table was
  caught.

### 4. One source for one agent and profile

**Two sources never speak about the same session in this change.** A source is one reader for one agent and one
profile, whichever files it reads, and the runner refuses a second one for the same pair. `statusSource` is the kind
of that source.

The first draft had a rule for two sources ("one reading decides"). It is cut: a hook and a log name a session by the
agent's own id and never by a process, so they could not even meet the registry's session, and the rule would have
applied to nothing (tried: two tiles). How an event joins a state needs the recorded payloads of hooks. **B-202 brings
the rule, the key that joins them, and the change of this decision.**

### 5. Who a session is, and its id

**A source says whether one process is one session** (`one`, as Claude's registry: one file for each PID) **or can be
several** (`many`, as `codex app-server`). An item that brings a reader proves which, with its recording.

| The source has | `one` | `many` |
|---|---|---|
| PID and start time | agent, profile, PID, start time | the same, and the agent's own session id |
| PID, no start time | agent, profile, PID, and the agent's id when the file has one. `process` is `unchecked` | agent, profile, PID, the agent's id. `unchecked` |
| No PID | agent, profile, the agent's id | the same |
| Not enough for its column | No session comes of it. It is "there, and not read" (decision 2) when it has a PID, and otherwise it is dropped and reported as a fault. **The other sessions of that read count** | the same |

- **In `one`, the agent's id is not part of the key when the start time is known.** A new chat in the same terminal
  is the same tile: the tile is the place where you answer. So an id of the agent that is not known yet, or changes,
  changes nothing there.
- **In `many`, a session whose id the agent has not given yet is "there, and not read",** so its tile says `unknown`,
  unless it can be a chat of that process that is missing from the same list. Without the id, two chats of one process
  would be one tile, and the wait of one would be covered by the other (tried).
- **A key never gets weaker.** A reading of the same source with the same PID that lacks a part which the held session
  has (the start time in one read) is a reading of that session, with `process` `unchecked`. A part that
  **contradicts** (another start time, another id where the key has one) makes another session. Tried on the first
  draft: without this rule one missing start time ended a waiting session for good.
- **For the clients, `id` is a UUID made from a hash:** SHA-256 over the `hubId` and the key, cut to 16 bytes, with the
  marks of a UUID of version 8. Tried: the `Id` of the contract accepts it. So the same session has the same id after a
  restart of the hub, as decision 2 of B-113 asks, and the hub stores nothing for it. Nobody reads a PID or a time
  from it in passing. It is no secret: whoever knows the `hubId` could try PIDs and times.
- **A limit:** the id is made at the first look and kept while the hub runs. It is the same after a restart only when
  the same parts of the key are known at that first look too. With the registry on Windows they are.
- A reused PID gives another key, so another id and another tile. The old session is `ended` (row 1).
- **An id is given once.** Two sessions can have the same parts at their first look, such as a PID alone. The second one
  gets another id: the number of earlier ones goes into the hash too. Such a session has another id after a restart.
  The hub keeps the ids that it gave in memory, some 100 bytes for each.
- **Cost of another choice later:** once B-212 stores the spot of a tile by its id, a new way of making ids loses the
  spots once.
- A subagent has no key of its own: a source hands its work in as the turn and the requests of its session.

### 6. A source that fails, and the end of a session

A **source** is an object with a name, the agent, the profile, the kind (`registry`, `hooks`, `log`), whether a
process is one session, three numbers, and one function. `read(signal, held)` gets the keys of the sessions that the
model holds of this source. It gives every session that it sees, read or "there, and not read", and for each held one
that it does not see any more, what it knows about its process. Or it says that nothing is set up (`absent`). The
numbers: how often it is read, after which time a read counts as failed, and for how long a reading is fresh. **The
package has no default for them.** A source without them is refused, and the item of each source sets them. So is one
whose readings are not fresh for longer than the other two together: its sessions would get old between two good reads.

| What happens | State of the source | Its sessions |
|---|---|---|
| The read answers in time | `ok` | As read |
| One entry cannot be read or named | `ok` | Only that session gets no new reading. The fault is reported |
| A held session is not in the list any more | `ok` | `ended` when the source says that its process is `gone` or `replaced`. Otherwise no new reading: it gets old |
| It says `absent` | `absent` | The same: nothing ends because a folder is not there |
| Two entries are the same session | `ok` | Neither counts, and the fault is reported |
| The answer is not of the agreed shape, or has more than 1000 sessions and requests | `failed`, with the reason "invalid" | They keep what they showed. Nothing of the answer is used |
| It throws, or the list itself cannot be read | `failed`, since the first such read | They keep what they showed, with the old `readAt` |
| The time limit passes | `failed`, with the reason "late". The signal is aborted | The same. **An answer that comes after the limit is dropped,** also a good one |
| The old read has not ended when the next is due | still `failed` | No second read is started on top |

**Only a process that is gone, or the word of the source, ends a session** (row 1). Tried on the first draft, where a
missing entry was enough: a waiting session that was missing for one read stayed "Ended" for as long as it lived.

- **`ended` is final** for that key: no later reading brings it back.
- **A session that is already over at the first look is not shown.** Files that killed sessions left behind give no
  tiles.
- **When the hub stops showing an ended session, the model remembers its key** for as long as the source still lists
  it, so the next read does not bring it back. It forgets it after ten reads in a row without it: one read proves
  nothing. **One that was over at the first look is remembered in the same way,** or a read without its start time would
  show it as alive.
- **A reading is fresh for the time that its source declares,** measured by two clocks, and both have to agree: the
  clock of the day, in which `readAt` is told, and a clock that only runs forward. A reading from the future is old.
  Tried on the first draft: with the clock of the day alone, a clock set back by 30 minutes kept a dead source
  "working" for 30 minutes. The second clock alone is not enough either: on Linux it stands still while the machine
  sleeps. Tests: set back, set forward, slept.
- **An old reading makes the session `stale`** (row 2). Until then the tile shows the last status, and "read 8 s ago"
  grows: that is "keeps the last state and marks it old". Advice for the registry in B-109: fresh for 10 seconds.
- **No alert is raised or ended by a failed read** (research rule 3): a session leaves `stale` only by a good reading.
- **Each source has its own timer and state.** One that throws changes only its own state. The error goes to a
  function that the hub hands in, which logs it. The state has a reason as a word (`threw`, `late`, `invalid`) and
  never the text of an error, which can hold a path. Before its first read has ended it has no state (`null`). The
  clocks and the timers are handed in.
- **Whatever is thrown while an answer is taken stays with its source,** also by the function that logs. The hub ends
  itself on an error that nobody catches, so one source would stop all. When a fault cannot be told, the state says it:
  `failed`, until the function works again.
- **One answer has at most 1000 sessions and requests together.** The work for it grows with the square, and
  nobody else in the hub gets a turn meanwhile. Tried: 1000 sessions take 10 to 50 ms for each read, 4000 take 100 to
  380 ms, 16,000 took 5 s. One person has some tens of sessions, and
  files that killed ones left behind may be some hundreds. An answer can name 1000 missing ones on top of those that it
  was asked about.

**What this cannot do,** so "cannot blind the others" has limits, and `packages/agents/AGENTS.md` and the spec say them:

- **Code that does not give the thread back** stops the whole hub, and no timer runs. A source that reads a foreign
  database or a file of unknown size does it in a child process, which is killed at the limit, as B-023 did.
- **File reads share four threads in Node.** Tried: with four reads that hang, no other file is read, also after all
  four were aborted, and the hub's own files wait too. So **a source has at most one file read open at a time,** and a
  path that is not on a local disk is read in a child process. The reader of B-031 starts all files at once; the port
  in B-109 must not. Not tried: a share that hangs on Windows.

**How the page can say "a source has failed": it cannot, and that is missing in the contract.** The stream has
sessions and devices, and `notices` that are fixed when the hub starts. The approved pictures need more: "No agents
connected" (every source is `absent`), "Can't tell", which source is not read and since when (one is `failed`), and
the section Agents of the settings. That is a third topic of the stream, with one entity for each source: its agent,
its kind, its state and since when. The package gives exactly these. **Not built here. It is a new item, to be named
by the orchestrator: "The stream tells the state of every source", after B-109 and before B-209.**

### 7. Who marks a result as read

Nobody, in this change. With the advice of the question, the band goes with the next turn or the end of the session,
and the model needs no function for it. "Read" as something that the user does on the dashboard comes with **B-211**,
which opens a session, or with "Got it" of B-209: that item adds the function to the model, and the action with its
route, scope, key and audit.

**Where it lives:** in the memory of the hub, in the object that holds the sessions. After a restart nothing is
unread (B-210: "Starting the hub raises nothing for old results"), so this item has no stored data.

### 8. Nothing in the contract

The first draft added `openRequests` to a session. It is cut: the registry names one reason, so no source can give 2
before B-202; no tile reads the field; and it would take a version number that B-111 or B-125 may need. The model
counts already. **B-202 is the first item that needs the field,** because it brings the first source that can have two
requests open; it adds the field and the tile line "2 requests are open".

### 9. The six situations, "for every agent"

Only Claude has any evidence, and no reader is in the package yet. So the item cannot mean a test with every agent's
files. It means:

- **The model is the same for every agent,** and the six situations plus "two requests" are one table of facts and
  expected statuses, in `packages/agents/test/situations.ts`.
- **It is run for three kinds of source:** one that reads everything (Claude's registry), one that cannot see waits
  (Grok Build 2.x, the Cursor CLI), and one without a process (Codex through hooks, a cloud session). Where a kind
  cannot tell a situation, the expected status says so: waiting, working or idle without sight of waits is `unknown`,
  and killed without a process is `stale` until the source says `ended`.
- **Each item that brings a reader runs the same table on its recording** (B-109 and B-203 for Claude, then B-204 to
  B-206). That is where "for every agent" becomes true, and their "Done when" should say so.

| Situation | Facts, for a source that reads everything | Status |
|---|---|---|
| Working | `running`, turn `running`, no request | `working` |
| Waiting | the same, one request `permission` | `awaiting-permission` |
| Idle | `running`, turn `over` | `idle` |
| Killed | not in the list, or still listed as working; the process is `gone` | `ended` |
| Reused PID | `replaced`, the file still says a wait | `ended`, and no wait is counted |
| Subagent | a helper works and the session itself waits for it | `working`, one session |
| Two requests | a `permission` and an `input` open; then one is answered | `awaiting-permission`, 2 open; then the status of the other one, 1 open |

### 10. Mutation tests

- **Which files:** all of `packages/agents/src` but `index.ts`.
- **A second run with its own threshold,** in a second config file. One run over core and agents would have one score:
  a table that is tested completely would lift it, and core could lose tests without anybody seeing.
- **In CI each run has a job, side by side** (`pnpm mutation --only=core` and `--only=agents`). One after the other they
  took 122 to 187 s, and the budget is 3 minutes.
- **The random model of the tests is not part of it.** It touches every line, so it would run for each mutant: with it,
  the run was not done after 9 minutes.
- **Without an argument, `scripts/mutation.mjs` starts Stryker once for each config,** one after the other, in the same throwaway
  home, and stops at the first that fails. `test/mutation.int.test.ts` expects one start with exactly `run` today, so
  it changes with the script: each start gets `run` and its config, a SIGTERM reaches the one that runs and starts no
  next one, and each run writes its own report file, or CI uploads only the last.
- **The threshold** is the first measured score minus 5, as ROADMAP §7.2 says.
- **Time:** tried with the throwaway code, 239 mutants took 25 s on two cores. The job of core takes 70 to 80 s in CI,
  so both stay under 3 minutes. Built: some 940 mutants, 84 to 128 s in CI.
- **CI:** `mutation.yml` also starts for `packages/agents/**` and the new config. `pnpm verify` does not change.

## What the attack changed

The second model wrote decisions 2 to 6 of the first draft down as code and ran them. All of its 14 findings are taken
over, one of them (4) with a correction; the pull request answers each in one line.

| First draft | Now |
|---|---|
| A reading without a name failed the whole read | Only that session gets no reading |
| Missing from a list, or an `absent` folder, ended a session | Only a process that is gone, or the word of the source |
| The key left out the agent's id, for every agent | The source says whether a process is one session |
| "One reading decides" between two sources | Cut; B-202 |
| Freshness by the clock of the day | By two clocks |
| `openRequests` in the contract; `markRead()` | Cut; B-202 and B-211 |
| A source blind to waits and without a turn: "Probably idle" | `unknown` |
| Three questions | One, with the option that was missing |

## What the building added

The rules above have all of it. In short, where the first text was silent or two of its sentences did not fit:

1. A session that is over at the first look is remembered too, and nothing is forgotten after one read (decision 6).
2. A `finished` that is not known takes no result back, and may come late (decision 2).
3. A turn that is not known is not "another state": the last one that was known counts, for a result and for a dialog
   (decision 2).
4. Whoever waits counts as being in a turn, also when the source says "over" or nothing about it. So a result after a
   wait is new, and a dialog that stopped a turn stays a question.
5. Next to an open menu, the time of a reading is the one of the menu. It is not used to see a new turn.
6. An entry that cannot be read can say what is known of its process (decision 2).
7. A chat without an id, where a process has several, is `unknown` and not left out (decision 5).
8. An end by the process counts since the read that found it (decision 3).
9. Two readings of one session in one read: neither counts (decision 6).
10. The agent is a field of the source, and a source has no state before its first read has ended (decisions 2 and 6).
11. The random model is no part of the mutation run (decision 10).
12. After the check of a third model: an id is given once (decision 5); an answer has a limit, what is thrown stays with
    its source, and `freshMs` has a lower limit (decision 6).

## What it cannot tell

Each needs a reader that knows more, so B-109 and B-203 decide about them. In none of them a wait that can be told apart
from others is hidden.

- **A reused PID, and neither a start time nor an id of the agent.** The reading belongs to the session that had the PID.
  If that one has ended, the new session is not shown at all, also when it waits. On Linux this is possible until B-203
  reads the start time. Without the start time alone, the new one shows up in the old tile until that time is read.
- **Two entries of one PID where a process is one session, and one of them waits.** They are one session that came twice,
  so neither counts: a known session gets old, and a new one is `unknown`. The wait is not shown. Claude's registry has
  one file for each PID, so it cannot give this.
- **A menu that is opened and closed between two reads** moves the time of an idle session. "Another time" then shows an
  old result as "Done, not read", if the source still says `finished`.
- **An entry that was never read, and whose file then goes away,** stays `unknown` for as long as any program has its PID.
- **A new chat in the same terminal while no start time is known** is a second tile. The first one gets old until the
  process ends.
- **A machine that slept and whose clock was then set back by as much.** Both clocks say that no time went by, until the
  next read.
- **A source whose read never ends** is not read again until the hub restarts: no second read is started on top.

## If the owner answers otherwise

| Answer | Changes |
|---|---|
| a | The rule for "unread" in decision 2: `finished` `null` counts too, and `done` is not verified then |
| b | As a, and a timer in the object that holds the sessions. The time is a setting, so it waits for B-111 |
| c | Nothing here. B-203 does not read the end of the log |

## Risks / Trade-offs

- **The model is built before a real reader exists.** → Only rows with evidence are tested as situations. B-109 is
  the first check against a real file, and may find a fact that is missing. A new row is cheap.
- **Whether Claude Code removes its file for a moment while it writes it is not known.** → It cannot end a session any
  more: only a process that is gone does.
- **On Linux every status is "Probably"** until a start time is read there. → The owner's machine is Windows. B-203.
- **The limits of decision 6 are rules for readers, and nothing checks them.** → `packages/agents/AGENTS.md`, and a
  line in `REVIEW.md`.

## Documents

- `packages/agents/AGENTS.md` (new) and its `CLAUDE.md`; the list of folders with a guide in the root `AGENTS.md`.
- `docs/ROADMAP.md` §3: the row of `packages/agents` ("B-201 starts it; B-109 adds the Claude reader") and the
  sentence of "Where agent code goes" that says B-109 ports into it; §7.2, the row "Mutation".
- `CONTRIBUTING.md` → "CI pipeline", for the second mutation run. `REVIEW.md`. `CHANGELOG.md`.
- `docs/design/README.md` is not changed: the answer to the question goes there with B-209, which updates the brief.
