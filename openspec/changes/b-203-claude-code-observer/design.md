# Design

## The gist

- **One new thing is read: the end of the log of a session.** Six fields of a line, no text. It is read only while the
  session file says `idle`, `shell` or `dialog open`, and only when the log has changed.
- **One rule carries all of it:** the latest message of the chat is an answer that stopped with `end_turn`, and it is
  later than the last prompt. Then the turn finished by itself ([the rule](#2-the-rule-and-what-it-showed)).
- **Four things follow for the owner:** "Done, not read"; "Probably failed"; his own menu no longer lights up; a dev
  server no longer says "Probably working" all day ([the table](proposal.md#what-a-user-notices)).
- **The rule was run over both recordings,** as throwaway code behind the real reader and the real model, with a look
  every second at 20 offsets. It showed what is expected in every situation. Its one weakness is time: the log is up
  to a third of a second later than the session file, so "Idle" shows for a second before "Done" in one of three to
  ten ends.
- **Left out, each with its reason:** a watcher, `claude agents --json`, a preview, a field for the wait reason,
  profiles, hooks.
- **Nothing in the contract, nothing stored, no new process.**
- **It is an M, and not split.** Nothing stops it. [Five questions](#questions-for-the-owner) are for the owner; the
  advice for each is what the specs and the tasks assume.

For ten minutes: this, the questions, decisions 2 and 3, and the risks.

## Questions for the owner

Answer as "1A 2A 3A 4A 5A". The advice is A each time.

1. **The answer is there, and a command that Claude started still runs in the background.**
   - **A (advice): "Done, not read" at once.** A dev server that Claude started no longer says "Probably working"
     all day. You do not see on the tile that a command still runs.
   - **B: as today.** "Probably working" until the command ends. With a server that never ends, that answer is never
     "Done".
2. **A turn that ended with an error of the service,** such as a limit that is reached.
   - **A (advice): "Probably failed", red.** You see without opening the terminal that a session stopped. Only one
     kind of error could be recorded, a model that does not exist. A kind that Claude Code writes in another way stays
     "Idle". B-209 will raise an alert for a failed session.
   - **B: "Idle", as today,** until a real failure was seen in your week with real sessions.
3. **A dialog of which the log cannot say whose it is.** Which way may m-control be wrong?
   - **A (advice): a dialog right after `busy` is a wait,** "Probably needs an answer", as today. Wrong when you
     typed a command for a menu during a turn and then stopped that turn yourself: your own menu lights up until you
     close it.
   - **B: a dialog never waits.** Wrong when a dialog stops a turn, as B-031 saw with auto mode: the tile says
     "Probably idle" while the agent waits for you.
4. **The text of a message.** This proposal reads none.
   - **A (advice): no preview and no name of a tool in this item.** A tile says who waits, for how long and where to
     answer, and not for what. The preview comes with B-211, which reads a log when you open a session.
   - **B: a line of text on the tile now:** the end of the last answer, or the tool that asks. It needs a field in
     the contract, a rule for who gets it, and code that reads text: about a day more. In a terminal the line of a
     permission is in the log only after you answered, so that preview would be empty where you need it.
5. **One more recording before this is built?**
   - **A (advice): none.** After the build you run one script on each machine; it prints numbers only. If "Done" is
     missing after `claude --resume` in your week, you record that one situation then, in ten minutes.
   - **B: record a resumed session and the approval of a plan first,** on the private Windows machine. The recorder
     needs two new situations for it, so the build starts about half a day later.

## What was checked, and how

- **Recorded:** on Windows 11 with Claude Code 2.1.358, in the two recordings of O-16. Line numbers are of
  `claude-code-sessions-windows-terminal.jsonl`; "apps" is the other file.
- **Tried here:** the rules below as throwaway code around the real reader of B-109, under the real `Sources`, over
  both recordings. A log line counted as written when the recorder saw it. The recorder looked four times a second, so
  that is the latest moment, and the real one is up to 250 ms earlier. The code is not on the branch.
- **Read:** in the code of the recorder, or in the archived designs. Everything else is reasoning, and says so.

| Claim | How it is known |
|---|---|
| Every turn that ended by itself has an answer with `end_turn` as its latest message, 17 to 25 ms before the time of `idle` in a terminal (27, 62, 104, 126, 145, 159, 181, 203), 320 ms in the desktop app (apps 44), 6 ms in VS Code (apps 81) | **Recorded** |
| The logs of the desktop app and VS Code have that line, and no `turn_duration` | **Recorded** (apps 44, 81) |
| The end of a turn reaches the log 110 to 343 ms after the session file said `idle` in a terminal, 61 ms in VS Code, and before it in the desktop app | **Recorded,** with the 250 ms of the recorder in it |
| `promptedAt` of the session file is 14 to 33 ms before the line of the prompt in a terminal and in VS Code, and is not written for a turn that Claude starts by itself (138 to 144) | **Recorded** |
| The three ends of Esc, a deny, and a failure: see [decision 1](#1-what-the-end-of-a-log-says) | **Recorded** |
| A helper has a log of its own; the log of the session has no line of it | **Recorded** (154, 168) |
| A line of a log has a credential field, and ids of an account and an organization | **Recorded,** as names of dropped fields in the last line of each recording |
| `stop_reason` is in `message` of a line; the other five fields are at its top; the time is a text | **Read:** `scripts/record-claude-sessions.mjs`, which read them so on the real machine |
| The last 256 kB of a file of 210 MB: 0.64 ms with the parsing of its 112 lines. One look at a file: 33 µs | **Tried here,** on Linux, two cores |
| How long a line of a log can be | **Not known.** The recorder noted no lengths. [Decision 10](#10-what-is-recorded-still) |
| Which file Claude Code appends to after `--resume`, and what the approval of a plan looks like | **Not known.** Not recorded |
| A dialog that stops a turn | **Not recorded,** and nobody can make one happen (B-133). Seen once, in B-031 |

## Choices taken beside the questions

Each can be undone in a line or two, and nobody loses data by any of them.

| # | Taken | Instead of | Why |
|---|---|---|---|
| 1 | "Done, not read" from the log is verified: no "Probably" | "Probably done", "Inferred from the log" | `end_turn` is what Claude Code itself wrote about the turn. The owner decided that the log may say it |
| 2 | Only `end_turn` finishes a turn | Also an answer that was cut at its length | A cut answer is not finished |
| 3 | A result counts since the time of the answer | Since the time in the session file | A menu moves the time in the file. So a menu that nobody saw would bring a read result back |
| 4 | The last 256 kB | 64 kB as `agent-status`; the whole file | A long answer is one long line. The script of decision 10 says whether it is enough |
| 5 | The log is found by looking for its name below `projects` | Making the name of its folder from the folder of the session | How Claude Code makes that name on Windows is in no recording |
| 6 | A dialog that is younger than a second gets a second look after 400 ms | Showing it at once | Without it the owner's menu lit up for a second in 2 of 20 tries |
| 7 | No reading ever says "the turn did not finish" | Telling Esc and a deny from a fixed text | It would read the text of a message, and the tile says "Idle" either way |
| 8 | After a command of the user in a session with a result, the result may go | Keeping it | He was in that session. Only `/config` and `/clear` were recorded |
| 9 | A session that was never read and whose file is gone stays "Status unknown" while its PID lives | Ending it after some reads | It needs a file that never was whole and a PID that lives on. A normal end frees the PID within a second |
| 10 | `pidDomain` is still not read | Telling sessions of a container apart | On Linux it holds an id of the machine. The owner's machines are Windows |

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
no note of Claude Code itself (`isMeta`). The **last message** is the one with the latest time in what was read.

| The turn ended | The last message | Lines | On the tile |
|---|---|---|---|
| By itself, in a terminal | `assistant`, `end_turn`. A `system` line `turn_duration` follows | 27, 62, 104, 126, 145, 159, 181, 203 | Done, not read |
| By itself, desktop app and VS Code | The same. No `turn_duration` | apps 44, 81 | Done, not read |
| Esc while the answer came | `user`, 4 ms after an `assistant` line without `end_turn` | 37 | Idle |
| Esc before the first word | The prompt itself. Nothing follows it | 44 | Idle |
| Esc at a permission, or "No" | `user`, after the refused call | 75, 88 | Idle |
| With an error of the service | `assistant` with `isApiErrorMessage` | 241 | Probably failed |
| A helper works | The call of the helper. The session file says `busy`, so the log is not looked at | 153, 155 | Working |
| A window is closed, or the process is killed | Nothing is written | 270, 293 | Ended, by the process |

- **By time, not by place.** The lines of one write are not in the order of their times (59, 203, 212).
- **`turn_duration` is not used.** Two of three places do not write it.
- **On Linux** the log of a session ended with `end_turn` while a helper ran and the session file said `busy`
  (B-133). The log is not looked at while the file says `busy`, so that changes nothing. No log of Linux is recorded.

### 2. The rule, and what it showed

**The turn finished by itself** when the session file says `idle`, `shell` or `dialog open`, the last message is an
`assistant` line with `end_turn` that is no error, and its time is later than `promptedAt` of the session file. A file
without `promptedAt` has no such condition.

- `idle` → a turn that is over, `finished: true`, since the time of that message.
- `idle`, and the last message is an error that is later than `promptedAt` → a turn that `failed`, not verified.
- Anything else → the reading of B-109, with `finished: null`.

**Why `promptedAt`.** The log is later than the session file. Without the condition, a prompt that is stopped at once
would find the answer of the turn before as the last message, and show it as a new result (39 to 46: `idle` 362 ms
after `busy`).

**What it showed,** with a look every second that begins with the recording. Seconds are since the start of the
situation. Of 20 offsets, the last column says how many showed something else, and what.

| Situation | Today | With the rule | Other ways |
|---|---|---|---|
| A turn | idle, working, idle | idle, **done** at 2 s | 7: no "working", the turn took 0.65 s |
| Esc in the answer | idle, working, idle | done, working at 3 s, **idle** at 24 s | none |
| Esc at once | idle, working, idle | idle, working, idle | 13: idle all the time |
| A permission, given | …, working, idle | …, waits at 3 s, **done** at 15 s | 3: "idle" for a second before "done" |
| A permission, denied; Esc at it | …, waits, idle | …, waits, **idle** | none |
| A question | …, waits, working, idle | …, waits, working, **done** | 5: "idle" for a second before "done" |
| Two requests | …, idle | …, **done** | 7: the same |
| A command in the background | working, **probably working for 30 s**, working, idle | working, **done** at 4 s, working at 34 s, done at 35 s | 3: "probably working" for a second first. 5: "idle" for a second before the last "done" |
| A helper, and its permission | working, (waits,) idle | working, (waits,) **done** | 5 and 2: "idle" for a second before "done" |
| A menu | **probably idle for 35 s** | **done all the time** | none |
| A menu typed in a turn | working, **probably needs an answer for 6 s**, idle | working, **done** | 1: "idle" for a second when the prompt was sent |
| A new chat | idle | done, then **idle** | none |
| A failed turn | working, idle | working, **probably failed** | 5: no "working" |
| The desktop app, VS Code | …, working, idle | …, working, **done** | 2, in VS Code: "idle" for a second before "done" |
| A normal end, a closed window, a forced end | ended | ended | none |

**Where it is wrong:**

- **"Idle" for a second before "Done".** The log was not there yet at that read. With a log that is 300 ms later than
  the recorder saw it: 7 of 20 in VS Code, 5 of 20 in the desktop app. Nothing is raised by "Idle", and the result counts from the time of the
  answer.
- **"Probably working" for a second before "Done",** with a command in the background, for the same reason.
- **A turn that ended when its answer reached a limit of length** is "Idle". Not recorded.
- **After `--resume`** the log may be another file than the one that is found. Then the answer found is older than
  the prompt, and the session is "Idle": a miss, never a wrong "Done". Not recorded.

### 3. `dialog open`

The recordings have both of the owner's own menus: one opened in an idle session (185 to 187), and one typed during a
turn, which opened when the turn ended (196 to 205). In the second one the file said `idle` for 3 ms, `busy` for
15 ms, then `dialog open`, so "busy just before" holds for it, and B-109 shows "Probably needs an answer" for 6 s.

**The rule: a dialog after a turn that finished by itself is reported as no request at all.** The reading is the one
of the finished turn. The log had that end in both recordings: 43 ms before the dialog in the second one, 4 s before
it in the first.

**Where the log does not say that the turn finished, nothing changes:** the reader hands in `dialog`, and the model of
B-201 makes a wait of it when a turn ran just before, else a menu. So the log can only take an alarm away. It never
raises one.

| What happens | Shown | Right? |
|---|---|---|
| A menu in a session whose last turn finished | As before the menu | Yes |
| A menu typed in a turn that then finishes | Done, not read | Yes. Tried: 20 of 20 with the second look, 18 of 20 without |
| A menu in a new session, after Esc, after `/clear` | Probably idle, as today | Yes |
| A dialog stops a turn, and a read saw `busy` | Probably needs an answer | Yes. **Not tried:** no recording has one |
| A dialog stops a turn that no read saw, because it was shorter than a second or the hub started later | Probably idle | **No: a wait is missed.** As today |
| A menu typed in a turn that the owner then stops himself | Probably needs an answer | **No: a false alarm,** until he closes the menu. As today |

**Which way the mistakes go:** with the log, every mistake that is left is one that B-109 makes too. Question 3 asks
which of the last two rows the owner would rather have.

**Not taken: the `queue-operation` line** (196, 203). It is written when a command waits in the queue and when it is
taken out. It is also written when a command in the background ends (142) and when a helper ends (155, 177), and what
tells them apart is a field that holds the text of the command. The end of the turn says the same without that text.

**Not taken: a new kind of request, "a menu for sure".** The tile would say "Probably idle" while a result is unread.
Handing in no request needs no change of the model.

**The second look.** A dialog whose status is younger than a second, and whose log does not show the end yet, is
looked at once more after 400 ms, in the same read. That read is 0.4 s slower, once for each such dialog.

### 4. `idle` for some milliseconds, and `shell`

- **The short `idle` is a real one.** Both in the recording are between the end of a turn and the start of the next
  thing: a turn that Claude starts by itself (138), a command from the queue (198). A read meets one in about 1 of
  250. Then the tile says "Done" when the log has the end, else "Idle", for a second. Both are true. Nothing is
  smoothed.
- **`shell` is settled by the log.** The turn that started the command had ended with `end_turn` (137) while the file
  said `shell` for 30 s. So `shell` after a finished turn is a turn that is over. Where the log does not say so, it
  stays "Probably working".

### 5. Finding and reading a log

- **Where:** `<config folder>/projects/<a folder>/<session id>.jsonl`. The reader lists `projects` and looks in each
  folder for that name, one look at a time, at most 2,000 folders. What it finds is kept for that session id. A log
  that is not found is looked for again when the time of the status has changed, at most every 5 s: a new session has
  no log before its first prompt.
- **The id is checked first:** 8 to 64 letters, digits and `-`. Nothing else becomes part of a path.
- **Which lines:** only `user` and `assistant` count. Every other kind is skipped without a look inside, also one
  that is not known.
- **How it is read:** a look at the file (`lstat`): a regular file, its size and its time of change. Only when one of
  the two differs from the last read: open, read the last 256 kB at its place, close. Never `readFile`: the size of a
  log has no limit, and this read is the same for 2 kB and for 2 GB.
- **A half line:** the text before the first line break is dropped unless the read began at the start of the file,
  and so is the text after the last one. A line that is no JSON is skipped.
- **What is taken:** `type`, `timestamp`, `isSidechain`, `isMeta`, `isApiErrorMessage`, and `stop_reason` of
  `message`. They are picked one by one, as from a session file. `JSON.parse` is in a `try` whose `catch` has no
  variable, and no error of a file is passed on.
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
  project, title and time. B-211 reads a log when a session is opened, and is the place for it. Question 4.
- **So a client gets nothing new:** the same fields, and more often `done` and `failed` in `status`.

### 9. Profiles and hooks

- **B-208:** the folder of the logs comes from the same config folder as the session files. Nothing else is prepared.
- **B-202:** the id of the session is in every reading since B-109, and that is what a hook names a session by.
  `Stop` does not fire on an interrupt, so the log stays the only word about Esc. Nothing else is prepared.

### 10. What is recorded still

**Nothing before the build.** Every rule above ran on the two recordings.

| Not known | What it costs | How it gets known |
|---|---|---|
| How long the last lines of real logs are | An answer above 256 kB is "Idle" | `node scripts/measure-sessions.mjs --logs` reads the ends of the real logs of this machine, and prints only numbers: how many logs, and the longest of their last lines in kB. Without the option the script reads no real file, as today. The owner runs it on both machines |
| The log after `--resume`; the approval of a plan | A miss: "Idle", or "Probably needs an answer" | When the week of O-17 shows one: one more situation for the recorder of B-133, on the private Windows machine, scrubbed and proven as B-133 says |
| A dialog that stops a turn | The row of decision 3 that was not tried | Nobody can make one. If the owner meets one, the log of the hub has nothing of it; he says what the tile showed |
| A real failure, such as a limit | Question 2 | The same week |
| Linux | The rules are the same, and no log of Linux is recorded | CI runs the tests on both systems, with the recordings of Windows as data |

The tests need logs with text in them, and the recordings have none. The player of recordings makes a line from each
recorded shape, with a made-up text where the content was. No new golden file, and nothing to scrub.

### 11. Cost all day, and failure

| What | Budget | Held by |
|---|---|---|
| Looks at logs for 20 idle sessions in an hour | 72,000, each some tens of µs | A unit test with counting files |
| Logs read for 20 idle sessions whose logs do not change, in an hour | 20 | The same |
| Logs read for a session that is `busy` or waits | 0 | The same |
| Folders looked into to find the logs of 20 sessions | At most 2,000 for each session id, once | The same |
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
logs, and the tests. "Done", "failed", the menu and `shell` are four rows over the same read of the same file, so a
split would build the read once and then add a row at a time. The tasks are in that order: after group 3 "Done, not
read" works, and the item could be handed over there if it had to.

**For O-17:** the week should begin when this is installed. "Done, not read" is the band that the design gives the
most room after a wait, and until now the owner has seen it only in the demo. A week without it would judge half a
board.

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
6. `node scripts\measure-sessions.mjs --logs`, on both machines, and paste what it prints: numbers only.

## Risks / Trade-offs

1. **Something of a log gets out.** A log is the owner's whole chat, and it has a credential field. → Six fields are
   picked by name, no text is kept, no error is passed on, and a test plants a marked text in every other value and
   key and looks for it in the board, the stream and the log. A verifier reads the new file line by line.
2. **A wrong "Done, not read".** → It needs `end_turn` as the latest message, later than the last prompt. Every
   mistake that was found goes the other way: "Idle" where "Done" was right.
3. **A missed wait,** when a dialog stops a turn that no read saw. → As today. Question 3.
4. **One version of Claude Code was recorded.** → A log that is not understood changes nothing: the session is shown
   as B-109 shows it.
5. **It runs all day.** → The counts of decision 11. While a session works, its log is not touched.
6. **A log on a disk that hangs.** → The limits of B-109. One file at a time, so one thread of Node at most.

## Documents

- `packages/agents/AGENTS.md`: the new files; "Rules for the session files" gets the logs, with the six fields; the
  rule about a file of unknown size. `apps/hub/AGENTS.md`: the new words of the log.
- `REVIEW.md`: a line for code that reads a log. `QUICKSTART.md`: what "Done, not read" needs. `CHANGELOG.md`.
- `docs/design/README.md` is not changed: its words are the ones shown.
- The orchestrator, in `BACKLOG.md`: B-203 loses the watcher, the rescan of 2 s, the cross-check and the preview;
  B-211 gets the preview; B-202 keeps "for what it asks"; the answers to the five questions.
