# packages/agents — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. It turns what can be read about a session of an AI agent into
the one status on its tile: facts go in, a status comes out. What it promises is the spec `agent-sessions`.

## What is in it

| File | What it does |
|---|---|
| `packages/agents/src/facts.ts` | The shapes: what a source says about a session |
| `packages/agents/src/status.ts` | The table: facts in, status out. One pure function |
| `packages/agents/src/identity.ts` | What names a session, when a reading belongs to one, and its id for the clients |
| `packages/agents/src/history.ts` | What takes more than one reading: an unread result, a dialog, since when |
| `packages/agents/src/hook-facts.ts` | What hooks have said about one session, laid over its reading before the table |
| `packages/agents/src/hook-lists.ts` | The list of each agent: what an event of it says |
| `packages/agents/src/sessions.ts` | The sessions of one source over time: which one a reading belongs to, how it ends, when it is old |
| `packages/agents/src/check.ts` | What a source gave, checked once and copied |
| `packages/agents/src/sources.ts` | Reads every source by itself, each with its own timer, limit and state. What the hub uses |
| `packages/agents/src/claude-registry.ts` | The reader of Claude Code: lists the session files, opens those of processes that are there, and answers for the held sessions |
| `packages/agents/src/claude-file.ts` | The text of one session file to a reading. Every field that leaves a file is picked here |
| `packages/agents/src/claude-log.ts` | The text of the end of a log to its last message. Every field that leaves a log is picked here |
| `packages/agents/src/claude-events.ts` | The list of Claude Code, and why some events are not on it |
| `packages/agents/src/claude-hooks.ts` | The text of a settings file of Claude Code to the one with the hooks of m-control, or without them. It opens nothing |
| `packages/agents/src/claude-policy.ts` | Whether a policy is seen that may block the hooks of a user |
| `packages/agents/src/claude-version.ts` | Whether only a Claude Code runs in a folder that is too old for the hooks |
| `packages/agents/src/claude-logs.ts` | When the end of a log is read for a status |
| `packages/agents/src/claude-find.ts` | Which log belongs to a session, for the status and for a conversation |
| `packages/agents/src/claude-conversation.ts` | One line of a log to entries of a conversation. Every text that leaves a log is picked and cleaned here, and the names of the tools of Claude Code are here alone |
| `packages/agents/src/claude-conversations.ts` | A part of a log for one request: its limits, its cursors, its slices |
| `packages/agents/src/conversation.ts` | What is asked of a source that can read conversations, and what it answers |
| `packages/agents/src/clock.ts` | Both clocks and the timers, which the hub hands in |
| `packages/agents/src/one-at-a-time.ts` | One read of a conversation at a time for the whole hub, with a limit for each request |
| `packages/agents/src/profiles.ts` | The section `agents` of the user config: the folders of each agent, their labels, and what names them in an id |
| `packages/agents/src/claude-settings.ts` | Which config folder is read while the config names none, and whether start times are off |
| `packages/agents/src/processes.ts` | From "is the PID there" and two start times to what the process is |
| `packages/agents/src/patience.ts` | How long one file is waited for, and how many may hang, for all profiles together |
| `packages/agents/src/start-times.ts` | What is said to the one PowerShell that knows start times on Windows, and how it lives |
| `packages/agents/src/window.ts` | What is said to the PowerShell that shows a window or opens a folder on Windows, and what is believed of its one line |
| `packages/agents/src/node/` | The only code that opens files and starts a program: a few lines each |
| `packages/agents/src/index.ts` | `claudeSources()` puts the reader together for this machine, one source for each profile |

What the reader of Claude Code promises is the spec `claude-sessions`.

## Rules

- **Nothing here writes to a session,** starts an agent or changes a file of one. It only looks. What it starts for the user, and only when he asks, is in `window.ts`.
  What `claude-hooks.ts` makes of the settings of an agent is a text. Only `mctl` writes it, when the user says so (ADR-0015).
- **It opens no port, prints nothing and logs nothing.** A fault goes to the function that the hub hands in. The text of
  an error can hold a path or a credential, so it is in no state that a client can get.
- It imports the types of `contracts`, `core` for its errors, and Node built-ins. No zod: `pnpm boundaries` refuses it.
- **`null` means "the source cannot say".** It is never the same as "no", "none" or "over". A new fact gets a `null` too.
- **A status comes from the table only.** A reader hands in facts and never a status.
- **Only a process that is gone, or the word of the source, ends a session.** A session that is missing from a list, a
  folder that is not there and a read that failed say nothing about it.

## Rules for what a hook says

- **The files stay the base, and an event only adds:** it names the kind of a wait that they show, or adds a wait that they do not show. It never closes or changes a
  request of theirs, and says nothing of a turn. It is laid over the last reading in `Sessions.tell()`, so the history of the files never has a word of it in it.
- **Two lists for what asks.** Most events only name a kind. `adds` is for those that come only when a person is waited for: `PermissionRequest` of Claude Code also runs in `claude -p`, where
  nobody can answer, and a wait by it would stay until the end of the turn.
- **No event ends a wait.** `Stop` is about the chat and a denial about one call, and a helper can still wait for another one. Only the files say that a wait is over.
- **For `HOOK_LIMIT_MS` after the files have shown that a wait is closed, an event adds none:** it is about that one. It is also the time limit that `mctl` writes into the settings of an
  agent, and never raise one alone. A limit on the wait itself would be wrong: nobody can tell a long real one from a false one.
- **An event counts from when it arrived,** and is about the requests that are open then. Its own time is not used, and the clock of the day only where nothing else can tell.
- The join is the id that the agent gives its session. An event for an id that nobody has does nothing, which is also what makes a hook of another agent harmless.

## Rules for the hooks in the settings of Claude Code

- **The events are the table in `claude-events.ts`.** What is in it gets a hook from `mctl hub hooks install`, and nothing else does.
- **What would not be the same after it was written back is refused.** `isExact()` compares the whole text. JSON.parse drops a name that is there twice, rounds long
  numbers and moves names that are numbers, without a word. Never add an exception to it.
- **A handler is ours only by what it starts.** A new way to start the program has to be known to `whoseIs()`, and the one of before has to stay known: it is in files of users.
- **No answer has a word of the file.** It can hold tokens: a count, or a word from the list `NotUnderstood`.
- **A policy is no proof, and none is none either.** The text of the command says so. `reg.exe` starts only for a user who runs `install` or `status`.

## Rules for the helper that shows a window

- **There is one PowerShell for each request** (`packages/agents/src/node/window.ts`), and it ends by itself or after ten seconds. It is never the helper for
  start times: a fault there costs the status of every tile.
- **It asks Windows with `SetWindowVisualState` of UI Automation, and with nothing else.** Every plain request only flashed the taskbar. The
  library of Microsoft behind it sends one reserved key, 0xB9, in our own PowerShell. No line here sends a key, attaches to another thread, changes a setting or compiles code.
- **A window is asked for the state that it has:** `Normal` makes a large one small. `shown` is about the window that has the focus, never about a process or
  what a call returned.
- **The folder is on its input, never on its command line,** which every program of the user can read. The check that it is a folder on a fixed disk stands right
  before Explorer is started, because Explorer runs a file. Do not move it into the hub: a drive can hang, and only the helper can be ended.
- **Its answer is two words from lists.** Anything else is `failed`, and nobody is told what it was. One that is ended at the limit is `late`: the window can have come.
- Only Windows can show whether it works: `scripts/smoke-front.mjs`.

## Rules for a reader

A time limit protects the other sources only from one that waits. Nothing checks these rules, so a review has to:

- **One file read open at a time.** Node reads files with four threads that the whole hub shares. Four reads that hang,
  such as on a share that does not answer, stop every other one, also after they were aborted. So a reader asks for a file
  through `Patience`, with a second for each. The folder of a session, for a request, goes through it too. What hangs is not asked again, and while two hang nothing else is opened. Only the list of
  the session files goes around it, and a conversation: it has one place for the whole hub (`OneAtATime`) and two seconds for a request.
  In the same count, a view that hangs and one file would hide every session. So three threads can hang, and a third place for the
  reading, or a second one for conversations, would take the last one.
- **What can block runs in a process of its own,** which is ended at the limit: a foreign database, a file of unknown
  size, a path that is not on a local disk. A file of unknown size of which a fixed number of bytes is read at a place
  needs none. Code that does not give the thread back stops the hub, and then no timer
  runs either.
- **It says what it knows of the process of each session in `held`** that is not in its list any more. Without that
  word such a session never ends, and only gets old.
- **It gives `finished: true` only for the turn that ended last,** and `null` when it cannot tell. That word alone makes
  the status `done`.

## Rules for profiles

- **A profile is one config folder of an agent, and a source of its own.** What an item adds to a source, it gets for each profile.
- **The key of a profile goes into the ids, and follows from its folder alone.** Another way to make it changes every id: a test has two
  keys as they are. Whoever guesses a path can check a key, so it is in no log and no answer.
- **The label is the word of the user, and can be the name of a client.** It is passed on to the session and nowhere else. A path has the
  name of the user in it. No message of `profiles.ts` has a value of the config or a name that it does not know: it says the number
  of the entry. The name of a source is for the log, and has that number too.
- **All profiles share one helper for start times.** Their questions wait in a line, one batch is open at a time, and a read waits 2 s in
  all. Nobody waits while the helper owes an answer that nobody waits for, which is also how it starts.
- **An agent that gets a reader gets a line in `AGENTS`** of `profiles.ts`: its usual folder, and what a `dir` is to it.

## Rules for the session files of Claude Code

- **They hold credentials, and so do the `.key` files next to them.** Only a name of digits and `.json` is opened. A field is
  picked by its name in `parseFile()`, and a word is taken only from a list. The error of a parse or of a file is never
  passed on: it quotes the text or the path.
- **A log under `projects` is the whole chat of the user, and has a credential field too.** For a status, six things of a line are
  taken: its kind, its time, whether it is of a helper, a note of Claude Code or an error, and whether the message stopped
  with `end_turn` or `tool_use`. No text, no name of a tool, not in an error, a state or the name of a test. Only its last
  256 kB are read, only when it has changed, and never while the session file says that a turn runs.
- **For a conversation, text leaves a log: only for a request, and only to its answer.** No field of a class and no state holds an
  entry. A part is read at a place with fixed limits, never the whole, and the thread is given back after every 256 kB. A new field
  that leaves a line is picked by its name in `claude-conversation.ts`, cleaned, and gets a limit in `CONVERSATION_LIMITS` of the contract.
  Of thinking, of what a tool gave, and of a helper, nothing leaves. What fails is one word, and never an error.
- **Neither reader of a log waits for the other.** They share the rule of `claude-find.ts` and no state. A view that hangs costs the
  one place of `OneAtATime`, and never a tile.
- **The last message counts only when it is later than the last prompt,** the start of the chat in this process, the
  start of the process and the last `busy` that was read. Without one of them an old answer becomes "Done".
- **A dialog that the log does not explain is left to the model,** which makes a wait of it right after a turn. The log takes an
  alarm away only when the dialog opened after the end of the last turn, and within a second of it or with nothing at work
  since. A hidden wait is the worst mistake here.
- **What only Windows does** is in `test/hub-sessions.int.test.ts` and `packages/agents/test/claude-node.int.test.ts`, which CI
  runs there. The script of the helper stays one plain line without double quotes.

## Checks

- `pnpm vitest run packages/agents`: needs no build.
- `pnpm mutation --only=agents`, and `--only=agents-claude` for the files `claude-*.ts`, change the code here on purpose, and a pull request has to meet the threshold in
  `stryker.agents.config.mjs`. `src/node/`, the model below and the recordings are left out of it.
- `packages/agents/test/model.test.ts` is a small world in random order, with the rules written down a second time. After a
  change of a rule, run it with some hundred seeds: change `SEEDS` there, and change it back.
- `packages/agents/test/situations.ts` is the table of the situations that every agent has to get right. **An item that
  brings a reader runs it on its recording.** `claude-recorded.test.ts` does it for Claude, and says what a tile shows in every
  recorded situation. `recording.ts` gives the files and processes of a recording at any time. `claude-recorded-hooks.test.ts` plays the one with the hooks, with its events and without them.
