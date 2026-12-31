# Design

## The gist

- **What this is.** The part that turns what m-control can read about an agent into the one status on its tile. It is
  a new package, `packages/agents`, with no screen and no agent of its own: facts go in, a status comes out.
- **Facts stay apart.** Is the process there, does a turn run, which requests are open, is there a result that nobody
  read, and how old is the last good reading. The status is worked out from them by one table of 13 rows
  ([the table](#3-the-table-facts-in-status-out)), and a test goes through every combination.
- **Nothing is guessed silently.** What a source cannot say comes out as "Status unknown" or with "Probably". A wait is
  never hidden by another fact.
- **A source that hangs or breaks blinds nobody else.** Each has its own time limit. Its sessions keep what they
  showed, with the age of the reading, and then become "No reading".
- **Built before the first real reader on purpose.** Only what the repository can carry is fixed; the rest is marked
  with the item that settles it ([what carries what](#what-carries-each-part)).
- **Three questions are yours.** None of them changes more than one row of the table, so all of the package can be
  built before you answer. Question 3 is the one that would cost the most later.
- **One thing is missing in the contract and is not built here:** a way to tell the page that a source has failed
  ([decision 6](#6-a-source-that-hangs-throws-or-answers-late)).

## The questions for the owner

Words: a **turn** is one piece of work of an agent, from your message to its answer. A **request** is the agent asking
for a permission or for an answer in the middle of a turn. A **source** is one place that m-control reads, such as the
folder where Claude Code keeps a file for every running session (the **registry**).

### 1. "Done, not read": when does it end by itself?

A session that you answer in its terminal cannot tell m-control that you have read its result. m-control sees only
that the turn is over. On the work machine it cannot even tell a turn that finished from one that you stopped with
Esc, because the hooks that could say so are blocked there. So the tile says "Probably done, not read".

| | What you see | Leads to |
|---|---|---|
| **a** | The band stays until something happens: you send the next message, the session ends, or you open it on the dashboard (that comes with B-211) | No result is lost. Until B-211, a session that you read in the terminal and then left keeps its band |
| **b** | As a, and after a time (30 min, a setting) it becomes "Idle" | A tidy board. A result that you did not read is taken for read: a guess, and a silent one |
| **c** | No "Done" unless a hook says that the turn finished. On the work machine: never, only "Idle" | Nothing is inferred. The band of the design is not seen on the machine that you use |

Another answer changes: **a line** (b: one rule and a setting, c: one row of the table).
**Advice: a.** The band is not the colour for "needs you" and raises no alert, so a band too many costs a look, and a
band too few costs a result. After a start of the hub, an old result is "Idle" in every option: the hub does not
remember results, so it starts silently, as decided for B-210.

### 2. A wait with a reason that m-control does not know

Claude Code writes why it waits, as a text. Two texts were seen on a real machine: "permission prompt" and "dialog
open" (the second is decided: it never alarms by itself, B-203). Any other text means that the session waits, and not
for what.

| | What you see | Leads to |
|---|---|---|
| **a** | "Probably needs an answer", lit as a wait | It can alarm for something harmless, such as a new kind of menu |
| **b** | "Status unknown", hatched | It never alarms. A real wait with a new reason is missed, which is the problem that m-control is for |

Another answer changes: **a line**. **Advice: a.** `agent-status` does the same today, and "Probably" says that it is
not sure.

### 3. An agent that starts helpers (subagents): one tile or several?

Claude Code can start helpers inside one session. Nothing in the repository shows how a helper looks in any source: it
is the one of the six situations of the item without evidence. So only the rule is fixed here, and tested with made-up
facts.

| | What you see | Leads to |
|---|---|---|
| **a** | One tile for the session. While a helper works, the session is "Working"; a request of a helper is a request of the session | The board shows what you can answer: one window. The tile cannot say which helper waits; the details can, later |
| **b** | A tile for every helper, next to its session | A board that grows and shrinks during one turn, and tiles that you cannot answer anywhere |

Another answer changes: **one component, and more later**: the model gets a parent for a session, the contract a field
for it, and the tiles (B-212) a way to group them. It is the only question whose other answer reaches beyond this
package. **Advice: a.**

## Context

[proposal.md](proposal.md) says why and what. From here on, this file is for whoever writes the code and knows only the
repository. Read first: `packages/contracts/src/session.ts`, `apps/hub/src/app/board.ts`,
`tools/agents/agent-status/lib/claude-sessions.js`, and "Rules this gives us" in
`docs/research/2026-12-22-market-research.md`.

**Nothing was tried for this design** but one thing: that an id made from a hash is a valid `Id` of the contract
(decision 5). Everything else is read or reasoning. No product code is on the branch.

## Goals / Non-Goals

**Goals:** "Done when" of the item, as corrected in the proposal: the model is specified, unit-tested and under
mutation tests; six situations and two open requests are tested for every kind of source.

**Non-Goals:** reading any real file or process (B-109, B-203); hooks (B-202); putting a session on the board of the
hub (B-109); a route or an action; stored data; the attention items (B-209).

## What carries each part

**Seen** means: on the real machine, in the probes of B-024 and B-031. The tests of B-031 use invented files, so no
recording exists yet: B-203 makes the first.

| Part | Carried by | Guess? |
|---|---|---|
| Facts kept apart, requests as a set | Research rules 1 and 2 (another project's code, checked there); the design: "2 requests are open" | No agent was seen with two requests. The model is tested with made-up facts; B-202 and B-204 bring real ones |
| Working, waiting for a permission, idle | Seen: `busy`, `waiting` with "permission prompt", `idle` after a deny. The three values are documented | No |
| Killed, a reused PID | Seen: the start time in the file equalled the one of the process, for three processes. Windows only | On Linux nobody reads a start time yet, so every status there is "Probably" (decision 5). B-203 |
| A status that is not known | B-031: an unknown value stays unknown | No |
| A reason for a wait that is not known | The field is seen, its values are not listed anywhere in the repository | Question 2 |
| "Done, not read" | The status of the design. No source was seen saying it | **Inferred**, and marked so. Question 1 |
| "Failed" | Only the name of a hook (`StopFailure`, B-203) | **Guess.** The row is in the table, and no source can make it true before B-202 |
| "Starting" | Seen: in VS Code the file came 14 s after the process | The row is in the table. B-203 decides whether a process without a file is shown |
| Subagent | The name of a row in another project's table, which could not be read from here | **Guess.** Question 3 |
| Two sources about one session | Nothing | **Guess**, so the smallest rule (decision 4). B-202 changes it with its recordings, in its own proposal |
| A source that hangs | B-023: a store of 10.6 GB, a child process, a time limit | No |
| Ids | Decision 2 of B-113 | No |

## Decisions

### 1. The package, and the line to B-109

`packages/agents` is `@m-control/agents`: a workspace as `packages/core` is one, TypeScript, built to `dist/`, with an
`AGENTS.md` and its `CLAUDE.md`. `pnpm boundaries` has its rule already. It imports `core` (the error classes) and the
types of `contracts`, and no zod at run time: the board of the hub checks what goes out.

| | B-201 (this change) | B-109 | B-203 |
|---|---|---|---|
| The workspace, its build, its place in `pnpm build`, `typecheck`, the aliases of Vitest and `tsconfig.json`, the mutation tests | **yes** | | |
| Facts, the table, the choice between sources, sessions over time, ids, the runner of sources | **yes** | | |
| The six situations as a table that a test of any reader can use | **yes** | uses it | uses it |
| The reader of Claude's registry, ported from `agent-status`, with its licence text | | **yes** | |
| From a file of the registry to facts (today `mapStatus()` and `processState()`) | | **yes** | "dialog open" after `busy` |
| The hub runs the sources and puts sessions on the board; `sensitivity`; the project from the folder | | **yes** | |
| How long a new `readAt` is held back, and how long an ended session is shown | | **yes** (its item says so) | |
| Watching the folder, the rescan, the helper process for start times, profiles, the cross-check, recordings | | | **yes** |

**The order: B-201 first, then B-109.** Not both as one.

- B-109 waits for B-108 and B-125, and B-108 for a check on the real machine. B-201 depends on nothing that is open.
- If B-109 came first, it would port `mapStatus()`, which makes one status straight from a file. That is the mixing of
  facts that this item removes, so the port and the adapter of the hub would be written twice.
- B-109 is done when something shows on the Xeneon. B-201 can be proven on Linux, in unit tests. One item with both
  could not be verified in one place.
- For B-109 the sentence "This item starts `packages/agents`" becomes "It adds the reader to `packages/agents`". The
  orchestrator changes the item.

### 2. The facts

One **reading** is what one source says about one session in one read that worked.

| Fact | Values | `null` means |
|---|---|---|
| `process` | `running`: the PID is there and its start time is the one of the session. `unchecked`: the PID is there, and the start time could not be compared. `gone`. `replaced`: the PID is there with another start time | The source knows no process (a cloud session, a hook) |
| `turn` | `starting`, `running`, `over`, `failed`: the last turn ended in a failure and none runs | The source cannot say |
| `requests` | A list, each with a key that is its own in the session, a kind (`permission`, `input`, `unknown`) and since when. Empty: none is open | The source cannot see requests. Never the same as empty |
| `finished` | `true`: the source says that the last turn came to its end by itself | It cannot say, as the registry |
| `since` | Since when the session is as it is, if the source has a time | Not known |
| `readAt` | When this read began | Never: it is the clock of the hub |
| `verified` | `false`: the source infers what it says (a log) | Never |

Next to them, a reading carries what a tile names and the model only passes on: `agent`, `surface`, `project`,
`title`, `branch`, each `null` when not known.

**"Unread result" is a fact of the model and of no source.** It becomes true when the model saw a turn run and then
saw it over, with no request open at the last look. It ends with the next turn, with the end of the session, and when
somebody calls `markRead()` ([decision 7](#7-who-marks-a-result-as-read)). A turn that was over when the hub first saw
the session leaves nothing unread. From a wait straight to `over` (you denied, so you were there) leaves nothing
either.

### 3. The table: facts in, status out

One pure function. The first row that fits decides. "Fresh" is in decision 6.

| # | Process | Reading | Turn | Requests | Unread | Status | `verified` is false when |
|---|---|---|---|---|---|---|---|
| 1 | `gone`, `replaced` | fresh | any | any | any | `ended` | never |
| 2 | any other | old | any | any | any | `stale`, with `lastStatus` | `lastStatus` was not verified |
| 3 | | fresh | any | one or more, a `permission` among them | any | `awaiting-permission` | A |
| 4 | | fresh | any | one or more, no `permission`, an `input` among them | any | `awaiting-input` | A |
| 5 | | fresh | any | one or more, all `unknown` | any | `awaiting-input` (question 2) | always |
| 6 | | fresh | `failed` | none, or `null` | any | `failed` | A |
| 7 | | fresh | `running` | none | any | `working` | A |
| 8 | | fresh | `running` | `null` | any | `unknown` | never |
| 9 | | fresh | `starting` | none, or `null` | any | `starting` | A |
| 10 | | fresh | `over` | none, or `null` | yes | `done` (question 1) | A, or `finished` is not `true` |
| 11 | | fresh | `over` | none | no | `idle` | A |
| 12 | | fresh | `over` | `null` | no | `idle` | always |
| 13 | | fresh | `null` | none, or `null` | any | `unknown` | never |

**A:** the reading is not `verified`, or `process` is `unchecked`.

- **Rows 3 to 5 stand before every turn,** so a wait is never hidden, also when a source says "over" and "waits" at
  once.
- **Row 8 is the rule of B-205:** a source that sees work and cannot see waits never says "Working". The tile says "It
  cannot say if it waits".
- **Row 12:** a request stops a turn, so a session without a turn is taken for idle, and says "Probably".
- **`unknown` and `ended` claim nothing, so they are never inferred** (B-113). `ended` comes from a process list that
  was read, and a list that could not be read gives `null` and never `gone`.
- **`ended` is final.** No later reading brings such a session back, and an old reading does not make it `stale`.
  The model keeps it until the hub says that it is not shown any more; B-109 decides after which time.
- **`lastStatus`** is what rows 3 to 12 gave at the last good reading, and `null` when that was row 13 or 8.
- **`statusSince`:** with a request, since the oldest open one. Otherwise `since` of the reading, or the time of the
  read at which the model saw the status change. A status that the hub found when it first saw the session, without a
  time from the source: `null`. With `stale`: the last good reading.
- **`openRequests`** (decision 8): the number of the list. `null` when `requests` is `null`, and with `stale`. 0 with
  `ended`.
- **The test** goes through every combination of 5 × 2 × 5 × 7 × 2 × 2 × 3 values (process, fresh, turn, seven lists
  of requests, unread, `verified`, `finished`): each gets exactly one row, and the row is the one of this table,
  written a second time in the test as data. With the mutation tests this is what "completely" means.

### 4. Two sources about one session

**One reading decides one session.** Among the fresh readings of a session: a verified one before an inferred one, and
among equals the one that was read last. `statusSource` is the source of that reading. One exception: `gone` or
`replaced` from any fresh reading ends the session, because a process that is gone runs no turn.

- **A reading that only gives `unknown` (rows 8 and 13) decides when no other fresh reading says more.** Otherwise a
  source that sees nothing would cover one that sees a wait.
- A source that cannot say a fact does not get its gap filled from another one. Mixed facts would need a `statusSource`
  for each, and the contract has one.
- **This rule is not enough for hooks, and that is left to B-202.** A registry is read every two seconds and a hook
  speaks once, so "read last" would always be the registry, and the ids of the requests that only a hook knows would
  never count. How an event and a state fit together needs the recorded payloads, which do not exist. B-202 changes
  this decision in its own proposal.
- Readings are of one session when they have the same key (decision 5).

### 5. Who a session is, and its id

- **The key of a session is its agent, its profile, its PID and the start time of that process.** Not the agent's own
  session id: in one terminal a session can be replaced by another one, and the tile is the place where you answer.
- **Without a start time** (Linux today, or a file without the field) the key is the agent, the profile, the PID and
  the agent's own session id, and `process` is `unchecked`, so every status says "Probably". A PID that comes back
  with another session id is another session.
- **Without a PID** (a cloud session, B-207; an agent that is only heard through hooks) the key is the agent, the
  profile and the agent's own session id. Such a session cannot be seen killed: it ends when its source says so, and
  is `stale` when the source is silent. B-202 and B-207 say what silent means for them.
- **A reading with none of these is refused,** and counts as a failed read of its source.
- **For the clients, `id` is a UUID made from a hash:** SHA-256 over the `hubId` and the key, cut to 16 bytes, with the
  marks of a UUID of version 8. Tried: the `Id` of the contract accepts it. So the same session has the same id after a
  restart of the hub, as decision 2 of B-113 asks, **and the hub stores nothing for it.** Nobody can read a PID or a
  time from it in passing, which is what the contract asks ("compare it, and read nothing from it"). It is no secret:
  whoever knows the `hubId` could try PIDs and times.
- A reused PID gives another key, so another id and another tile. The old session is `ended` (row 1).
- **Cost of another choice later:** once B-212 stores the spot of a tile by its id, a new way of making ids loses the
  spots once.
- A subagent has no key of its own (question 3): a source hands its work in as the turn and the requests of its
  session. If the owner answers b, a reading gets `parent`, and this bullet goes.

### 6. A source that hangs, throws or answers late

A **source** is an object with a name, the agent, the kind (`registry`, `hooks`, `log`), two numbers and one function:
`read(signal)` gives every session that it sees, or says that nothing is set up (`absent`: the folder of the agent is
not there). The numbers: how often it is read, and after which time a read counts as failed. **The package has no
default for them.** A source without them is refused, and the item of each source sets them: for the registry, B-109.

| What happens | State of the source | Its sessions |
|---|---|---|
| The read answers in time | `ok` | As read. A session that was there and is missing now is `ended`, when the source says that its list is complete, as a registry is. Otherwise it gets no new reading |
| It says `absent` | `absent` | It has none. Sessions that it had are `ended` |
| It throws, or what it gives is no reading | `failed`, since the first such read | They keep what they showed, with the old `readAt` |
| The time limit passes | `failed`, with the reason "late". The signal is aborted | The same. **An answer that comes after the limit is dropped,** also a good one |
| The old read has not ended when the next is due | still `failed` | No second read is started on top. The next starts when the old one ends |

- **A reading is fresh for a time that its source declares,** and old after it. Row 2 of the table then makes the
  session `stale`. Until then the tile shows the last status, and "read 8 s ago" grows: that is "keeps the last state
  and marks it old". Advice for the registry in B-109: 10 seconds, which is five missed reads and the time after which
  the page says that the hub hangs (B-123).
- **No alert is raised or ended by a failed read** (research rule 3). The model gives B-209 what it needs: a session
  does not leave `stale` for `ended` or `idle` without a good reading.
- **Each source has its own timer and its own state.** One that throws, in `read` or in a callback, changes only its
  own state. The error goes to a function that the hub hands in, which logs it; nothing is swallowed. The state has a
  reason as a word (`threw`, `late`, `invalid`) and never the text of an error, which can hold a path.
- **What this cannot do:** stop code that blocks the thread. A read that does not give the thread back, such as a
  query on a foreign database, stops the whole hub, and no timer runs. So a rule for `packages/agents/AGENTS.md`: a
  source that reads a file of unknown size or a foreign database does it in a child process, as B-023 did. B-205 is
  the first.
- The clock and the timers are handed in, so the tests run without waiting.

**How the page can say "a source has failed": it cannot, and that is missing in the contract.** The stream has
sessions and devices, and `notices` that are fixed when the hub starts. The approved pictures need more: "No agents
connected" (every source is `absent`), "Can't tell", which source is not read and since when (one is `failed`), and
the section Agents of the settings. That is a third topic of the stream, with one entity for each source: its agent,
its kind, its state and since when. The package gives exactly these four. **Not built here:** no source runs in a hub
before B-109, and the words on the page belong to B-209. Proposed to the orchestrator: a small item of its own,
after B-109 and before B-209.

### 7. Who marks a result as read

The model has `markRead(id)`: the unread result of that session ends, and the status is worked out again. **Nothing
calls it in this change.** It is a function and no action: an action needs a route, a scope, a key and the audit
(B-119), and something on the page to press. B-211 brings both, with the details of a session, and B-209 may call it
for "Got it".

**Where it lives:** in the memory of the hub, in the object that holds the sessions, and nowhere else. After a restart
nothing is unread. That is decided behaviour and no loss (B-210: "Starting the hub raises nothing for old results"),
and it keeps this item free of stored data.

### 8. The contract: one field

`AgentSession` gets `openRequests`: a whole number from 0, or `null`. "How many requests are open in it. null: its
source cannot say." The design needs it for "2 requests are open", and B-113 left it to this item.

- **A number, and not the list.** A list would show the ids of requests, and what an id of a request is depends on the
  hooks (B-202) and on the answers from the dashboard (B-214). The lane of B-209 is made in the hub, from the model,
  and does not need the list in a session.
- Version 8 of the contract, `pnpm contracts`, samples. In the hub, the made-up sessions get the field, and one of
  them has 2, in a scene that no approved picture shows. The page ignores the field until a tile reads it.
- **B-111 and B-125 are open and may each take version 8.** Whoever merges second takes the next number. This part is
  group 6 of the tasks and touches no file of groups 1 to 5, so it can wait for them, or be an item of its own.

### 9. The six situations, "for every agent"

Only Claude has any evidence, and no reader is in the package yet. So the item cannot mean a test with every agent's
files. It means:

- **The model is the same for every agent,** and the six situations plus "two requests" are one table of facts and
  expected statuses, in `packages/agents/test/situations.ts`.
- **It is run for three kinds of source,** which between them are all four agents as ROADMAP §3 describes them: one
  that reads everything (Claude's registry, Copilot's folder with a lock), one that cannot see waits (Grok Build 2.x,
  the Cursor CLI), and one without a process (Codex through hooks, a cloud session). Where a kind cannot tell a
  situation, the expected status is `unknown`, `stale` or "Probably", and the test says which: killed without a
  process is `stale`, waiting without sight of waits is `unknown`.
- **Each item that brings a reader runs the same table on its recording** (B-109 and B-203 for Claude, then B-204 to
  B-206): from the recorded input, through its reader, to the status of the table. That is where "for every agent"
  becomes true, and their "Done when" should say so.

| Situation | Facts, for a source that reads everything | Status |
|---|---|---|
| Working | `running`, turn `running`, no request | `working` |
| Waiting | the same, one request `permission` | `awaiting-permission` |
| Idle | `running`, turn `over` | `idle` |
| Killed | `gone`, the file still says `running` | `ended` |
| Reused PID | `replaced`, the file still says a wait | `ended`, and no wait is counted |
| Subagent (question 3 a) | a helper works and the session itself waits for it | `working`, one session |
| Two requests | a `permission` and an `input` open; then one is answered | `awaiting-permission` with 2; then the status of the other one, with 1 |

### 10. Mutation tests

- **Which files:** all of `packages/agents/src` but `index.ts`. It is all "state" in the words of ROADMAP §7.2.
- **A second run with its own threshold,** in a second config file. One run over core and agents would have one score:
  a table that is tested completely would lift it, and core could lose tests without anybody seeing. `pnpm mutation`
  still takes no argument and runs both, one after the other.
- **The threshold** is the first measured score minus 5, as §7.2 says, and the implementer writes the three scores
  into the config, as core has them.
- **Time: not measured,** because there is no code. The run of core takes 70 to 80 s in CI as a whole job (five runs
  of 2026-12-30). The tests here start no process and touch no file, so the guess is under a minute more, and the job
  under 3 minutes. If the first run says otherwise, the implementer reports it before going on.
- **CI:** the workflow `mutation.yml` also starts for `packages/agents/**` and the new config. It still does not run
  for other pull requests. `pnpm verify` does not change.

## What was decided here without the owner

| Decision | Why it is not a question |
|---|---|
| B-201 before B-109; no reader here | Decision 1 |
| One reading decides a session | The contract has one `statusSource`; the rest is a guess until B-202 |
| The id is a hash of the key | It keeps a promise of B-113 without stored data |
| No default time limit; each source declares its own | A number that nobody chose would hide in the package |
| A late answer is dropped | Otherwise two reads of one source could arrive in the wrong order |
| `unread` lives in memory only | B-210 decided that a start is silent |
| `openRequests` is a number | Decision 8 |
| The message for a failed source is not built | Nothing could send it yet; proposed as an item |

## If the owner answers otherwise

| Answer | Changes |
|---|---|
| 1 b | A rule in the object that holds the sessions: unread ends after a time. The time is a setting, so it waits for the settings of B-111 |
| 1 c | Row 10 needs `finished`. Without it: row 11 or 12 |
| 2 b | Row 5 gives `unknown` |
| 3 b | A reading gets `parent`; the contract a field for it, in a version of its own; the helper gets a key (its session's key and its own name). B-212 groups the tiles. The situation "subagent" then expects two sessions |

## Risks / Trade-offs

- **The model is built before a real reader exists.** → Only rows with evidence are tested as situations; the others are
  marked in "What carries each part". B-109 is the first check against a real file, and may find a fact that is
  missing. The table is one function, and a new row is cheap.
- **"One reading decides" will change with B-202.** → Said in the spec as the rule for now; the function is small and
  alone in its file.
- **On Linux every status is "Probably"** until a start time is read there. → The owner's machine is Windows. B-203.
- **A source that blocks the thread stops the hub.** → A rule and a review point, no check: nothing here can catch it.

## Documents

- `packages/agents/AGENTS.md` (new) and its `CLAUDE.md`; the list of folders with a guide in the root `AGENTS.md`.
- `docs/ROADMAP.md` §3: the row of `packages/agents` ("B-201 starts it; B-109 adds the Claude reader") and the
  sentence of "Where agent code goes" that says B-109 ports into it; §7.2, the row "Mutation".
- `CONTRIBUTING.md` → "CI pipeline", for the second mutation run. `CHANGELOG.md`.
- `docs/design/README.md` is not changed: the answers to the questions go there with B-209, which updates the brief.
