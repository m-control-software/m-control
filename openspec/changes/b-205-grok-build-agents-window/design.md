# Design

## Context

Written against `main` as it will be after #93 and both parts of B-202. What the code and the rules say today:

- **A status comes from the table only,** from facts that a reader gives, and `null` means "cannot say"
  (`packages/agents/AGENTS.md`). A source that cannot see requests is `unknown` in every state (`agent-sessions`).
- **The rules for a reader:** one file read at a time through `Patience`; what can block, a foreign database above all,
  runs in a process of its own that is ended at its limit; the reader says in `held` what it knows of the process of a
  session that left its list; `finished: true` only for the turn that ended last.
- **One process can hold many sessions** (`perProcess: 'many'`): then the PID, its start time and the id of the agent
  name a session.
- **B-023** found a store of 10.6 GB, in which a `LIKE` read the whole file. **B-205** says that the old reader found 0
  of 1,856 chats recent while the app ran, and that a shell which only named `cursor` counted as the app.
- **B-202** lets a hook add a wait and name its kind, and nothing else. Its program sends nothing when the marks of
  this app are in a payload, "until B-205 brings the events of that agent".

What the vendor says in public. Read on 2027-01-02; each page was served from a stored copy, whose date is given.
**No page says where an agent is stored, which states it has, or how one is opened by a link.**

| Fact | Where, copy of | State |
|---|---|---|
| The Agents window is the desktop app; the editor is the same app, and both can be open. It runs local agents, cloud agents, agents on a remote host and in worktrees | `docs.grok.com/build/agents-window/agent/agents-window`, 2027-01-01 | Confirmed |
| Under the new name the app keeps the old ones: `~/.cursor/hooks.json`, `C:\ProgramData\Cursor\hooks.json` for an organization, `~/.cursor/managed/team_<id>/hooks/` for a team, `cursor_version` in a payload, downloads from `cursor.com` | `…/agents-window/hooks`, 2027-01-02 | Confirmed |
| The newest desktop version is 3.36, of 2026-12-23; there were four in December | `grok.com/product/build/changelog`, live | Confirmed |
| The hook events of the desktop app: 18 for an agent. **None is "asks for a permission" or "asks a question"** | `…/agents-window/hooks`, 2027-01-02 | Confirmed |
| `stop` has `status`: `completed`, `aborted`, `error`. `sessionStart` has `is_background_agent`. Every payload has `conversation_id`, `user_email`, `workspace_roots`, `transcript_path` | same | Confirmed |
| A hook for `beforeShellExecution`, `beforeMCPExecution`, `beforeReadFile`, `preToolUse` or `subagentStart` decides a permission, and an answer that is no valid JSON **blocks** the action | same | Confirmed |
| On Windows the app runs a hook command through PowerShell | same; changelog 3.34 to 3.36 | Confirmed. **What that costs on the machine is not** |
| The app also runs the hooks of Claude Code's settings files, with the events that both have. `Notification` and `PermissionRequest` are "not supported". A setting turns the import off; it is on by default | `…/reference/third-party-hooks`, copy without a date, page of 2026-11-23 | Confirmed |
| Whether an organization can turn off the hooks of a user | `…/enterprise/llm-safety-and-controls`, 2026-12-31 | **Not on any page** |
| A question of the agent does not stop its turn: it "keeps working while it waits" | `…/agent/overview`, 2027-01-02 | Confirmed |
| Approvals: by default a model reviews a command, and the user is asked only for what it will not pass | `…/agent/security/run-modes`, 2027-01-02 | Confirmed |
| The only documented link is `cursor://anysphere.cursor-deeplink/mcp/install`. None opens an agent | `…/mcp/install-links`, 2027-01-01 | Confirmed that none is documented |
| Cloud agents run in a machine of the vendor and are listed in the desktop app, on the web and on a phone | `…/cloud-agent`, 2027-01-01 | Confirmed. How the app stores one is not |
| The `grok` CLI has its own folder, `~/.grok`, its own hook files and its own session commands | `docs.grok.com/build/features/sessions`, 2027-01-01 | Confirmed; not part of this change |

What only the machine can say, and the probe asks: where an agent of the window is stored and in which form; what
changes there when one starts, works, asks for a permission, asks a question, finishes, is stopped, and is stopped
while it asks; whether two agents can be told apart; which of the two hook files exist and which known events they
name. What a failed turn leaves it says only if the owner does the last step, which needs a minute without network.
**What the probe does not say:** which process is the app, whether a policy key is set and which link scheme is
registered (it starts no other program and reads no registry, because that looks like an attack on a managed
machine); whether the app runs a hook of the user there and how long that takes (only an installed hook says it); and
whether a link opens one agent.

## Goals / Non-Goals

**Goals:** the owner sees on the board that an agent of the Agents window waits or has finished, wherever the app lets
that be read; where it does not, the tile says so; a store of any size, locked, damaged or changed by an update, stops
nothing else.

**Non-Goals:** everything in the table "What this part leaves out" of `proposal.md`.

## Decisions

### 1. The probe decides what is built

| The report shows | What is built | What a tile can say |
|---|---|---|
| **A.** A store with one entry for each agent, a word for the state of its turn, and something that is set while steps 2, 3 and 5 wait for him and not while steps 1 and 4 write | The reader, which sees everything. The hooks add only how a turn ended, if the store lacks that | Every status |
| **B.** The entry and the state of a turn, and nothing that differs between "works" and "asks" | The reader, which cannot see requests, and decision 4. The hooks as in A | There, `done`, `failed`, `ended`. While a turn runs: `unknown` |
| **C.** Nothing that can be read: the state is only in the memory of the app, in a form that only the app can read, or in the cloud | No reader. This change is cut to the hooks, with a rule that B-202 left open: a session that only a hook knows. It is proposed again, and the owner is asked again | As B, and only while hooks run there |
| **D.** As C, and no hook arrives on that machine | Nothing. `mctl doctor` says that this agent is not visible here, and why | Nothing |

In A and B the deltas stand as they are, with the names of the store filled into the tasks. In B the delta of
`agent-sessions` gets decision 4. In C and D the owner gets a new, shorter proposal before any code.

What the reader reads is chosen from the report in this order: a small file for each agent or a list; else the end of
a file of lines for each agent; else a database, by key. The first that shows a wait wins, and two are joined only by
the id of the agent.

### 2. The app is the process, and many agents live in it

The reader finds the app by the name of its program and by the fact that its parent is not the same program. The probe
does not look at processes, so both are looked up when the recording is made. It takes that PID and its start time for
every agent, with `perProcess: 'many'`, so that the id of the conversation tells two agents apart. The start time
comes from the helper that Claude's reader uses on Windows.

- The app is closed: every session of it is `ended`, also one that waited. It is true: nothing there can be answered
  until the app is open again. Then the agents are new sessions.
- A command that only names the app is no process of it, because the name of the program counts and not the text of
  a command line.
- Alternative: no process, as for a session in the cloud. Then nothing ever ends a session but a word of the store,
  and a closed app leaves tiles that wait forever.

Which agents are sessions: those whose entry changed in the last 12 hours. The store keeps every agent since the
install, and the window lists them all. 12 hours is a working day; a tile that has been `idle` since yesterday is no
help. The number is one constant.

### 3. How the store is read

| The rule | How it is kept |
|---|---|
| What can block runs in a process of its own | One small program of `packages/agents/src/node/`, started by the reader, which opens the database read-only, answers one question and closes it again. No answer within 5 s: it is ended, the read has failed, a new one is started for the next read, five times in a row at most |
| Never a scan | Before its first read the program asks for the plan of each of its queries, and refuses one that does not use an index. The newest agents come through the index that B-024 found, each entry by its exact key |
| Never a copy | B-023 copied a locked store when it was small. The hub reads every 2 s: it fails that read and tries the next |
| A store of any size | The size of one entry is asked first. Above 8 MB only its beginning is read, as B-023 does, and a field that is not there is "not known" |
| One file read at a time | A plain file of the app goes through `Patience`, one second each, as every file of Claude Code |
| `held` | For a session that left the list: what is known of the process of the app |
| `finished` | `true` only when the store, or a hook (decision 6), says that the turn which ended last ended by itself. Else `null` |
| A schema that changes | The program checks the tables, columns and the index that it uses at every start. One missing: the source is failed. A field of an entry missing, of another type, or a word that is on no list: that fact is `null` |

Every 2 s, a limit of 5 s, fresh for 10 s. `scripts/measure-sessions.mjs` gets a line for this source, and the owner
says the number of his machine.

**A read-only look at a database of this kind still uses the small file next to it that the app and every reader
share** (`-shm`), and holds a read lock for some milliseconds. It writes no data, and it is what B-023 and the probe
do. The alternative that touches nothing reads the database as if nobody wrote to it, and misses the last seconds:
exactly what a status is.

### 4. Where waits cannot be read, a tile says so, and still says "Done"

Only with answer B or C. `agent-sessions` says today that a source which cannot see requests is `unknown` with and
without a turn. For this app a turn that has ended has no open approval: an approval is a step of a turn. So the
requirement "A source that cannot see requests never looks calm" is changed to: `unknown` while a turn runs or may
run; and when the source says that the last turn is over and how it ended, the status that follows from that. The
recording has to show it: a `stop` never arrives, and the store never says "over", while an approval or a question is
open. Steps 2, 3 and 5 of the probe say it first: a request stays open for ten seconds in each, and the last one ends
with a stop. If the report or the recording shows one case against it, this decision falls and such a tile is
`unknown` always.

A question of the agent does not stop the turn (see the table), so it is covered by the same word: `unknown`.

### 5. Hooks: two events, and never one that decides

**Is there a wait that only a hook can tell? No.** The app has no event for a permission and none for a question, and
it does not pass Claude's on. What a hook of this app can say is when a turn ended and how, at once.

- **`stop`** with its `status`, and **`sessionEnd`**. The id is `conversation_id`, the word is `status`:
  `apps/hook/report.js` learns those two names for the harness `grok-build`.
- **Never `beforeShellExecution`, `beforeMCPExecution`, `beforeReadFile`, `preToolUse` or `subagentStart`.** The program
  of B-202 prints nothing, and for these events the app blocks the action on an answer that is no valid JSON. A program
  that printed "allow" would approve commands in the name of the owner.
- **Not `beforeSubmitPrompt`:** the prompt waits for the hook, and on Windows that is a start of PowerShell and of Node
  before every turn. After `stop` nobody waits.
- **The guess "a tool began and did not end, so it probably waits"** is not built. It needs the events above, and a
  long build looks the same as a prompt.
- **The harness:** the word in the command says `grok-build`, and the marks of the app are in the payload. With the
  word `claude` and those marks the app runs an imported hook of Claude Code: nothing is sent, as B-202 has it.
- **The file:** the app has one hooks file of the user and no folder of files, so m-control has to edit a file that
  other tools share. It does it as part 2 of B-202 does for Claude Code: a pure function in `packages/agents`, written
  by `mctl`, a backup, and no change to a file that is not plain JSON, is a link, or changed meanwhile. The command is
  a line for a shell, because the format has no list of arguments. A home folder with a quote in its path is refused.
- **A policy:** none is documented, so `status` cannot say "blocked by policy" from a file. It says whether the hub
  has got an event of this app since its start. Nothing else is proof on a managed machine.

### 6. The rule for two sources: as B-202 has it, and one sentence more

B-202: a hook adds a wait, names its kind, and never says that a turn runs, is over or has failed. For this agent
that rule leaves a hook nothing to say: it has no event for a wait.

The sentence more: **when the files say that no turn runs and that nothing is open, and cannot say how the turn
ended, a hook of that turn says it.** It is the same idea as naming the kind of a wait: the files decide that
something is so, and a hook says what it is.

- It hides no wait: it counts only in a reading that has no turn and no request.
- A late `stop` does nothing: it has to be of the turn that ended last (the delta has the two limits).
- A made-up event can turn `idle` into `done` or `failed` for one session. That costs a look.
- When B-202 is merged, its requirement "A hook never takes a wait away" loses the words "is over or has failed, or
  make a result unread" for this one case. The delta here adds a requirement and does not rewrite that one, because
  it is not on `main` yet; the session that builds this joins them.

If the store itself says how a turn ended (answer A may show it), the hooks add only speed, some hundred milliseconds
against a read every 2 s. Then they are still built, because the owner has asked for them, and the tile does not
depend on them.

### 7. Where the cloud begins

A session of this reader runs on this computer. An agent that the store, or `is_background_agent` of a hook, marks
as one of the cloud, and one that runs on another computer, is left to B-207, which knows it by the vendor's list.
While B-207 is not built, such an agent has no tile.

Where the store does not say where an agent runs, it is shown as a local one. That can be wrong in one way: a cloud
agent has a tile that ends when the app is closed. Hiding it would be wrong in the worse way. The probe starts no
cloud agent; the names of the fields will show whether there is a mark.

An agent that is handed from the cloud to this computer, or back, is a new session on each side.

### 8. Opening an agent, and its buttons: out

- **The conversation (B-211):** the reader gives no conversation, so the page says that this agent cannot show one.
  Reading it means taking the text of a conversation out of a store that nobody documents, with its own list of what
  may leave. That is an item of its own, after the recording.
- **"Show the window" (B-142):** it would bring the app to the front, and the owner would still have to find the agent
  among the others. No link to one agent is documented, and the probe does not look which scheme is registered. Trying
  a link is a five-minute step for the owner in that later item.
- **"Open the folder":** the folder is content of the store, and #93 lets a source answer it. Not in this part; it
  comes with the conversation.

### 9. The recording, and the versions

`scripts/record-grok-build.mjs`, written after the report and in the way of B-133: it makes every value new while it
records, writes only fields of a list, and `pnpm leaks` gets its rules. The owner records the steps of the probe, and a
turn that fails if one can be made. `packages/agents/test/situations.ts` runs on it, with the column that the answer
gives: `everything` for A, `blind` for B.

What cannot be recorded is made up and says so in the file: a reused PID, a store that an update has changed.

The app had four versions in December. A recording for each is not possible. So a field that changed is "not known"
by itself (decision 3), and only a new major version makes every tile say "probably", until the probe has run again.
This is open question 3.

### 10. Where the code goes

| What | Where |
|---|---|
| The reader, what leaves an entry, which agents count | `packages/agents/src/grok-build-*.ts`, pure |
| The program that reads the database | `packages/agents/src/node/` |
| The two events and what they mean | `packages/agents/src/grok-build-events.ts` |
| The new text of a hooks file | `packages/agents/src/grok-build-hooks.ts`, pure; `mctl` reads and writes |
| Its line in `AGENTS` | `packages/agents/src/profiles.ts` |

`packages/agents/AGENTS.md` gets "Rules for the store of Grok Build", as it has them for the files of Claude Code.

## Risks / Trade-offs

- **The app changes its store in an update, weekly.** → Decision 3: a failed source and old tiles, never zero; a
  changed field is "not known".
- **The answer is B, and most tiles of the agent that is used most say `unknown` most of the time.** → It is the truth.
  Open question 2.
- **PowerShell for every `stop` may take seconds on the machine** (B-024 measured 3.5 to 5.4 s for a start). → Nobody
  waits for `stop`. `mctl hub hooks try` gets a second way to run, through the shell that the app uses, and the owner
  says the number before `install` is advised.
- **An organization may see a changed hooks file.** → `install` runs only when the owner runs it, and `remove` undoes
  it.
- **The read-only look is not free of any trace** (decision 3). → Said here and in the page of the probe.
- **The probe has not run on Windows, and never against the real app.** → Its report may lack an answer. Then it is
  corrected and run again; it is some minutes.
- **This change waits for B-202 and #93.** → The reader does not: it can be built on `main`, and the hooks follow.

## Steps for the owner

Before anything is built:

1. On the computer with Grok Build: `node scripts/probe-grok-build.mjs`, and the six steps that it names. You should
   see "Done." and the path of the report. Read the file, and attach it, with the words that the screen asks for.

After an install of a version with the reader:

2. Open the board, then start an agent in the Agents window. You should see a tile of Grok Build within some seconds.
3. Let it ask for an approval. Say what the tile shows.
4. Quit the app. You should see the tile end.

After `mctl hub hooks install`:

5. `mctl hub hooks status`. Let one turn end in the app, and run it again. You should see that an event has arrived,
   or that none has.

## Open questions for the owner

### 1. What of B-205 is built, and in which order?

| | What happens | What it leads to |
|---|---|---|
| **A. The Agents window, then its hooks** | This proposal. First the tiles, from what the app keeps on disk; then the two hooks | You see your agents as soon as the first half is merged. The CLIs stay out until you want them |
| **B. The Agents window, and hooks only if they are needed** | As A, and the hooks are built only when the report shows that the app does not say how a turn ended | Nothing is written into the hooks file of the app unless it changes a tile |
| **C. Everything the item names** | Also the `grok` CLI and the CLI of Cursor: two more stores, two more recordings | About twice the work, for programs that you have not named |

**Advice: A.** You asked for hooks at once, and after `stop` nobody waits for them. B if the number of step 5 is bad.

### 2. If the app does not show a wait: what does a tile say while the agent works?

Only asked if the report shows no difference between "works" and "asks you".

| | What happens | What it leads to |
|---|---|---|
| **A. "Cannot tell"** | While a turn runs the tile says that it cannot tell whether the agent works or waits. When the turn is over, it says "Done", "Failed" or idle, for sure | You know at once when an agent has finished. A prompt for an approval is not shown, and not denied either |
| **B. "Probably works", then "Probably waits"** | After a minute without any change the tile says "probably waits" | Sometimes right. A long build or test looks the same, so the tile cries wolf |
| **C. No tiles for this agent** until a wait can be read | Nothing of this agent is on the board | The board never says less than it knows, and you look at the window as today |

**Advice: A.** Then the recording shows how long a real wait is silent, and B can be added with a number.

### 3. The app is updated every week. When is a tile trusted?

| | What happens | What it leads to |
|---|---|---|
| **A. Every new version is "probably"** until you have run the probe again | About ten minutes of yours each week | The board never claims more than was seen |
| **B. Only a new major version is "probably"** | Within 3.x a tile is trusted while the store has the fields of the recording. A field that changed is "cannot tell" by itself | No weekly work. If the vendor changes what a field means and not its name, a tile is wrong until somebody notices |

**Advice: B.**
