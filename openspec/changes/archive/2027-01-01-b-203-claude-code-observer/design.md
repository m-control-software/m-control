# Design

## The gist

- **One new thing is read: the end of the log of a session.** Six fields of a line, no text. It is read only while the
  session file says `idle`, `shell` or `dialog open`, and only when the log has changed.
- **One question carries all of it:** what is the latest message of the chat, and is it from the turn that ended last
  ([the rule](#2-the-rule-and-what-it-showed))? An answer that stopped with `end_turn`: the turn finished. An error:
  it failed. A call of a tool, with a dialog open: the agent waits.
- **Four things follow for the owner:** "Done, not read"; "Failed"; his own menu no longer lights up, and a dialog that
  stops a turn does in a short turn too; a dev server no longer says "Probably working" all day
  ([the table](proposal.md#what-a-user-notices)).
- **The rule was run over both recordings by its author and again by a second model with its own code,** and over 9
  sessions of the real Claude Code on Linux with a made-up service. The Linux sessions showed five mistakes in the first
  draft; [they are fixed](#what-the-attack-changed). The weakness that is left is time: the log is about a tenth of a
  second later than the session file, so "Idle" shows for a second before "Done" in about one of ten ends.
- **Left out, each with its reason:** a watcher, `claude agents --json`, a preview, a field for the wait reason,
  profiles, hooks.
- **Nothing in the contract, nothing stored, no new process.**
- **It is an M, and not split.** Nothing stops it. The owner has
  [answered](#answers-of-the-owner) what was his to decide.

For ten minutes: this, the answers, decisions 2 and 3, and the risks.

## Answers of the owner

He answered on 2027-01-01: **1A and 2A.** The third question, when his week with real sessions begins, changes nothing
in the code.

1. **Claude has answered, and a command that it started still runs in the background: "Done, not read", at once.** He
   sees each answer, also while a dev server runs all day. But when Claude writes "the tests run, I will report", the
   tile says "Done" too early. It goes to "Working" by itself when the tests end, and then to "Done" again. The tile
   does not say that a command still runs.
2. **No line of text on a tile,** such as the end of the last answer. A tile says who waits, for how long and where,
   and not for what. The text comes with B-211, when a session is opened.

**Told, and not asked,** because the design or the facts decide them: an error ends in "Failed", red
(`docs/design/README.md` has that status); a dialog that the log cannot explain lights up, because of its rule "Never
lie by looking calm"; and nothing more is recorded before the build.

## What was checked, and how

- **Recorded:** on Windows 11 with Claude Code 2.1.358, in the two recordings of O-16. Line numbers are of
  `claude-code-sessions-windows-terminal.jsonl`; "apps" is the other file.
- **Tried here:** the rules below as throwaway code around the real reader of B-109, under the real `Sources`, over
  both recordings. A log line counted as written when the recorder saw it. The recorder looked four times a second, so
  that is the latest moment, and the real one is up to 250 ms earlier. The code is not on the branch.
- **Tried on Linux, by the attack:** the real Claude Code 2.1.358 in a throwaway home, with a made-up key and a made-up
  service, looked at 40 times a second. Its files then went through the real reader and the real model, with this rule
  and with the one of the first draft. It says nothing certain about Windows or about the real service.
- **Read:** in the code of the recorder, or in the archived designs. Everything else is reasoning, and says so.

| Claim | How it is known |
|---|---|
| Every turn that ended by itself has an answer with `end_turn` as its latest message, 17 to 25 ms before the time of `idle` in a terminal (27, 62, 104, 126, 145, 159, 181, 203), 320 ms in the desktop app (apps 44), 6 ms in VS Code (apps 81) | **Recorded** |
| The logs of the desktop app and VS Code have that line, and no `turn_duration` | **Recorded** (apps 44, 81) |
| The end of a turn reaches the log 110 to 343 ms after the session file said `idle` in a terminal, 61 ms in VS Code, and before it in the desktop app | **Recorded,** with the 250 ms of the recorder in it |
| The same without the recorder: 26 to 103 ms, mostly 100 | **Tried on Linux,** 32 ends of a turn |
| `promptedAt` of the session file is 14 to 33 ms before the line of the prompt in a terminal and in VS Code, and is not written for a turn that Claude starts by itself (138 to 144) | **Recorded** |
| The three ends of Esc, a deny, and a failure: see [decision 1](#1-what-the-end-of-a-log-says) | **Recorded** |
| A helper has a log of its own; the log of the session has no line of it | **Recorded** (154, 168) |
| A line of a log has a credential field, and ids of an account and an organization | **Recorded,** as names of dropped fields in the last line of each recording |
| `stop_reason` is in `message` of a line; the other five fields are at its top; the time is a text | **Read:** `scripts/record-claude-sessions.mjs`, which read them so on the real machine |
| The last 256 kB of a file of 210 MB: 0.64 ms with the parsing of its 112 lines. One look at a file: 33 µs | **Tried here,** on Linux, two cores |
| The line of an answer is its text and 1.2 kB. So 256 kB is an answer of some 60,000 tokens, at a guess of four letters each | **Tried on Linux,** with one of 300,000 letters. Lengths on the real machine: [decision 10](#10-what-is-recorded-still) |
| `claude --resume` goes on with the same id and the same log. So does `/resume` in a session, which changes the id in the session file, takes `promptedAt` away and sets `sessionSince` | **Tried on Linux** |
| A new process has no `promptedAt` before its first prompt, and its `startedAt` is there from the first write | **Recorded** (9 to 19) and **tried on Linux** |
| A prompt that waited in the queue has in `promptedAt` the time when it was typed, which is before the end of the turn before it | **Tried on Linux** |
| The log moves to another folder when Claude goes into a worktree. The old file is gone | **Tried on Linux** |
| The approval of a plan is `permission prompt`, a question in plan mode `input needed` | **Tried on Linux** |
| Eleven ends with an error have the same mark in the log: 403, 429 in two forms, 500, 529, a prompt that is too long, a full context, no credit, an answer that was cut, a refusal, and a model that is not there. A wrong key is tried again, 7 times in 50 s, and the file says `busy` for so long | The last of the eleven **recorded** (241), the others **tried on Linux** |
| A dialog that stops a turn: "Auto mode can't check actions in this session". The file says `dialog open`, and the log has the call of the tool 0.1 s later | **Tried on Linux:** a made-up service that does not pass the check on makes it happen, each time. Seen once before, in B-031, without the log |

## Choices taken beside the answers

Each can be undone in a line or two, and nobody loses data by any of them.

| # | Taken | Instead of | Why |
|---|---|---|---|
| 1 | "Done, not read" and "Failed" from the log are verified: no "Probably" | "Probably done", "Probably failed" | `end_turn` and the mark of an error are what Claude Code itself wrote about the turn. The owner decided that the log may say it |
| 2 | Only `end_turn` finishes a turn | Also an answer that was cut at its length | A cut answer is not finished. Claude Code goes on by itself three times, and then writes an error |
| 3 | A result counts since the time of the answer | Since the time in the session file | A menu moves the time in the file. So a menu that nobody saw would bring a read result back |
| 4 | The last 256 kB | 64 kB as `agent-status`; the whole file | A long answer is one long line, and 256 kB is a longer one than people read. The script of decision 10 checks it |
| 5 | The log is found by looking for its name below `projects` | Making the name of its folder from the folder of the session | How Claude Code makes that name on Windows is in no recording |
| 6 | A dialog that is younger than a second gets a second look after 400 ms | Showing it at once | Without it the owner's menu lit up for a second in 2 of 20 tries |
| 7 | No reading ever says "the turn did not finish" | Telling Esc and a deny from a fixed text | It would read the text of a message, and the tile says "Idle" either way |
| 8 | After some commands of the user in a session with a result, the result goes | Keeping it | He was in that session. Tried on Linux: `/model`, `/compact` and `/clear` take it away; `/config`, `/cost`, `/status`, `/memory` and going back with Esc Esc leave it |
| 9 | A session that was never read and whose file is gone stays "Status unknown" while its PID lives | Ending it after some reads | It needs a file that never was whole and a PID that lives on. A normal end frees the PID within a second |
| 10 | A session whose last turn had failed is "Failed" after a start of the hub too | "Idle", as an old answer | Nobody has gone on with it, so it is still true |
| 11 | `pidDomain` is still not read | Telling sessions of a container apart | On Linux it holds an id of the machine. The owner's machines are Windows |

## Context

Read first: `packages/agents/AGENTS.md`; `src/claude-file.ts`, `src/claude-registry.ts` and `src/history.ts` there;
`test/recording.ts` and `test/claude-recorded.test.ts`; the archived designs of B-201 ("What it cannot tell"), B-133
(decisions 1, 2 and 5) and B-109.

Three things changed since the item was written. The helper for start times is built (B-109). So is the rule that
only a process that is gone ends a session. And B-109 reads by a timer of one second, with no watcher.

## Goals / Non-Goals

**Goals:** "Done when" of the item, as far as it is left: tests on the recordings for each transition; nothing needs
a hook; the table of situations of B-201 still runs on the recordings; it matches the real machine.

**Non-Goals:** a watcher; `claude agents --json`; any text of a message, so no preview and no name of a tool; a field
in the contract; more than one config folder (B-208); hooks (B-202); the log of a helper; start times on macOS; any
change of the model of B-201, of the page or of `agent-status`.

## Decisions

### 1. What the end of a log says

A **message** is a line of the kind `user` or `assistant` that has a time, is not of a helper (`isSidechain`) and is
no note of Claude Code itself (`isMeta`). The **last message** is the one with the latest time in what was read; of two
with the same time, the one that stands later.

| The turn ended | The last message | Seen | On the tile |
|---|---|---|---|
| By itself, in a terminal | `assistant`, `end_turn`. A `system` line `turn_duration` follows | 27, 62, 104, 126, 145, 159, 181, 203; Linux | Done, not read |
| By itself, desktop app and VS Code | The same. No `turn_duration` | apps 44, 81 | Done, not read |
| Esc while the answer came | `user`, some ms after an `assistant` line without `end_turn` | 37; Linux | Idle |
| Esc before the first word | The prompt itself. Nothing follows it | 44; Linux | Idle |
| Esc at a permission, or "No" | `user`, after the refused call | 75, 88; Linux | Idle |
| With an error of the service, a limit, a cut answer, a refusal | `assistant` with `isApiErrorMessage` | 241; Linux, ten kinds | Failed |
| It did not end: a dialog stops it | `assistant`, `tool_use` | Linux | Probably needs an answer |
| A helper works | The session file says `busy`, so the log is not looked at | 153, 155; Linux | Working |
| A window is closed, or the process is killed | Nothing is written | 270, 293 | Ended, by the process |

- **By time, not by place.** The lines of one write are not in the order of their times (59, 203, 212).
- **`turn_duration` is not used.** Two of three places do not write it.
- **`stop_reason` is taken only as one of two words,** `end_turn` and `tool_use`. Any other text is "something else".

### 2. The rule, and what it showed

**The last message counts only when it is from the turn that ended last.** So it has to be later than each of these
four times, as far as they are known:

| Later than | Else |
|---|---|
| `promptedAt`, the last prompt | A prompt that is stopped at once would find the answer of the turn before, and show it as new (39 to 46) |
| `sessionSince`, when this process took up this chat | `/resume` in a session shows the answer of an old chat as new: in 20 of 20 tries |
| `startedAt`, the start of the process | `claude --resume` shows an old answer as new when a read falls into the 50 to 80 ms without a status: in 1 of 20 |
| The start of the last `busy` that a read saw | A turn that Claude starts by itself, and `/compact`, leave `promptedAt` as it was. The answer before it would come back for a second |

**What follows,** while the session file says `idle`, `shell` or `dialog open`:

- An answer with `end_turn`, no error → a turn that is over, `finished: true`, since the time of that message.
- An error → a turn that `failed`, verified.
- A call of a tool, and `dialog open` → a request of an unknown kind: the agent waits ([decision 3](#3-dialog-open)).
- Anything else → the reading of B-109, with `finished: null`. But `shell` is then read as `idle`
  ([decision 4](#4-idle-for-some-milliseconds-and-shell)).

**One more rule, for the first look.** An answer is a result only when it is later than the first look at its session. Otherwise one failed read would show an old answer as a new one a second later, at the
start of the hub and at any time after it. An error and a call of a tool are not under this rule: an old failure is
still true (choice 10), and a dialog that stopped a turn before the hub started is still a wait.

**What it showed,** with a look every second that begins with the recording. Seconds are since the start of the
situation. Of 20 offsets, the last column says how many showed something else, and what. A second player, written by
the attack, gave the same.

| Situation | Today | With the rule | Other ways |
|---|---|---|---|
| A turn | idle, working, idle | idle, **done** at 2 s | 7: no "working", the turn took 0.65 s |
| Esc in the answer | idle, working, idle | done, working at 3 s, **idle** at 24 s | none |
| Esc at once | idle, working, idle | idle, working, idle | 13: idle all the time |
| A permission, given | …, working, idle | …, waits at 3 s, **done** at 15 s | 3: "idle" for a second before "done" |
| A permission, denied; Esc at it | …, waits, idle | …, waits, **idle** | none |
| A question | …, waits, working, idle | …, waits, working, **done** | 5: "idle" for a second before "done" |
| Two requests | …, idle | …, **done** | 7: the same |
| A command in the background | working, **probably working for 30 s**, working, idle | working, **done** at 4 s, working at 34 s, done at 35 s | 3: "idle" for a second first. 5: "idle" for a second before the last "done" |
| A helper, and its permission | working, (waits,) idle | working, (waits,) **done** | 5 and 2: "idle" for a second before "done" |
| A menu | **probably idle for 35 s** | **done all the time** | none |
| A menu typed in a turn | working, **probably needs an answer for 6 s**, idle | working, **done** | 1: "idle" for a second when the prompt was sent |
| A new chat | idle | done, then **idle** | none |
| A failed turn | working, idle | working, **failed** | 5: no "working" |
| The desktop app, VS Code | …, working, idle | …, working, **done** | 2, in VS Code: "idle" for a second before "done" |
| A normal end, a closed window, a forced end | ended | ended | none |

**What it showed on Linux,** 20 offsets each:

| Situation | The first draft | Now |
|---|---|---|
| A dialog stops a turn 0.3 s after its start | "Probably idle" in 14 of 20: **the wait is hidden** | "Probably needs an answer" in 20 of 20 |
| `/resume` in a session | "Done" for the old answer in 20 of 20 | Idle |
| `claude --resume` | The same in 1 of 20 | Idle |
| Esc, then an error, while a server runs in the background | "Probably working" for as long as the server runs | Idle, then Failed |
| `/config` is open while a helper works, and the helper ends | "Done", while Claude cannot go on because of the menu | "Probably needs an answer" |
| `/memory` typed in a turn that is then stopped with Esc | "Probably needs an answer" | The same: a false alarm |

**Where it is wrong:**

- **"Idle" for a second before "Done",** in about one of ten ends, because a log is 0.1 s later than its session file.
  In the recordings it is one of three to ten, because the recorder saw a line up to 0.25 s late. With a log that is
  300 ms later still: 7 of 20 in VS Code, 5 of 20 in the desktop app. Nothing is raised by "Idle", and the result
  counts from the time of the answer.
- **A false alarm when a read hits the `busy` of 15 ms** between the end of a turn and a menu that was typed in it: 1 or 2
  of 100 such menus. Then something had worked after the answer, so the answer does not count, and the menu lights up
  until it is closed.
- **A miss when the clock of the computer is set back** between a prompt and its answer: "Idle" for that turn.

### 3. `dialog open`

The recordings have both of the owner's own menus: one opened in an idle session (185 to 187), and one typed during a
turn, which opened when the turn ended (196 to 205). In the second one the file said `idle` for 3 ms, `busy` for
15 ms, then `dialog open`, so "busy just before" holds for it, and B-109 shows "Probably needs an answer" for 6 s.

**A dialog that stops a turn** is real, and was made on Linux: in auto mode, when the service does not pass the safety
check on, Claude Code asks "stay in auto mode or leave it". The turn stands still, the file says `dialog open`, and
0.1 s later the log ends with the call of the tool.

**The rule has three parts:**

1. **The last message is a call of a tool** (`tool_use`) from this turn → the agent waits: a request of an unknown
   kind, so "Probably needs an answer". It does not matter whether a read saw `busy`. **The same holds without a call**
   when the dialog opened before the last message, and when it opened within a second after a message that is no end of a
   turn, such as the prompt: then that turn stands still, and no read saw it.
2. **The last turn finished or failed** → no request at all. The reading is the one of that turn. The log had the end
   in both recordings: 43 ms before the dialog in the second one, 4 s before it in the first. **But not when the
   dialog opened more than a second after that end, and the last read before it that says so found `busy`:** then
   something else worked until the dialog opened, such as a helper.
3. **Else nothing changes:** the reader hands in `dialog`, and the model of B-201 makes a wait of it when a turn ran
   just before, else a menu.

| What happens | Shown | Right? |
|---|---|---|
| A menu in a session whose last turn finished or failed | As before the menu | Yes |
| A menu typed in a turn that then finishes | Done, not read | Yes. Tried: 20 of 20 with the second look, 18 of 20 without |
| A menu in a new session, after Esc, after `/clear` | Probably idle, as today | Yes |
| A menu that the owner opens within a second after Esc or a denied permission (added by B-139) | Probably needs an answer | **No: a false alarm,** until he closes the menu. The last line of the log is no end of a turn then, and looks like the beginning of one |
| A dialog stops a turn, with a call of a tool | Probably needs an answer | Yes. Tried on Linux: 20 of 20. Today 6 of 20, when the turn is 0.3 s old. Also after a start of the hub |
| A menu is open while a helper works, and the helper ends | Probably needs an answer | Yes: Claude goes on only when the menu is closed. Tried on Linux |
| A dialog stops a turn that no read saw, and the log has only its first line | Probably needs an answer | Yes, in 10 of 10 made-up turns of 0.2 to 0.9 s. Today 3 of 10 for a turn of 0.3 s |
| The same, and the log has nothing of that turn | As before the dialog | **No: a wait is missed.** In all that was recorded, the prompt is in the log within 0.8 s of its time, with the 0.25 s of the recorder |
| A real wait opens within a second after an answer, as for a helper | As the turn ended: "Done, not read" | **No: a wait is missed,** for as long as the dialog is open. Today "Probably needs an answer". Made up only: the real Claude Code said `permission prompt` for a helper |
| The hub starts while a dialog stops a turn whose call is not in the log | Probably idle | **No.** As today |
| The same, and the dialog opened within a second after the last line of the log (added by B-139) | Probably needs an answer | Yes |
| A menu typed in a turn that the owner then stops himself | Probably needs an answer | **No: a false alarm,** until he closes the menu. As today. Tried on Linux with `/memory`; `/config`, `/model` and `/permissions` open at once there, and Esc closes them first |

**Which way the mistakes go:** "Never lie by looking calm". The log takes an alarm away only when the dialog opened after
the end of the last turn, and either within a second of it or with nothing at work since. In every other case it adds
one or changes nothing.

**Why a whole second after the answer.** A menu that waited for the end of the turn is the reason for that window. It opened
43 ms after the answer, and that is one number from one evening. On a slow computer it can be later, and then the
owner's own menu would light up until he closes it.

**What was not seen on Windows:** whether the log there has the call while such a dialog is open. For a permission in a
terminal it has not (59, 75). Then the first line of the turn tells it for a short turn, and a read that saw `busy` for a
longer one.

**Not taken: the `queue-operation` line** (196, 203). It is written when a command waits in the queue and when it is
taken out. It is also written when a command in the background ends (142) and when a helper ends (155, 177), and what
tells them apart is a field that holds the text of the command. The end of the turn says the same without that text.

**Not taken: a new kind of request, "a menu for sure".** The tile would say "Probably idle" while a result is unread.
Handing in no request needs no change of the model.

**The second look.** A dialog whose status is younger than a second, and whose log says neither of the two yet, is
looked at once more after 400 ms, in the same read. That read is 0.4 s slower, once for each such dialog.

### 4. `idle` for some milliseconds, and `shell`

- **The short `idle` is a real one.** Both in the recording are between the end of a turn and the start of the next
  thing: a turn that Claude starts by itself (138), a command from the queue (198). A read meets one in about 1 of
  250. Then the tile says "Done" when the log has the end, else "Idle", for a second. Both are true. Nothing is
  smoothed.
- **`shell` is `idle`, and a command runs in the background.** No turn runs while the file says it (136, and four
  times on Linux). So with a log that can be read, `shell` is read as `idle`: Done, Failed or Idle. The first draft
  kept "Probably working" for every end but a finished one. Then a turn that failed while a server ran would have said
  "Probably working" all day. Without a log that can be read it stays "Probably working".

### 5. Finding and reading a log

- **Where:** `<config folder>/projects/<a folder>/<session id>.jsonl`. The reader lists `projects` and looks in each
  folder for that name, one look at a time, and at most 2,000 of them: 2,000 folders took 105 ms here. As many
  sessions are looked for in a read as fit into that number, and the others in the next reads. One at a dialog is
  always looked for, because it can be a wait. What it finds is kept for that session id. A log
  that is not found is looked for at every read for 5 s after the time of the status has changed, and then no more: a
  new session has no log before its first prompt.
- **A log that was found and is gone is looked for again at once, and for 5 s.** Claude Code moves the log to another
  folder when it goes into a worktree, in the middle of a turn. Of two with the same name, the one that changed last
  counts.
- **The id is checked first:** 8 to 64 letters, digits and `-`. Nothing else becomes part of a path.
- **Which lines:** only `user` and `assistant` count. Every other kind is skipped without a look inside, also one
  that is not known.
- **How it is read:** a look at the file (`lstat`): a regular file, its size and its time of change. Only when one of
  the two differs from the last read: open, read the last 256 kB at its place, close. Never `readFile`: the size of a
  log has no limit, and this read is the same for 2 kB and for 2 GB.
- **A half line:** the text before the first line break is dropped unless the read began at the start of the file,
  and so is the text after the last one. A line that is no JSON is skipped.
- **What is taken:** `type`, `timestamp`, `isSidechain`, `isMeta`, `isApiErrorMessage`, and whether `stop_reason` of
  `message` is `end_turn` or `tool_use`. They are picked one by one, as from a session file. `JSON.parse` is in a
  `try` whose `catch` has no variable, and no error of a file is passed on.
- **How often:** at every read, so once a second, and only for sessions that are `idle`, `shell` or at a dialog.
- **One file at a time:** the log of a session is read right after its session file, in the same loop.
- **The rule of `packages/agents/AGENTS.md` about "a file of unknown size"** gets a second half: a read of a fixed
  number of bytes at a place needs no process of its own.

### 6. No watcher

Nothing here needs to be faster than a second, and the log itself is later than the session file. A watcher would
show "Idle" before "Done" more often, as two messages. B-109 has the other reasons. The item loses "watched".

### 7. No `claude agents --json`

It reads the same files, through a program that starts slowly and can leave Git processes behind on Windows. No rule
here has a doubt that it could settle: every case that is left open needs the log or a hook. Not on a timer, not on
doubt, not in this item. A test that a new version of Claude Code still writes what is read is the recordings, and a
version that writes something else shows as "Idle" or "Status unknown".

### 8. What goes to a client

- **The wait reason** is on the tile since B-109: "Needs permission" and "Needs an answer" are the two reasons that
  were seen, and every other one is "Probably needs an answer". No field is added.
- **For what it asks** (the tool, the command) is content, and in a terminal it is not in the log before the answer
  (59, 75, 88, 119). B-202 brings it with the hook `PermissionRequest`, with the rule for two sources.
- **A preview** is content of the owner's chat. No tile of the approved design has one, and B-209 lists a wait by
  project, title and time. B-211 reads a log when a session is opened, and is the place for it. Answer 2.
- **So a client gets nothing new:** the same fields, and more often `done` and `failed` in `status`.

### 9. Profiles and hooks

- **B-208:** the folder of the logs comes from the same config folder as the session files. Nothing else is prepared.
- **B-202:** the id of the session is in every reading since B-109, and that is what a hook names a session by.
  `Stop` does not fire on an interrupt, so the log stays the only word about Esc. Nothing else is prepared.

### 10. What is recorded still

**Nothing before the build.** Every rule above ran on the two recordings, or on what the real Claude Code wrote on
Linux.

| Not known | What it costs | How it gets known |
|---|---|---|
| How far the last message is from the end of a real log | Above 256 kB the session is "Idle" | `node scripts/measure-sessions.mjs --logs` reads the ends of the real logs of this machine, and prints only numbers: how many logs, and the longest way from the start of the last message to the end, in kB. Not the longest line: what follows the answer counts too. Without the option the script reads no real file, as today. The owner runs it on both machines |
| Resuming, a worktree, the approval of a plan, the dialog of auto mode **on Windows** | "Idle" or "Probably …" where Linux says more | The steps for the owner below. When one shows something else: one more situation for the recorder of B-133, about ten minutes on the private Windows machine |
| The limit of a plan, as somebody with a subscription meets it | "Idle" or "Probably idle" instead of "Failed", if Claude Code opens a menu and writes no error | The week of O-17 |
| A log of Linux in the repository | The rules ran on real ones, which are not kept: they were made by hand, and hold texts | CI runs the tests on both systems, with the recordings of Windows as data, and lines made by hand after the ones of Linux |

The tests need logs with text in them, and the recordings have none. The player of recordings makes a line from each
recorded shape, with a made-up text where the content was. No new golden file, and nothing to scrub.

### 11. Cost all day, and failure

| What | Budget | Held by |
|---|---|---|
| Looks at logs for 20 idle sessions in an hour | 72,000, each some tens of µs | A unit test with counting files |
| Logs read for 20 idle sessions whose logs do not change, in an hour | 20 | The same |
| Logs read for a session that is `busy` or waits | 0 | The same |
| Folders looked into to find the logs of 20 sessions | At most 2,000 in one read, but for dialogs. Once for each session id, and for 5 s where there is none, or where the session did something and its log did not change, as with a menu | The same |
| Two files open at once | Never | The made-up files of B-109 refuse it |
| CPU of one read of 20 sessions | The 20 ms of B-109 still hold | `node scripts/measure-sessions.mjs`, which gets 20 made-up logs, on the owner's machine |

| Failure | What happens |
|---|---|
| No log, no folder `projects` | As the session file says. No fault |
| A log that cannot be opened, or is no regular file | The same, and one line in the log of the hub: `session-log-not-read`, the PID, a word |
| A last message longer than 256 kB | The same, with the word `too-long` |
| A log of another version: other kinds, other fields | Lines that are not known are skipped. Without a known last message: as the session file says |
| A share that hangs | The limit of B-109: the read fails after 5 s, and a folder that starts with `\\` is not read at all |

### 12. The cut

One item, an M: two pure files, one of some lines with `fs`, a reader that asks them, the player of recordings with
logs, and the tests. "Done", "Failed", the dialog and `shell` are four rows over the same read of the same file, so a
split would build the read once and then add a row at a time. The tasks are in that order: after group 3 "Done, not
read" works, and the item could be handed over there if it had to.

**For O-17:** "Done, not read" is the band that the design gives the most room after a wait, and until now
the owner has seen it only in the demo.

**What he would miss most after a week with B-109 alone** (a guess): which session has finished. Then the text: what a
question asks. The log has a question at once (98), so B-211 can show it; a permission in a terminal it has not.

### 13. The cases that B-201 left

| Case | Now |
|---|---|
| A menu that is opened and closed between two reads | Solved where the log has the end of the turn: the result counts since the answer, so nothing is new. Elsewhere nothing was unread |
| A session that was never read, and whose file goes away | Left as it is (choice 9) |
| A reused PID without a start time | Since B-109 only with the helper off or failed, on macOS, or for a program of another user. Left as it is: the tile says "Probably" |
| A new chat in the same terminal without a start time | Solved by B-109 |

### 14. Tests

| Ground | What runs there |
|---|---|
| **The recordings** | The test of B-109 that names what a tile shows in every situation, with the new words of decision 2, at ten offsets. A second test with the log 300 ms later |
| **Each transition** | One test for each row of decision 1 and of the table in decision 3, on the lines of the recordings |
| **Made-up logs** | Half a line, no line break at all, a line of 300 kB, 200 MB of lines, lines in the wrong order, a line that is a list, a marked text in every other value and key, a `credential` field, a link, a pipe, an id with `..` |
| **The model** | Nothing changes, so its tests stay. The table of situations of B-201 runs on the recordings as before |
| **Real files** | The new file in `node/`, on a temporary folder: a log that grows between two reads, one that is removed, one that another process appends to |
| **A real hub** | `test/hub-sessions.int.test.ts`: a made-up session file and log for a real child process; the stream shows `working`, then `done` within 3 s of the line; the log of the hub has no text of it |
| **Only the owner** | Below |

**Steps for the owner on Windows,** from a checkout, with its own hub as for B-109:

1. Ask for something short in a terminal session: "Working", then "Done, not read". Send the next prompt: the band
   goes.
2. Ask for something long and press Esc: "Idle".
3. Type `/config` while a turn runs, and let the turn end: "Done, not read", and nothing lights up.
4. Ask Claude to start a command in the background that runs on: "Done, not read" when the answer is there.
5. One turn each in the desktop app and in VS Code: "Done, not read".
6. End that terminal session, and go on with it with `claude --resume`: "Idle", and not "Done". Ask something: "Done,
   not read".
7. In plan mode, ask for a small plan: "Needs permission" while it waits for your approval.
8. `node scripts\measure-sessions.mjs --logs`, on both machines, and paste what it prints: numbers only.

## Risks / Trade-offs

1. **Something of a log gets out.** A log is the owner's whole chat, and it has a credential field. → Six fields are
   picked by name, no text is kept, no error is passed on, and a test plants a marked text in every other value and
   key and looks for it in the board, the stream and the log. A verifier reads the new file line by line.
2. **A wrong "Done, not read".** → It needs `end_turn` as the latest message, later than four times. The first draft had
   two of them, for an old chat that is opened again; both are tests now. One is left by choice: answer 1.
3. **A missed wait.** Three are left, and nobody has seen one: a dialog that stops something up to one second after an
   answer is taken for a menu, and one that stops a turn of which neither a read nor the log knows anything changes
   nothing on the tile. `main` alarmed at both. And after a start of the hub a dialog without its call in the log is
   "Probably idle", as on `main`. → The window after the answer is as short as the recorded menu allows with some room.
4. **One version of Claude Code was recorded, on one evening, and the same version was tried on Linux.** → A log that
   is not understood changes nothing: the session is shown as B-109 shows it.
5. **It runs all day.** → The counts of decision 11. While a session works, its log is not touched.
6. **A log on a disk that hangs.** → The limits of B-109. One file at a time, so one thread of Node at most.

## What the attack changed

A second model wrote its own player and its own rule, and ran the real Claude Code on Linux.

| First draft | Now |
|---|---|
| A dialog that stops a turn is a wait only when a read saw `busy`. In a short turn it was hidden in 14 of 20 | The call of a tool in the log says that it is a wait |
| A menu that is open while a helper works, and that Claude waits for: "Done" | A wait |
| `/resume` and `claude --resume` showed an old answer as a new one | The message has to be later than the start of the chat in this process, and of the process |
| A log was looked for once | Again when it is gone: a worktree moves it |
| A turn that failed or was stopped while a server ran: "Probably working" all day | `shell` is read as `idle` |
| "Probably failed", from one recorded failure | "Failed", from eleven kinds of errors with the same mark |
| A cut answer is "Idle" | Claude Code goes on by itself, and then writes an error: "Failed" |
| The script measured the longest last line | The way from the last message to the end |
| Nobody can make a dialog that stops a turn | One can be made: tried on Linux |
| Questions about errors, dialogs and a second recording | Decided here, and told. One question more: when the week begins |

## What the build changed

Small things, each undone in some lines. The rule itself is as it was. On both recordings and on the nine sessions of
Linux the built reader gives what the player of the attack gave.

| The design | Built | Why |
|---|---|---|
| The first-look rule holds only when the log failed at that look, and for every kind of message | It holds always, and only for an answer | A log that failed for one read an hour later showed an old answer as new. And a dialog that had stopped a turn stayed hidden when the log failed at the first look |
| One session in each read is looked for | As many as fit into 2,000 looks, and one at a dialog always | At the start of a hub with ten sessions, the tenth would have said "Probably idle" for ten seconds at a dialog that stops a turn |
| A log that is not there is looked for again at most every 5 s | At every read for 5 s after the session did something, then no more | The first answer of a new session came up to 5 s late |
| A dialog without a call of a tool is for the model of B-201 | It is a wait when it opened before the last message, or within a second after one that is no end of a turn | Found by the verifier: in a turn of less than a second that Claude started by itself, or whose call a terminal on Windows holds back, the tile was calm. Over both recordings, with 100 offsets each, no menu of the owner lights up by it |
| A log that was found is kept | A newer one of the same name is looked for, for 5 s, when the session did something and its log did not change | Found by the verifier: with a copy that was newer at first, two finished turns stayed "Idle" |
| Nothing is said about more than 2,000 folders | One line in the log of the hub, `too-many-folders` | The same |
| A dialog waits for a helper when a read saw `busy` more than a second after the answer | When the dialog opened more than a second after the answer, and the last read before it that says so saw `busy` | A dialog that stops a helper 1 to 2 s after the answer would have been hidden. And every later menu in such a session would have lit up |
| A test that says "done within 3 s" in a real hub | It waits for "done", and no longer than any wait there | A test does not measure the runner |

## Documents

- `packages/agents/AGENTS.md`: the new files; "Rules for the session files" gets the logs, with the six fields; the
  rule about a file of unknown size. `apps/hub/AGENTS.md`: the new words of the log.
- `REVIEW.md`: a line for code that reads a log. `QUICKSTART.md`: what "Done, not read" needs. `CHANGELOG.md`.
- `docs/design/README.md` is not changed: its words are the ones shown.
- The orchestrator, in `BACKLOG.md`: B-203 loses the watcher, the rescan of 2 s, the cross-check and the preview;
  B-211 gets the preview; B-202 keeps "for what it asks"; the two answers.
