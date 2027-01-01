# Design

## The gist

- **A reader, a process check and one use case of the hub.** The reader turns each session file of Claude Code into
  the facts of B-201. The hub asks it once a second and puts what comes out on its board. The page shows it as it
  shows the demo today.
- **A timer, and no watcher.** One read a second meets "within about two seconds" with the fewest parts. Watching the
  folder stays with B-203 ([decision 2](#2-a-timer-once-a-second-and-no-watcher)).
- **On Windows one hidden Windows PowerShell answers "when did process N start".** It is the script that the recorder
  of B-133 ran on the real machine, byte for byte. It starts with the first session that needs it, stays open as long
  as the hub, and ends when the hub ends, because its input ends then. One variable turns it off
  ([decision 5](#5-the-helper-on-windows)).
- **On Linux the start time is in `/proc`,** and it is what Claude Code writes into the file. Checked here, today
  ([what was checked](#what-was-checked-and-how)).
- **The page needs two texts changed,** and nothing else ([decision 8](#8-the-page)).
- **Nothing in the contract, nothing stored.** A real session is `local-only`.
- **Attacked by a second model, which ran the model of B-201 on the recordings**
  ([what changed](#what-the-attack-changed)).
- **It is an M.** Nothing stops it. Seven things about Windows could not be checked here; each has a test that CI on
  Windows runs, or a step for the owner ([the list](#true-about-windows-and-not-checked-here)).

For ten minutes: this, the choices, the steps for the owner and the risks. The rest is for whoever builds it, and the
delta specs have the details.

## Choices taken beside the decided ones

Each can be undone later, and nobody loses data by any of them.

| # | Taken | Instead of | Undoing it costs |
|---|---|---|---|
| 1 | Read by a timer, once a second | Watching the folder, or both | Add a watcher that asks for a read: B-203 has it |
| 2 | `shell` is "Probably working" | "Working" all day for a dev server in the background; idle | One line of the mapping and one scenario |
| 3 | A file without a status is "Starting" | "Status unknown" | The same |
| 4 | `waiting` for a reason that was never seen (`sandbox request`, `worker request`, any new one) is "Probably needs an answer" | Guessing "Needs permission" | The same, once a recording shows one |
| 5 | A session that never got past "Starting" leaves no "Ended" tile. **This is an exception from the five minutes that the owner decided, and he is told** | An "Ended" tile for 5 minutes at every start of the desktop app | One condition in the hub |
| 6 | The title is the name of the session only when the file says that the user gave it (`nameSource` is `user`). No branch | A name that a model made from a prompt; no title at all | One line; a title is content, so only this machine gets it |
| 7 | The project is the last part of the folder, and `~` for the home folder | The whole path; the name of the user | One line |
| 8 | `CLAUDE_CONFIG_DIR` of the hub's own environment counts, else `.claude` in the home folder | Always the home folder | One line; B-208 replaces it with profiles |
| 9 | The profile is called `default` | A name made from the folder | The ids of the sessions change once. Nothing stores an id before B-212 |
| 10 | `Sources` tells when a read has ended | The hub asks four times a second | Remove one optional function |
| 11 | One more try for a half file after 50 ms, then the old reading stays for a second | Three tries, as the tool does | A number |
| 12 | A file is opened only when its PID is there | Opening every file, with a limit of 500 | One condition. It has a price without start times ([risk 2](#risks--trade-offs)) |
| 13 | A folder on another computer (`\\server\…`) is not read | Reading it in a process of its own | Build that process when somebody needs it |
| 14 | `M_CONTROL_START_TIMES=off` in the environment of the hub turns the helper off | No switch; a setting | Remove the variable, or move it into the settings (B-217) |
| 15 | After a restart of the hub, a session that ended before is not shown | Storing ended sessions | A table in the store, when somebody misses them |
| 16 | The 5 minutes of an ended session run on two clocks, and the first one that says so counts | One clock | A line |
| 17 | The helper starts with the first PID that needs an answer | With the hub | A line. A hub without a session file starts no program |
| 18 | After five failures in a row the helper is not started again until the hub is | A new try every ten minutes, for ever | A number |
| 19 | The files that are there at the first read wait for the helper, at most 10 s | Showing them at once as "Probably …" | One condition. Without it every start of the hub shows stale files as tiles |
| 20 | On Windows a start time counts only as a FILETIME of the years 2000 to 2100 | Any text of digits | One check. Without it another format would end every session |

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
| With `turn` `running` for `dialog open`, the menu of an idle session becomes "Probably needs an answer" at the next read, for 34 s (185 to 187) | **Tried by the attack:** the real `Sources` over the recording |
| Stale files with reused PIDs show as "Probably …" and then "Ended" at every start, while the helper starts | **Tried by the attack,** with 20 made-up files |
| A `procStart` in another format of digits ends every session at the first look, and the board is empty without a fault | **Tried by the attack** |
| A `statusUpdatedAt` of 9e15 throws, and the whole read fails | **Tried by the attack** |
| `readFile` of a FIFO does not end after the abort; a link to a `.key` file is opened | **Tried by the attack** |
| 500 files of dead processes cost 25.8 ms a read when they are opened, and 1.6 ms when they are not | **Tried by the attack** |
| `nameSource` is `derived` or `user` (`/rename`, `--name`); a dispatched session gets a name that a model made from the prompt | **Tried by the attack** on Linux; the second half **read** in the docs of the agent view |
| `pwsh` 7 that starts a program that starts `powershell.exe` breaks the loading of modules there, unless `PSModulePath` is taken away | **Read:** Microsoft's `about_PSModulePath`; two tests of the repository do it already |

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
| `claude-settings.ts` | Which config folder is read, and whether start times are off. Pure | Unit, mutation |
| `node/files.ts`, `node/proc.ts`, `node/powershell.ts` | The only code with `fs` and `child_process`: a few lines each | Integration, with real files and processes. Not in the mutation run, as `index.ts` is not |

`claudeSource(given)` in `index.ts` puts them together. It gets the environment, the home folder, the platform and a
function for notices, so a test and `--check` hand in their own.

**It is a port, not a move.** The licence text of Seshboard stays at the top of `claude-file.ts`, and ships next to
the bundle of the hub: the build minifies, and a notice in a comment would be lost (task 5.7). `agent-status` keeps
its copy until B-213.

**What changes against the tool:**

- One file after another, never `Promise.all`. The signal is looked at before each file and handed to each read.
- Only names that match `^[1-9]\d{0,9}\.json$` count. `.key`, `.tmp` and everything else never do.
- **A file is opened only when its PID is there,** and only after `lstat` says that it is a regular file of at most
  64 kB: no link, no FIFO, no folder. A FIFO would never give the thread back, and a link can lead to a `.key` file.
  A file of a dead process is not opened and not listed: a held session of it is answered for as `gone`.
- Fields are picked one by one into a new object. `JSON.parse` is in a `try` whose `catch` has no variable. The reader
  throws only its own errors, with fixed words.
- **An answer never passes the limit of the model:** a reading has at most one request, and the reader stops at 500
  readings, which no machine reaches with live processes whose PIDs are names in that folder.
- `read(signal, held)` answers for every held session that is not in its list: `gone`, `replaced`, or what the process
  is. `replaced` also when the file of that PID now names another start time, and, **for a held session without a
  start time, when the file now names another `sessionId`** (`/clear`): otherwise the old tile would stay next to the
  new one until the process ends.
- `everyMs` 1,000, `limitMs` 5,000, `freshMs` 10,000. `perProcess` is `one`, the agent `claude`, the profile
  `default`, the kind `registry`.

**From a file to a `Reading`,** and what the page says for it when the process runs with the start time of the file:

| In the file | `turn` | `requests` | `verified` | Shown |
|---|---|---|---|---|
| no `status` | `starting` | `[]` | yes | Starting |
| `busy` | `running` | `[]` | yes | Working |
| `shell` | `running` | `[]` | **no** | Probably working. A command runs in the background and no turn does (136 to 144); a dev server would say "Working" all day |
| `idle` | `over` | `[]` | yes | Idle. `finished` is `null`: the registry cannot say how a turn ended |
| `waiting`, `permission prompt` | `running` | one, `permission` | yes | Needs permission |
| `waiting`, `input needed` | `running` | one, `input` | yes | Needs an answer |
| `waiting`, `dialog open` | **`null`** | one, `dialog` | yes | After a turn the model makes a wait of it ("Probably needs an answer"), else a menu ("Probably idle"), and it stays what it was at every later read. With `running` here, the second read of a menu would see a turn before it and make a wait of it (185 to 187). B-203 decides the rule |
| `waiting`, anything else or nothing | `running` | one, `unknown` | yes | Probably needs an answer |
| another `status` | `null` | `null` | yes | Status unknown |

- The key of a request is its kind and `statusUpdatedAt`, and its `since` is that time. Two requests in a row
  (`waiting`, 70 ms `busy`, `waiting`) are then two keys, also when no read saw the `busy`.
- `since` is `statusUpdatedAt`, and `null` when that is no time between the years 2000 and 2100: a number out of
  range would throw, and the whole read would fail. `agentId` is `sessionId`. `startTime` is the text of `procStart`
  when it is 1 to 20 digits, else `null`. `verified` is `true` but for `shell`. "Probably" comes from the process
  otherwise.
- `surface`: `cli` is `terminal`, `claude-vscode` is `vscode`, a word that starts with `claude-desktop` is `desktop`,
  anything else `null`.
- `project`: the last part of `cwd`, cut at `/` and `\`; `~` when `cwd` is the home folder, whose last part is the
  name of the user. `title`: `name`, at most 200 characters, only when `nameSource` is `user`. `branch`: `null`.

**What follows for the cases of the item:**

| Case | What happens |
|---|---|
| Half a file (1 of 109 looks on Linux) | One more try after 50 ms. Then "there, and not read": the session keeps what it showed |
| The file is gone, the process runs | The reader says so for the held session. No new reading; `stale` after 10 s. At a normal end the process follows within a second, so the tile goes straight to "Ended" |
| The file stays, the process is gone | The file is not opened any more, and the held session is answered for as `gone`: "Ended". At the first look: never shown |
| A reused PID | `replaced`: "Ended". Without a start time it cannot be told ([risk 2](#risks--trade-offs)) |
| `/clear` (210) | The same tile: with a start time the process alone names a session. The old time of the status stays. Without a start time in the file: the old tile is "Ended" and a new one comes |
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

- **The order:** `process.kill(pid, 0)` decides which files are opened. For the word above, the start time is asked
  for first and `process.kill(pid, 0)` after it. A process that ends in between is then `gone`, and not a start time
  that is missing for a PID that "is there".
- **Is it there:** `process.kill(pid, 0)` on every system. `EPERM` means that it is there. The recorder used the same
  on the real machine.
- **Linux:** one read of `/proc/<pid>/stat`, one at a time as every file. The start time is the 20th word after the
  last `)`: the name of a program can have spaces and brackets. A process in the state `Z` has ended and counts as
  `gone`. A file that cannot be read gives no start time, and never "gone".
- **Windows:** the helper, [decision 5](#5-the-helper-on-windows). **Both start times have to be FILETIMEs of the
  years 2000 to 2100 there,** or the process is `unchecked`. A version of Claude Code that writes another number
  would otherwise make every session `replaced`: an empty board, and no fault anywhere. The text of the file stays
  the `startTime` of the session, whatever it is, so its id does not change.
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
  broken link** is a failed read. **A path that starts with `\\`, after it was made absolute and normalised,** is not
  read at all (choice 13): `AGENTS.md` of the
  package asks for a process of its own for a path that is not on a local disk, and this item builds none. A mapped
  drive cannot be told from a local one; a read that hangs there fails after 5 s, holds one of Node's four file
  threads, and that source is not read again until the hub restarts. That limit is B-201's, and is said there.
- **Every place that starts a hub for a test takes the variable away** (task 5.6).

### 5. The helper on Windows

**The command, with the script exactly as the recorder ran it:**

```
%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -Command "<script>"
```

with `windowsHide: true`, `stdio: ['pipe', 'pipe', 'ignore']`, an environment without `PSModulePath`, and the script
as one argument:

```
while ($null -ne ($line = [Console]::In.ReadLine())) { $start = ''; try { $start = (Get-Process -Id ([int]$line) -ErrorAction Stop).StartTime.ToFileTimeUtc().ToString() } catch { }; [Console]::Out.WriteLine($line + ' ' + $start); [Console]::Out.Flush() }
```

- **Windows PowerShell 5.1, by its full path:** it is part of every Windows, and `pwsh` is not. A bare name is looked
  up in the working directory first. Without `SystemRoot` in the environment there is no helper (`not-started`).
- **Without `PSModulePath`:** a hub that somebody started from `pwsh` 7 has the modules of 7 in it, and
  `Get-Process` would not load in 5.1.
- **Nothing that looks like malware:** no `-EncodedCommand`, no `-ExecutionPolicy`, no `-WindowStyle`, no script
  file, no download. The whole script can be read in the command line of the process. It only reads.
- **It starts with the first PID that needs an answer,** and then stays open as long as the hub. A hub without a
  session file starts no program. No read waits for the start.
- **The protocol:**
  1. First it is asked for the PID of the hub itself, and nothing else until that is answered. Only a FILETIME as the
     answer makes it `ready`: a helper that answers, and with nothing, cannot read start times. This first answer may
     take 60 s, because starting PowerShell takes seconds.
  2. Then one batch is open at a time: one line for each PID of a read, and the answers are matched in the order of
     the questions. An answer whose PID is not the next one that was asked is nonsense.
  3. A read waits 2 s for its batch. After that it goes on without: `unchecked` for what is missing. The batch stays
     open, its late answers are thrown away, and **no later read asks before it is closed,** so an answer that comes
     late is never taken for a newer question. Those reads give `unchecked` without waiting.
  4. Once it is `ready`, the helper is ended only after 10 s without a line that was due. Before that it has the
     60 s of its first answer. A hub that was busy for some seconds does not
     make a healthy helper `silent`: tried by the attack, the answer is there when the loop is free again.
- **Limits:** a line of more than 64 characters, or one that does not match `^\d{1,10} \d{0,20}$`, is nonsense.
  Nothing of such a line is kept.
- **When it fails** (cannot start, ends, is silent, says nonsense): it is ended, and the reads give `unchecked`
  without waiting. The hub is told one word: `not-started`, `ended`, `silent` or `nonsense`. It is told `ready`,
  once, when a helper has answered for the hub, with the PID of the helper.
- **Started again** at most once a minute. **After five failures in a row, not again until the hub is started
  again:** the log says that once. A row ends when a helper has answered for ten minutes: one that is ended by something
  soon after each start would otherwise be started every minute, all day. Where a policy blocks PowerShell, that is five starts in five minutes, and then
  none.
- **Turned off:** `M_CONTROL_START_TIMES=off` in the environment of the hub. No helper is started then, every tile
  says "Probably …", and the log says at the start that start times are off. It is for a company laptop where a hidden
  PowerShell could raise an alert. Any other value of the variable keeps the hub from starting, with a message that
  names the one word, as a wrong port does.
- **The files of the first read wait for it.** A file that is there at the first read of the hub is given only when
  the helper is `ready` or has failed, or 10 s have passed, or the helper is off. Otherwise every start of the hub
  would show stale files whose PID another program has as "Probably needs permission", and then as "Ended" for five
  minutes. A file that comes later is given at once, as "Probably …" when the helper is not ready yet. On Linux
  nothing waits.
- **It ends with the hub, in every way.** The script ends when its input ends, and the input is a pipe whose other
  end only the hub holds. A stop closes it and kills the child, without waiting, so a stop is no slower. A crash, an
  exit and a kill from outside close it too, because the system closes what a dead process held.
- **A reused PID** is found because the hub asks again with every read, and never keeps a start time.
- **Cost:** one process of PowerShell, idle but for one short question for each session a second. Its memory is not
  known here; [decision 9](#9-cost) has how it is measured.

**Not taken:** a new PowerShell for each read (seconds each); `wmic` (Windows is dropping it); a native addon (the
boundaries forbid one); asking only every 10 s (a reused PID would look alive for 10 s more).

### 6. The hub

- **Where it starts:** in `runHub()`, as the `else` of `if (scene !== undefined)`. A demo hub makes no source, so it
  reads nothing and starts no helper.
- **The piece between `sources.sessions()` and `board.putSession()`** is one use case, `apps/hub/src/app/sessions.ts`.
  It imports `agents`, which `app/` may, and gets its clocks and timers handed in.
  - It runs after every read (`onRead`) and once a second, because a session gets old without a read.
  - A session is put when anything but `readAt` differs from what was put last, or when `readAt` differs and the last
    put of that session is 5 s old. It compares itself, so the board checks the schema only for what is sent.
  - A session that is `ended`: put once, and after 5 minutes `dismiss()` and `removeSession()`. One that only ever
    showed `starting` is dismissed at once, without an "Ended". One that only was `unknown` gets its five minutes.
  - **It removes only what it put itself,** and keeps the ids for that. The trial hub and its tests put sessions on
    the same board.
  - **Each `putSession()` has its own `try`:** a session that the contract refuses costs one log line with its PID,
    and the others are still put.
- **Sensitivity:** it hands in none, so the board makes it `local-only`. `viewOf()` then gives it to devices of this
  machine only, and title and branch only with the scope `content`, which a browser of this machine has.
- **Fields:** `project`, `title`, `branch`, `surface` are all in the contract. `project` is "never hidden" there, which
  is right while a session is `local-only`. Whoever lets a session leave the machine (B-208, B-217) has to look at
  that again: a folder name can be the name of a client.
- **A restart within the 5 minutes:** the board starts empty, and a session whose process is gone at the first look
  is not shown. So an ended tile does not survive a restart (choice 15).
- **The log:** `source-failed`, `session-not-read`, `session-not-shown`, `start-times`, `claude-folder`. Each has
  words and numbers from fixed lists, a PID where it is about one session, and of an error only `describeFault()`.
  Never a path, a folder, a title or a text.
- **The stop:** first in `stop()`, and in the `catch` of a start that failed: the timers, the open read by its signal,
  the helper. Nothing there is awaited.
- **`--check`:** builds the same source with made-up parts: two session files as texts in memory, processes that
  are "there", and no helper. One read goes through `Sources`, the use case and the board, and the stream of the command line has to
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
| Files opened for 20 sessions and 500 files of dead processes, in 60 reads | 60 listings and 1,200 session files, none of a dead process, none of another name, never two at once | A unit test with counting files |
| Questions to the helper | One for each session and read; one helper started in an hour of made-up time, and none without a session | A unit test with a made-up child |
| Messages for 20 sessions that do not change, in an hour | 14,400 after the first one of each | A unit test of the use case with a made-up clock |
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
| **Made-up files** | Half a file, an empty one, a list, a file of 1 MB, a link, a text marked as secret in every value and every key, an unknown status, a time of 9e15, 2,000 files of dead processes, a `.key` file that fails the test when it is opened |
| **Real files and processes** | `node/files.ts` on a temporary folder: no folder, a link, a broken link, a file that goes away, a FIFO and a link with the name of a session file. `node/proc.ts` on Linux with a child process: there, gone, and the start time against `/proc` |
| **A real hub** | `test/hub-sessions.int.test.ts`, with the trial hub and a home of its own: a made-up file for a real child process shows on the stream within 2 s; a status that changes; the child is killed, "Ended"; a demo hub next to it shows none of it; the log has no folder and no title |
| **Windows only, in CI** | [The list below](#true-about-windows-and-not-checked-here) |
| **Only the owner** | [The steps below](#steps-for-the-owner-on-windows) |

### 11. Build and tools

- `apps/hub/package.json` gets `@m-control/agents`. `test/hub-sandbox.ts` compiles `packages/agents` for the trial hub.
- The step `build-core`, `.claude/hooks/session-start.mjs` and `copilot-setup-steps.yml` build `agents` with core and
  contracts: the build of the hub needs its `dist/`. The name of the step stays, because CI and the docs know it.
- `pnpm mutation --only=agents` covers the five flat files. `node/` is left out, and `stryker.agents.config.mjs` says
  why. The threshold stays.
- `pnpm boundaries` needs no new rule. `child_process` in `packages/agents` is a Node built-in, which it may import.
- The bundle of the hub grows by the reader. The size is in the HANDOFF.

## True about Windows, and not checked here

| # | Claim | How CI on Windows shows it |
|---|---|---|
| W1 | A hub that `mctl hub start` started has no console. The helper still starts under it, by its full path and without `PSModulePath`, and answers | `test/hub-sessions.int.test.ts`: a hub started by `mctl`, a made-up file for a real child with its real start time (from one PowerShell of the test), and the session is verified within 60 s. CI runs it from `pwsh` 7 |
| W2 | No window shows | The same test asks for `MainWindowHandle` of the helper and expects 0. The owner looks too (step 9) |
| W3 | The helper ends with `mctl hub stop`, and the stop is no slower | The same test: the PID of the helper is in the log line `start-times`; it is gone within 5 s of the stop |
| W4 | The helper ends when the hub is killed | The same test ends the hub with `process.kill` and waits for the PID of the helper to go, at most 10 s |
| W5 | A hub that started a helper does not make `mctl hub start` wait | Every test that starts a hub with `mctl` would hang. They exist |
| W6 | Under ConstrainedLanguage mode the script fails at `[Console]`, and the sessions are "Probably …" | A test runs the script with the language mode set to constrained in its first statement, and expects the helper to be told as failed, and no crash. **Whether the work machine is in that mode only the owner can see** (step 12) |
| W7 | `process.kill(pid, 0)` says "there" for a process of another user, and the helper answers with nothing for it | Not in CI: a runner has one user. Reasoning from libuv and from the source of .NET, and the answer is on the safe side either way: "there" without a start time is "Probably …" |

**For the verifier:** none of the seven was seen on a real Windows, by the proposal or by the attack. W1 to W6 are
green or red in the Windows job; W7 stays reasoning.

What CI cannot show at all: what a security product of a company makes of a hidden PowerShell that stays open
([risk 3](#risks--trade-offs)), the real memory of the helper on the owner's machine, and whether a session file there
ever has a `procStart` that is no FILETIME.

## Steps for the owner on Windows

From a checkout. The hub of a checkout has a state folder and a port of its own, so the installed version and its hub
are not touched. In Windows Terminal, in the checkout:

1. `git fetch`, `git switch b-109-first-real-slice-claude-sessions-as-tiles`, `pnpm install`, `pnpm build`.
2. `node apps\mctl\dist\bundle\index.js hub start`, then `… hub open`. The board says "No sessions".
3. In a second window, in an empty folder: `claude`. **A tile appears within about two seconds:** Claude, Terminal,
   the name of the folder, "Idle". The first session after a start of the hub says "Probably idle" for some seconds,
   until PowerShell has started.
4. Ask for something that needs a permission. **"Needs permission"** within two seconds, and "Answer in the
   terminal". Say yes: "Working", then "Idle".
5. `/clear`: the tile stays the same one.
6. Close the window. "Ended", and after five minutes the tile is gone.
7. Start `claude` again, and end it with `taskkill /F /PID <pid>`. "Ended".
8. Start a session in the desktop app and one in VS Code. Each gets one tile with its place. The desktop app shows
   "Starting" for some seconds first, and leaves no "Ended" tile behind.
9. Task Manager, Details: one `powershell.exe` whose command line has `-NoProfile -NonInteractive`. No window
   opened at any time. It was not there before the first session started.
10. `… hub stop`: that `powershell.exe` is gone. `… hub start` again, then end `node.exe` of the hub in Task Manager:
    the `powershell.exe` is gone within some seconds.
11. `… hub status` names the state folder. In `logs\hub.log` there: a line `start-times` with `ready`, and no folder
    name or title anywhere.
12. On the work machine, in Windows PowerShell: `$ExecutionContext.SessionState.LanguageMode`. With
    `ConstrainedLanguage`, expect every tile to say "Probably …", and tell the orchestrator. To run there without
    any PowerShell: `$env:M_CONTROL_START_TIMES = 'off'` before `hub start`.
13. Give a session a name with `/rename`. Does the tile show it as its title? This was never seen on Windows.
    Stop the hub while a session runs, and start it: its tile is back within about ten seconds, at the latest.
14. `… hub start --demo` and `… hub open --demo`: only made-up sessions.
15. `node scripts\measure-sessions.mjs`, and paste what it prints.
16. `… hub stop`.

## Risks / Trade-offs

In the order in which they could hurt the owner.

1. **Something of a session file gets out.** The folder holds credentials next to the files that are read, and a file
   has fields that look like one. → Only names of the pattern are opened; fields are picked; no error of a parse is
   passed on; a test plants a marked text in every value and key and looks for it in the board, the stream and the
   log. A verifier reads `claude-file.ts` line by line.
2. **A tile that looks calm and is wrong.** A file that a killed session left behind, and whose PID another program
   got, is shown as "Probably working" for as long as that program runs, whenever the start time of that program
   cannot be read: with the helper off or failed, on macOS, and **also with a healthy helper when the program belongs
   to another user or is elevated.** → Where the start time can be read, such a file is never shown. The tile says
   "Probably", and the log says when start times cannot be read at all. For the same reason, an ended session that
   was dismissed can come back as a new "Probably …" tile when its file stays and its PID is reused: files of dead
   processes are not opened (choice 12), so the model forgets them after ten reads. Also not told apart here: a
   session whose file comes from another PID space, such as a container that shares the config folder (`pidDomain` is
   not read). B-203.
3. **A hidden PowerShell that stays open all day can look wrong to a security product on a company machine.** → The
   command is plain and can be read in full, and only reads. It starts only when a session of Claude Code is there.
   `M_CONTROL_START_TIMES=off` turns it off, and step 12 comes before the installed version on the work machine gets
   this. Nobody here can say what such a product does.
4. **The helper is left behind, slows a stop, or opens a window.** → W1 to W5, and steps 9 and 10.
5. **The owner's own menu lights up.** `/config` that waits in a turn ends as `waiting` / `dialog open` right after
   `busy` (198 to 202), and B-201 takes that for a wait: "Probably needs an answer". → Known, and B-203's to decide.
6. **A test hub reads the real sessions of whoever runs the tests,** and a test of an empty board fails on a machine
   where Claude Code runs. → A throwaway home, and the variable is taken away in every sandbox (task 5.6).
7. **It runs all day.** → The counts of decision 9, and one measurement on the real machine.
8. **One version of Claude Code was recorded.** A new status word is "Status unknown", a new wait reason "Probably
   needs an answer", a new field is dropped. Nothing new can look calm.
9. **The Windows job of CI is close to its limit** (B-134). The new tests start PowerShell three or four times. → The
   commit says what they cost there, and they share one hub where they can.

## What the attack changed

A second model ran the design over the recordings, with the real `Sources`, and tried the helper's limits with made-up
programs. Its numbers are in the table of what was checked.

| Before | Now | Why |
|---|---|---|
| `dialog open` had `turn` `running` | `null` | The menu of an idle session became a wait at its second read |
| `shell` was "Working" | "Probably working" | A dev server would say "Working" all day |
| Any digits were a start time | On Windows only a FILETIME of 2000 to 2100 | Another format would empty the board without a fault |
| Every file was opened, up to 500 | Only files of live processes, regular and small | 25.8 ms against 1.6 ms with 500 stale files; a FIFO hangs; a link can lead to a `.key` |
| The helper started with the hub, was restarted for ever, and had no switch | It starts with the first session, gives up after five failures, and a variable turns it off | A hub without sessions starts nothing; a company laptop |
| One line for each PID, any order, ended after 2 s | The hub's own PID first, one batch at a time, in order; ended after 10 s | A late answer could be taken for a newer question; a busy hub is not a dead helper |
| Files of the first read were shown at once | They wait for the helper, at most 10 s | Stale files showed as tiles at every start |
| `powershell.exe` by its name, with the environment of the hub | By its full path, without `PSModulePath` | The working directory is searched first; `pwsh` 7 breaks the modules of 5.1 |
| A title for every name that is not `derived` | Only for `user` | A name can be made by a model from a prompt |
| No "Ended" for a session that only was `starting` or `unknown` | Only for `starting` | The owner decided five minutes |
| A time was any positive number | `null` out of range; each put in its own `try` | 9e15 failed the whole read |
| The use case removed what the sources did not give | Only what it put | The trial hub puts sessions too |
| `/clear` without a start time left an old tile | The old one ends | Two tiles until the process ended |

## Documents

- `AGENTS.md`: the rows of `packages/agents` and `apps/hub`. `packages/agents/AGENTS.md`: the new files, and that a
  reader exists. `apps/hub/AGENTS.md`: the use case, the helper, what the log may have, `--check`.
- `docs/ROADMAP.md` §3: the rows of `packages/agents` and `apps/hub`. `CONTRIBUTING.md` → "CI pipeline": the row
  `build-core`. `QUICKSTART.md`: real sessions show by themselves; `CLAUDE_CONFIG_DIR`; `M_CONTROL_START_TIMES`.
- `packages/agents/test/fixtures/golden/README.md`: the made-up recording. `REVIEW.md`: a line for a reader of an
  agent's files. `CHANGELOG.md`.
- The orchestrator: B-203 loses the helper and keeps the watcher; B-109 is an M; the choices above that B-203 or B-208
  may change.
