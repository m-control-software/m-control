# Design

## The gist

- **A reader, a process check and one use case of the hub.** The reader turns each session file of Claude Code into
  the facts of B-201. The hub asks it once a second and puts what comes out on its board. The page shows it as it
  shows the demo today.
- **A timer, and no watcher.** One read a second meets "within about two seconds" with the fewest parts. Watching the
  folder stays with B-203 ([decision 2](#2-a-timer-once-a-second-and-no-watcher)).
- **On Windows one hidden Windows PowerShell answers "when did process N start".** It is the script that the recorder
  of B-133 ran on the real machine, byte for byte. It ends when the hub ends, because its input ends then
  ([decision 5](#5-the-helper-on-windows)).
- **On Linux the start time is in `/proc`,** and it is what Claude Code writes into the file. Checked here, today
  ([what was checked](#what-was-checked-and-how)).
- **The page needs two texts changed,** and nothing else ([decision 8](#8-the-page)).
- **Nothing in the contract, nothing stored.** A real session is `local-only`.
- **It is an M.** Nothing stops it. Seven things about Windows could not be checked here; each has a test that CI on
  Windows runs, or a step for the owner ([the list](#true-about-windows-and-not-checked-here)).

For ten minutes: this, the choices, the steps for the owner and the risks. The rest is for whoever builds it, and the
delta specs have the details.

## Choices taken beside the decided ones

Each can be undone later, and nobody loses data by any of them.

| # | Taken | Instead of | Undoing it costs |
|---|---|---|---|
| 1 | Read by a timer, once a second | Watching the folder, or both | Add a watcher that asks for a read: B-203 has it |
| 2 | `shell` counts as working | Idle, or "Status unknown" | One line of the mapping and one scenario |
| 3 | A file without a status is "Starting" | "Status unknown" | The same |
| 4 | `waiting` for a reason that was never seen (`sandbox request`, `worker request`, any new one) is "Probably needs an answer" | Guessing "Needs permission" | The same, once a recording shows one |
| 5 | A session that never got past "Starting" leaves no "Ended" tile | An "Ended" tile for 5 minutes at every start of the desktop app | One condition in the hub |
| 6 | The title is the name of the session, when the file says that somebody gave it. No branch | No title at all | One line; a title is content, so only this machine gets it |
| 7 | The project is the last part of the folder | The whole path, or nothing | One line |
| 8 | `CLAUDE_CONFIG_DIR` of the hub's own environment counts, else `.claude` in the home folder | Always the home folder | One line; B-208 replaces it with profiles |
| 9 | The profile is called `default` | A name made from the folder | The ids of the sessions change once. Nothing stores an id before B-212 |
| 10 | `Sources` tells when a read has ended | The hub asks four times a second | Remove one optional function |
| 11 | No retry loop for a half file: one more try after 50 ms, then the old reading stays for a second | Three tries, as the tool does | A number |
| 12 | 500 session files at most in one read, live processes first | Failing as a whole above 1,000 | A number |
| 13 | A folder on another computer (`\\server\…`) is not read | Reading it in a process of its own | Build that process when somebody needs it |
| 14 | No switch that turns the helper off | A variable for it | Add the variable: a few lines ([risk 3](#risks--trade-offs)) |
| 15 | After a restart of the hub, a session that ended before is not shown | Storing ended sessions | A table in the store, when somebody misses them |
| 16 | The 5 minutes of an ended session run on two clocks, and the first one that says so counts | One clock | A line |

## What stops the item

Nothing.

## Context

Read first: `packages/agents/AGENTS.md`, `src/facts.ts`, `src/sources.ts` and `src/sessions.ts` there;
`tools/agents/agent-status/lib/claude-sessions.js`; `apps/hub/AGENTS.md`, `apps/hub/src/hub.ts` and `check.ts`;
`packages/agents/test/fixtures/golden/README.md`; the helper in `scripts/record-claude-sessions.mjs`
(`startTimeHelper`). The line numbers below are of `claude-code-sessions-windows-terminal.jsonl`; "apps" is the other
recording.

### What was checked, and how

- **Recorded:** on Windows 11 with Claude Code 2.1.358, in the two recordings.
- **Tried here:** on Linux, in this session, with the code of `main`, small scripts, and the real Claude Code 2.1.358
  in a throwaway home with a made-up key and no service.
- **Read:** in the code or the docs. Everything else is reasoning, and says so.

| Claim | How it is known |
|---|---|
| On Linux, `procStart` in the file is field 22 of `/proc/<pid>/stat`, as text | **Tried here,** twice: `57033` in both, then `58551` in both |
| A session file has `name`, `nameSource` and `nameSince`; a name that nobody gave has `nameSource` `derived` and is the folder with a number | **Tried here** on Linux. **Recorded** on Windows as names of fields only: the recorder dropped their values |
| On Windows, `procStart` is the FILETIME that `Get-Process` gives | **Recorded,** for seven processes |
| The helper script starts and answers in Windows PowerShell 5.1 and in `pwsh` | CI on Windows runs it today (`test/record-claude-sessions.int.test.ts`), from a process that has a console |
| A program that reads its input ends when the process that started it is killed | **Tried here** on Linux with `kill -9`. Not on Windows |
| One read of 20 files with a look at each process | **Tried here:** about 9 ms of CPU, on two cores. 500 files: about 160 ms |
| With no status the file lasts 6 to 74 ms; the desktop app keeps one for 15 s and then starts another process | **Recorded** (11; apps 10 to 22) |
| The file goes first, the process 0.4 to 0.8 s later | **Recorded** (216 to 218) |
| The page says "This version reads none yet" for an empty board | **Read:** `apps/dashboard/src/hub/words.ts`, `src/shell/no-agents.ts` |
| A hub is started with the environment of the terminal that ran `mctl hub start` | **Read:** `apps/mctl/src/commands/hub.ts` |
| In ConstrainedLanguage mode, PowerShell allows `[datetime]` and not `[Console]` | **Read:** Microsoft's page `about_Language_Modes` |

## Goals / Non-Goals

**Goals:** "Done when" of the item. Starting and stopping `claude` in a terminal, and a permission prompt in it, show
in a browser on the real machine within about two seconds. The reader runs the table of situations of B-201 on the
recording.

**Non-Goals:** a watcher; the log of a session, and so "Done, not read"; the wait reason on a tile; a branch; more
than one config folder; a sensitivity other than `local-only`; telling a client that a source failed; start times on
macOS; any change of `agent-status`.

## Decisions

### 1. The reader

In `packages/agents/src`, flat, so that the mutation run finds it:

| File | What it does | Tested |
|---|---|---|
| `claude-file.ts` | The text of one session file to its picked fields, and those to a `Reading`. Pure | Unit, mutation |
| `claude-registry.ts` | The `Source`: lists, chooses, reads one after another, answers for `held` | Unit with made-up files, mutation |
| `processes.ts` | "Is it there" and two start times to a `Process`; the line of `/proc/<pid>/stat` to a start time. Pure | Unit, mutation |
| `start-times.ts` | The protocol and the life of the helper, over a child that is handed in | Unit with a made-up child, mutation |
| `node/files.ts`, `node/proc.ts`, `node/powershell.ts` | The only code with `fs` and `child_process`: a few lines each | Integration, with real files and processes. Not in the mutation run, as `index.ts` is not |

`claudeSource(given)` in `index.ts` puts them together. It gets the environment, the home folder, the platform and a
function for notices, so a test and `--check` hand in their own.

**It is a port, not a move.** The licence text of Seshboard stays at the top of `claude-file.ts`, and ships next to
the bundle of the hub: the build minifies, and a notice in a comment would be lost (task 5.6). `agent-status` keeps
its copy until B-213.

**What changes against the tool:**

- One file after another, never `Promise.all`. The signal is looked at before each file and handed to each read.
- Only names that match `^[1-9]\d{0,9}\.json$` are opened. `.key`, `.tmp` and everything else never are.
- Fields are picked one by one into a new object. `JSON.parse` is in a `try` whose `catch` has no variable. The reader
  throws only its own errors, with fixed words. A file above 64 kB is not parsed.
- At most 500 files in one read. First those that the model holds, then those whose PID is there, then the rest by
  name. So the answer stays below the 1,000 of the model, with one request for each. The hub is told once when files
  were left out.
- `read(signal, held)` answers for every held session that is not in its list: `gone`, `replaced` (also when the file
  of that PID now names another start time), or what the process is.
- `everyMs` 1,000, `limitMs` 5,000, `freshMs` 10,000. `perProcess` is `one`, the agent `claude`, the profile
  `default`, the kind `registry`.

**From a file to a `Reading`,** and what the page says for it when the process runs with the start time of the file:

| In the file | `turn` | `requests` | Shown |
|---|---|---|---|
| no `status` | `starting` | `[]` | Starting |
| `busy` | `running` | `[]` | Working |
| `shell` | `running` | `[]` | Working: the session goes on by itself after the command (136 to 144) |
| `idle` | `over` | `[]` | Idle. `finished` is `null`: the registry cannot say how a turn ended |
| `waiting`, `permission prompt` | `running` | one, `permission` | Needs permission |
| `waiting`, `input needed` | `running` | one, `input` | Needs an answer |
| `waiting`, `dialog open` | `running` | one, `dialog` | The model makes a wait of it after a turn ("Probably needs an answer"), else a menu ("Probably idle"). B-203 decides the rule |
| `waiting`, anything else or nothing | `running` | one, `unknown` | Probably needs an answer |
| another `status` | `null` | `null` | Status unknown |

- The key of a request is its kind and `statusUpdatedAt`, and its `since` is that time. Two requests in a row
  (`waiting`, 70 ms `busy`, `waiting`) are then two keys, also when no read saw the `busy`.
- `since` is `statusUpdatedAt`. `agentId` is `sessionId`. `startTime` is `procStart` when it is 1 to 20 digits, else
  `null`. `verified` is `true`: a registry is read, not inferred. "Probably" comes from the process alone.
- `surface`: `cli` is `terminal`, `claude-vscode` is `vscode`, a word that starts with `claude-desktop` is `desktop`,
  anything else `null`.
- `project`: the last part of `cwd`, cut at `/` and `\`. `title`: `name`, at most 200 characters, when `nameSource` is
  a word other than `derived`. `branch`: `null`.

**What follows for the cases of the item:**

| Case | What happens |
|---|---|
| Half a file (1 of 109 looks on Linux) | One more try after 50 ms. Then "there, and not read": the session keeps what it showed |
| The file is gone, the process runs | The reader says so for the held session. No new reading; `stale` after 10 s. At a normal end the process follows within a second, so the tile goes straight to "Ended" |
| The file stays, the process is gone | `gone`: "Ended". At the first look: never shown |
| A reused PID | `replaced`: "Ended". Without a start time it cannot be told ([risk 2](#risks--trade-offs)) |
| `/clear` (210) | The same tile: with a start time the process alone names a session. The old time of the status stays |
| The desktop app (apps 10 to 22) | "Starting" for 15 s, then gone at once (choice 5), then the real session as a new tile |
| `idle` for 3 to 10 ms between two `busy` | A read every second seldom meets it. When one does, the tile says "Idle" for about a second, with a new time. Nothing smooths it: holding "Idle" back would hold every real one back. It raises nothing: no alert exists, and the registry never gives "Done, not read". B-203 has the log to tell a real end |
| Writes that change only `updatedAt` or `promptedAt` (19, 26, 237) | Neither field is read, so nothing changes |
| The first `statusUpdatedAt` is older than `startedAt` (11) | `startedAt` is not read |

### 2. A timer once a second, and no watcher

| | Latency | Parts | Why not |
|---|---|---|---|
| **A timer, 1 s (taken)** | 1 s at most, plus the read | The timer that `Sources` has | |
| A watcher alone | Milliseconds | `fs.watch`, a debounce | The recording has a change that the folder reported after the timer saw it (138), and more events than changes. A watcher that misses one shows a wrong status until the next change |
| Both | Milliseconds | Both, and a way to say "read now" | "Read now" has to keep "one read at a time", so it needs a "read again when this one ends", and tests for that. It also shows the 3 ms `idle` more often, as two messages. Nothing that the owner asked for needs it |

So `Sources` needs no "read now", and the rule of one read at a time is as it is.

**What `Sources` gets instead: `onRead`.** An optional function, called after every read that ended, taken or failed.
Without it the hub would ask on a timer of its own, and a change would wait for that timer too. What it throws counts
as a failure of that source, as with `onFault`. The timer that the hub hands in is `unref`'d, so it keeps no hub alive.

### 3. The process of a session

`processes.ts` makes one of four words from three facts:

| Is the PID there | Start time of the system | In the file | `Process` |
|---|---|---|---|
| no | | | `gone` |
| yes | known | the same | `running` |
| yes | known | another one | `replaced` |
| yes | not known, or the file has none | | `unchecked`: "Probably …" |

- **Is it there:** `process.kill(pid, 0)` on every system. `EPERM` means that it is there. The recorder used the same
  on the real machine.
- **Linux:** one read of `/proc/<pid>/stat`, one at a time as every file. The start time is the 20th word after the
  last `)`: the name of a program can have spaces and brackets. A process in the state `Z` has ended and counts as
  `gone`. A file that cannot be read gives no start time, and never "gone".
- **Windows:** the helper, [decision 5](#5-the-helper-on-windows).
- **A PID that is there and whose start time we may not read** (another user, an elevated program): the helper
  answers with nothing for it, so `unchecked`. It never ends a session.
- **macOS:** `process.kill` works and nothing gives a start time. Every tile says "Probably …", and a reused PID is not
  seen. Not built: one `ps -o lstart=` for all PIDs in a child process would do it.
- The two start times are compared as text. Nothing is computed from them.

### 4. Where the config folder is

- `CLAUDE_CONFIG_DIR` of the hub's environment when it is set, else `.claude` in the home folder, found as core finds
  the home folder (on Windows `USERPROFILE` first). One folder; B-208 brings more.
- **Is the variable there, and is that good?** The hub has the environment of whoever started it. Somebody who sets
  the variable for his whole account has it in every hub, and that is the case that has to work. Somebody who sets it
  in one terminal only gets the sessions of that folder when he starts the hub there, and those of the home folder
  otherwise. That is what Claude Code itself would do in each of those terminals. The log says at the start which of
  the two was taken, as a word and never as a path. B-208 ends the guessing.
- **A folder that is not there** is `absent`, and is looked for again with every read. **A link** is followed. **A
  broken link** is a failed read. **A path that starts with `\\`** is not read at all (choice 13): `AGENTS.md` of the
  package asks for a process of its own for a path that is not on a local disk, and this item builds none. A mapped
  drive cannot be told from a local one; a read that hangs there fails after 5 s, holds one of Node's four file
  threads, and that source is not read again until the hub restarts. That limit is B-201's, and is said there.
- **Every place that starts a hub for a test takes the variable away** (task 5.5).

### 5. The helper on Windows

**The command, exactly as the recorder ran it:**

```
powershell.exe -NoProfile -NonInteractive -Command "<script>"
```

with `windowsHide: true` and `stdio: ['pipe', 'pipe', 'ignore']`, and the script as one argument:

```
while ($null -ne ($line = [Console]::In.ReadLine())) { $start = ''; try { $start = (Get-Process -Id ([int]$line) -ErrorAction Stop).StartTime.ToFileTimeUtc().ToString() } catch { }; [Console]::Out.WriteLine($line + ' ' + $start); [Console]::Out.Flush() }
```

- **`powershell.exe`, not `pwsh`:** 5.1 is part of every Windows, and `pwsh` is not.
- **Nothing that looks like malware:** no `-EncodedCommand`, no `-ExecutionPolicy`, no `-WindowStyle`, no script
  file, no download. The whole script can be read in the command line of the process. It only reads.
- **The protocol:** the hub writes a PID and a line end. The helper answers `<pid> <FILETIME>`, or `<pid> ` when it
  cannot say. The hub writes one line for each session of a read and waits for all answers.
- **Limits:** 2 s for the answers of one read. A line of more than 64 characters, or one that does not match
  `^\d{1,10} \d{0,20}$`, or a PID that was not asked about, is nonsense. Nothing of such a line is kept.
- **When it fails** (cannot start, ends, is silent, says nonsense): it is ended, the read that waited gives
  `unchecked` for what was not answered, and so do the next reads, without waiting. The hub is told one word:
  `not-started`, `ended`, `silent` or `nonsense`. It is told `ready`, once, when a helper has answered, with the PID
  of the helper.
- **The first answer may take 60 s:** starting PowerShell takes seconds. Until then no read waits for it: the sessions
  are "Probably …" and become plain when it answers.
- **Started again** at most once a minute, and after five failures in a row every ten minutes. Where a policy blocks
  PowerShell, that is one start that fails every ten minutes.
- **It ends with the hub, in every way.** The script ends when its input ends, and the input is a pipe whose other
  end only the hub holds. A stop closes it and kills the child, without waiting, so a stop is no slower. A crash, an
  exit and a kill from outside close it too, because the system closes what a dead process held.
- **A reused PID** is found because the hub asks again with every read, and never keeps a start time.
- **Cost:** one process of PowerShell, idle but for 20 short questions a second. Its memory is not known here;
  [decision 9](#9-cost) has how it is measured.

**Not taken:** a new PowerShell for each read (seconds each); `wmic` (Windows is dropping it); a native addon (the
boundaries forbid one); asking only every 10 s (a reused PID would look alive for 10 s more, and the helper costs
about a millisecond for a question).

### 6. The hub

- **Where it starts:** in `runHub()`, as the `else` of `if (scene !== undefined)`. A demo hub makes no source, so it
  reads nothing and starts no helper.
- **The piece between `sources.sessions()` and `board.putSession()`** is one use case, `apps/hub/src/app/sessions.ts`.
  It imports `agents`, which `app/` may, and gets its clocks and timers handed in.
  - It runs after every read (`onRead`) and once a second, because a session gets old without a read.
  - A session is put when anything but `readAt` differs from what was put last, or when `readAt` differs and the last
    put of that session is 5 s old. It compares itself, so the board checks the schema only for what is sent.
  - A session that is `ended`: put once, and after 5 minutes `dismiss()` and `removeSession()`. One that only ever
    showed `starting` or `unknown` is dismissed at once, without an "Ended".
  - A session of the board that the sources do not give any more is removed.
- **Sensitivity:** it hands in none, so the board makes it `local-only`. `viewOf()` then gives it to devices of this
  machine only, and title and branch only with the scope `content`, which a browser of this machine has.
- **Fields:** `project`, `title`, `branch`, `surface` are all in the contract. `project` is "never hidden" there, which
  is right while a session is `local-only`. Whoever lets a session leave the machine (B-208, B-217) has to look at
  that again: a folder name can be the name of a client.
- **A restart within the 5 minutes:** the board starts empty, and a session whose process is gone at the first look
  is not shown. So an ended tile does not survive a restart (choice 15).
- **The log:** `source-failed`, `session-not-read`, `start-times`, `sessions-left-out`, `claude-folder`. Each has
  words and numbers from fixed lists, a PID where it is about one session, and of an error only `describeFault()`.
  Never a path, a folder, a title or a text.
- **The stop:** first in `stop()`, and in the `catch` of a start that failed: the timers, the open read by its signal,
  the helper. Nothing there is awaited.
- **`--check`:** builds the same source with made-up parts: two session files as texts in memory and processes that
  are "there". One read goes through `Sources`, the use case and the board, and the stream of the command line has to
  show the sessions. It reads no folder, looks at no process and starts nothing. It also proves that the three times
  of the source are accepted: a source that is refused would keep the hub from starting.

### 7. The ring of changes

Twenty sessions give 4 changes a second, so the 1,000 changes that the board keeps are about four minutes. A page that
was away for longer gets a snapshot, as today. Nothing to build.

### 8. The page

| What | Today | Needs |
|---|---|---|
| "Probably working" | `wordsOf(status, { inferred })`, last line "Not confirmed" | nothing |
| The age of a reading | "read 3 s ago" from the page's own clock, so it runs from 1 to 6 s and back | nothing |
| An ended tile | "Ended", "The process is gone", an outline | nothing |
| **An empty board** | "No agents yet. This version of m-control cannot read an agent session yet." and in the lane "This version reads none yet." | **Two texts.** "No sessions", and that the hub sees none now. Not "none runs": the page cannot know whether the hub can read |

The scripts and tests that look for the old text change with it (task 6.2).

### 9. Cost

A check that measures time measures the runner (B-134). So CI holds counts, and times are measured where they matter.

| What | Budget | Held by |
|---|---|---|
| Files opened for 20 sessions in 60 reads | 60 listings and 1,200 session files, none of another name, never two at once | A unit test with counting files |
| Questions to the helper | One for each session and read; one helper started in an hour of made-up time | A unit test with a made-up child |
| Messages for 20 sessions that do not change, in an hour | 14,400, and 20 for the first look | A unit test of the use case with a made-up clock |
| Schema checks of the board | Only for what is sent | The same test, by counting puts |
| CPU of one read of 20 sessions | 20 ms on the owner's machine, which is 2 % of one core | `node scripts/measure-sessions.mjs`, printed. In the HANDOFF, not a gate |
| Memory of the helper | 150 MB, a guess | The same script on Windows, and a line in the Windows test |
| Memory of the hub | No growth over 1,000 reads beyond 5 MB | The same script |

When the CPU is above its budget: do not read a file again whose size and time of change are as they were. Not built
now, because it adds a way to be wrong.

### 10. Tests

| Ground | What runs there |
|---|---|
| **The recordings** | A small reader of recordings in `packages/agents/test/` turns one into "the files and processes at time t". The real reader looks at it every second, at ten offsets, and the test names what a tile shows after each situation: new session, turn, permission and its answers, question, background command, helper, `/clear`, normal end, closed window, forced end, desktop app, VS Code. A second pass looks at every recorded change, for the states that last milliseconds |
| **The table of B-201** | `situations.ts` on the recording, for the kind `everything`: working, waiting, idle, killed with and without its file, a reused PID, a helper, a request of a helper |
| **A made-up recording** | `claude-code-sessions-windows-reused-pid.made-up.jsonl`, made from the forced end by changing the start time of the process, with `madeUp` saying so. Two requests at once stay a test of the model: the registry never shows two |
| **Made-up files** | Half a file, an empty one, a list, a file of 1 MB, a text marked as secret in every value and every key, an unknown status, 2,000 files, a `.key` file that fails the test when it is opened |
| **Real files and processes** | `node/files.ts` on a temporary folder: no folder, a link, a broken link, a file that goes away. `node/proc.ts` on Linux with a child process: there, gone, and the start time against `/proc` |
| **A real hub** | `test/hub-sessions.int.test.ts`, with the trial hub and a home of its own: a made-up file for a real child process shows on the stream within 2 s; a status that changes; the child is killed, "Ended"; a demo hub next to it shows none of it; the log has no folder and no title |
| **Windows only, in CI** | [The list below](#true-about-windows-and-not-checked-here) |
| **Only the owner** | [The steps below](#steps-for-the-owner-on-windows) |

### 11. Build and tools

- `apps/hub/package.json` gets `@m-control/agents`. `test/hub-sandbox.ts` compiles `packages/agents` for the trial hub.
- The step `build-core`, `.claude/hooks/session-start.mjs` and `copilot-setup-steps.yml` build `agents` with core and
  contracts: the build of the hub needs its `dist/`. The name of the step stays, because CI and the docs know it.
- `pnpm mutation --only=agents` covers the four flat files. `node/` is left out, and `stryker.agents.config.mjs` says
  why. The threshold stays.
- `pnpm boundaries` needs no new rule. `child_process` in `packages/agents` is a Node built-in, which it may import.
- The bundle of the hub grows by the reader. The size is in the HANDOFF.

## True about Windows, and not checked here

| # | Claim | How CI on Windows shows it |
|---|---|---|
| W1 | A hub that `mctl hub start` started has no console. The helper still starts under it and answers | `test/hub-sessions.int.test.ts`: a hub started by `mctl`, a made-up file for a real child with its real start time (from one PowerShell of the test), and the session is verified within 60 s |
| W2 | No window shows | The same test asks for `MainWindowHandle` of the helper and expects 0. The owner looks too (step 9) |
| W3 | The helper ends with `mctl hub stop`, and the stop is no slower | The same test: the PID of the helper is in the log line `start-times`; it is gone within 5 s of the stop |
| W4 | The helper ends when the hub is killed | The same test ends the hub with `process.kill` and waits for the PID of the helper to go, at most 10 s |
| W5 | A hub that started a helper does not make `mctl hub start` wait | Every test that starts a hub with `mctl` would hang. They exist |
| W6 | Under ConstrainedLanguage mode the script fails at `[Console]`, and the sessions are "Probably …" | A test runs the script with the language mode set to constrained in its first statement, and expects the helper to be told as failed, and no crash. **Whether the work machine is in that mode only the owner can see** (step 12) |
| W7 | `process.kill(pid, 0)` says "there" for a process of another user | Not in CI: a runner has one user. Reasoning from libuv, and the answer is on the safe side either way: "there" without a start time is "Probably …" |

What CI cannot show at all: what a security product of a company makes of a hidden PowerShell that stays open
([risk 3](#risks--trade-offs)), and the real memory of the helper on the owner's machine.

## Steps for the owner on Windows

From a checkout. The hub of a checkout has a state folder and a port of its own, so the installed version and its hub
are not touched. In Windows Terminal, in the checkout:

1. `git fetch`, `git switch b-109-first-real-slice-claude-sessions-as-tiles`, `pnpm install`, `pnpm build`.
2. `node apps\mctl\dist\bundle\index.js hub start`, then `… hub open`. The board says "No sessions".
3. In a second window, in an empty folder: `claude`. **A tile appears within about two seconds:** Claude, Terminal,
   the name of the folder, "Idle". In the first seconds after a start of the hub it may say "Probably idle".
4. Ask for something that needs a permission. **"Needs permission"** within two seconds, and "Answer in the
   terminal". Say yes: "Working", then "Idle".
5. `/clear`: the tile stays the same one.
6. Close the window. "Ended", and after five minutes the tile is gone.
7. Start `claude` again, and end it with `taskkill /F /PID <pid>`. "Ended".
8. Start a session in the desktop app and one in VS Code. Each gets one tile with its place. The desktop app shows
   "Starting" for some seconds first, and leaves no "Ended" tile behind.
9. Task Manager, Details: one `powershell.exe` whose command line begins with `-NoProfile -NonInteractive`. No window
   opened at any time.
10. `… hub stop`: that `powershell.exe` is gone. `… hub start` again, then end `node.exe` of the hub in Task Manager:
    the `powershell.exe` is gone within some seconds.
11. `… hub status` names the state folder. In `logs\hub.log` there: a line `start-times` with `ready`, and no folder
    name or title anywhere.
12. On the work machine, in Windows PowerShell: `$ExecutionContext.SessionState.LanguageMode`. With
    `ConstrainedLanguage`, expect every tile to say "Probably …", and tell the orchestrator.
13. Give a session a name in Claude Code. Does the tile show it as its title? This was never seen on Windows.
14. `… hub start --demo` and `… hub open --demo`: only made-up sessions.
15. `node scripts\measure-sessions.mjs`, and paste what it prints.
16. `… hub stop`.

## Risks / Trade-offs

In the order in which they could hurt the owner.

1. **Something of a session file gets out.** The folder holds credentials next to the files that are read, and a file
   has fields that look like one. → Only names of the pattern are opened; fields are picked; no error of a parse is
   passed on; a test plants a marked text in every value and key and looks for it in the board, the stream and the
   log. A verifier reads `claude-file.ts` line by line.
2. **A tile that looks calm and is wrong.** Without a start time, a file that a killed session left behind and whose
   PID another program got is shown as "Probably working", for as long as that program runs. → With the helper it is
   "Ended". Without it the tile says "Probably", and the log says that start times cannot be read. In the first
   seconds after a start of the hub on Windows, before the helper has answered, such a file shows as "Probably …" and
   then as "Ended" for five minutes. Also not told
   apart here: a session whose file comes from another PID space, such as a container that shares the config folder
   (`pidDomain` is not read). B-203.
3. **A hidden PowerShell that stays open all day can look wrong to a security product on a company machine.** → The
   command is plain and can be read in full, and only reads. But nobody here can say what such a product does, and
   **there is no switch to turn the helper off** (choice 14). Step 12 and a look at the work machine come before the
   installed version there gets this. A variable that turns it off is a few lines, if the owner wants one.
4. **The helper is left behind, slows a stop, or opens a window.** → W1 to W5, and steps 9 and 10.
5. **The owner's own menu lights up.** `/config` that waits in a turn ends as `waiting` / `dialog open` right after
   `busy` (198 to 202), and B-201 takes that for a wait: "Probably needs an answer". → Known, and B-203's to decide.
6. **A test hub reads the real sessions of whoever runs the tests,** and a test of an empty board fails on a machine
   where Claude Code runs. → A throwaway home, and the variable is taken away in every sandbox (task 5.5).
7. **It runs all day.** → The counts of decision 9, and one measurement on the real machine.
8. **One version of Claude Code was recorded.** A new status word is "Status unknown", a new wait reason "Probably
   needs an answer", a new field is dropped. Nothing new can look calm.
9. **The Windows job of CI is close to its limit** (B-134). The new tests start PowerShell three or four times. → The
   commit says what they cost there, and they share one hub where they can.

## Documents

- `AGENTS.md`: the rows of `packages/agents` and `apps/hub`. `packages/agents/AGENTS.md`: the new files, and that a
  reader exists. `apps/hub/AGENTS.md`: the use case, the helper, what the log may have, `--check`.
- `docs/ROADMAP.md` §3: the rows of `packages/agents` and `apps/hub`. `CONTRIBUTING.md` → "CI pipeline": the row
  `build-core`. `QUICKSTART.md`: real sessions show by themselves; `CLAUDE_CONFIG_DIR`.
- `packages/agents/test/fixtures/golden/README.md`: the made-up recording. `REVIEW.md`: a line for a reader of an
  agent's files. `CHANGELOG.md`.
- The orchestrator: B-203 loses the helper and keeps the watcher; B-109 is an M; the choices above that B-203 or B-208
  may change.
