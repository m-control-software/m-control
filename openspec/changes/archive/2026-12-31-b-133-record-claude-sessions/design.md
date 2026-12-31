# Design

## The gist

- **One script, one file.** `node scripts/record-claude-sessions.mjs` guides the owner through 21 situations in two
  parts and writes one recording, a text file with one JSON object in each line
  ([the file](#1-the-file-of-a-recording)).
- **A list, not a filter.** Nothing is copied and then cleaned. For each field that the list names, the script makes a
  new value: a stand-in, a relative time, or a word that the list knows. Everything else never leaves the function
  that read it ([how each thing is replaced](#2-what-is-kept-what-is-replaced-what-is-never-read)).
- **Nothing about a session outside of the empty folder,** not even that it exists
  ([the rule](#3-only-the-sessions-of-the-empty-folder)).
- **The guide compares.** Each situation names the statuses that have to appear, and Enter says what was not seen
  ([how it is run](#4-how-it-is-run)).
- **Four proofs, and each is blind somewhere** ([who proves what](#6-who-proves-that-nothing-personal-is-left)).
- **Most facts about the files are assumptions for Windows** until the first recording
  ([what is known](#what-is-known-and-what-is-assumed)). A wrong one costs a line that says "not as expected", never a
  crash and never a value.
- **Nothing here was run on Windows** ([not checked](#not-checked)).

## Context

Read first: B-133, B-109, B-203 and O-16 in `BACKLOG.md`; `packages/agents/AGENTS.md`, `src/facts.ts` and
`test/situations.ts`; the archived design of B-201, decisions 5 and 6 and "What it cannot tell";
`tools/agents/agent-status/lib/claude-sessions.js` and `processes.js`; `docs/architecture/constraints.md` §3.

Words: the **registry** is the folder `sessions` in the folder of Claude Code, with a file `<pid>.json` for every
running session. The **log** of a session is the file `<session id>.jsonl` under `projects` there, which Claude Code
appends to. A **look** is one reading of the registry by the recorder. **`play`** is the empty folder that the
recorder makes, and a session is **ours** when it runs there.

### What is known, and what is assumed

- **Seen on Windows:** on the real machine, in the probes of B-024 and B-031.
- **Seen on Linux:** by the model that attacked the first draft, with the real Claude Code 2.1.358 in a throwaway
  home, a made-up key and a small local server in place of the service. Every "seen on Linux" below means: **seen on
  Linux, 2.1.358, with a made-up service.** It says nothing certain about Windows or about the real service.
- **Documented:** the public page of the agent view, read on 2026-12-31.

| About | Known | When Windows differs |
|---|---|---|
| A file `<pid>.json` for each live session | Seen on Windows and on Linux. On Linux it came only after the question whether the folder is trusted was answered; a `.key` file came 23 s before it | The guide starts its clock after that answer. After 60 s without a file it says so, and the recording has what the folder reported |
| The fields of a session file | Seen on Windows, as names: `sessionId`, `cwd`, `status`, `waitingFor`, `entrypoint`, `procStart`, `statusUpdatedAt`, `kind`, and a credential field. Seen on Linux, 22 names: those without the credential field, and `pid`, `startedAt`, `updatedAt`, `promptedAt`, `sessionSince`, `version`, `name`, `nameSource`, `nameSince`, `peerProtocol`, `peerFeatures`, `pidDomain`, `messagingSocketPath`, `asksForConvertedSkills` | A field that is not there costs nothing. One that is not on the list is dropped, and its name is asked about at the end |
| `status` | Documented: `busy`, `waiting`, `idle`. Seen on Linux: those, and **`shell`** while a command runs in the background and no turn does | Another word is `other-1` (question 3) |
| `waitingFor` | Documented: `permission prompt`, `input needed`, `sandbox request`, `worker request`, `dialog open`. Seen: the first two and the last | The same |
| `entrypoint`, `kind` | Seen: `cli`, `claude-vscode`, something that starts with `claude-desktop`; `interactive`. Documented: `background` | The same |
| `procStart` is the start of the process as a Windows FILETIME, as text | Seen on Windows, for three processes | A value that is no FILETIME between 2000 and 2100 becomes a stand-in that keeps only "the same or not" |
| A file is not whole while it is written | Seen on Linux: 1 of 109 looks found half a file, and the first version of each file had no `status` | The recorder writes what it saw: `missing`, `empty`, `not-json` |
| States that last very short | Seen on Linux: some lasted 5 to 70 ms | Read at once when the folder reports a change (decision 5) |
| What the end of a session leaves | Seen on Linux: a closed window removes the file, as a normal end does. A forced end leaves it, and the next start of Claude Code removes it | Both are situations |
| Two requests at once | Seen on Linux: `waiting`, 70 ms `busy`, `waiting`. The registry never shows two | Recorded as it is |
| A new chat in the same terminal | Seen on Linux: the same file, a new `sessionId`, `statusUpdatedAt` unchanged | Recorded as it is |
| A menu that is opened in a turn | Seen on Linux, twice: `busy` while the turn ran, then at once `waiting` with `dialog open` | [For B-203](#for-b-203-a-menu-that-is-opened-in-a-turn) |
| The kinds of lines in a log | Seen on Linux: 19 kinds, and 16 of them are none of `user`, `assistant`, `system`. About 110 names of fields at the top of a line. One kind of line held parts of the prompt and of the instructions of Claude Code | The list starts with these kinds and names. The recorder never goes into a value that it does not know |
| What Esc leaves in a log | Seen on Linux, three ends: while text comes, a line of the user with `[Request interrupted by user]`; before the first word, no such line; at a permission prompt or in a running command, `[Request interrupted by user for tool use]`. A deny with "No" leaves that last text too | Each is a situation. Another text is `other-1` |
| A helper (subagent) | Seen on Linux: it runs in the background and has a log of its own in a folder `subagents`. With a helper running, the log of the session already ends with `end_turn` while the registry says `busy`; a line has `pendingBackgroundAgentCount` | The recorder looks for the folder and for lines with `isSidechain`, and says which it found |
| A turn that fails | Seen on Linux, with the server answering as for a model that does not exist: a line with `isApiErrorMessage`, and the registry says `idle` | The real service may answer otherwise. Recorded as it is |
| Permissions that are allowed in the settings of the user | Seen on Linux: `--permission-mode default` then asks nothing. With `--setting-sources project` it asks | The guide starts sessions with both, and compares (decision 4) |

## Goals / Non-Goals

**Goals:** "Done when" of the item: the owner records every situation of the list in one go; the check fails on a
planted path, address and token; B-109 and B-203 can use the result.

**Non-Goals:** hooks; a reader of sessions, also the small one for tests (B-109); Linux and macOS as a place to
record; any change of the product or of a rule of B-201.

## Decisions

### 1. The file of a recording

One JSON object in each line, appended and written to the disk line by line. A made-up example, a permission that is
given:

```
{"recording":"claude-code-sessions","format":1,"os":"windows","everyMs":250,"part":"terminal","madeUp":[]}
{"at":0,"mark":"begin","situation":"permission-given","try":1}
{"at":412,"file":"P1.json","by":"folder","seen":"changed","fields":{"pid":"P1","sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","version":"2.1.0","status":"busy","statusUpdatedAt":398,"procStart":"-18400000"}}
{"at":420,"process":"P1","alive":true,"start":"-18400000"}
{"at":2950,"log":"S1","lines":[{"type":"assistant","stop_reason":"tool_use","content":["text","tool_use"],"tools":["Write"],"timestamp":2931}]}
{"at":3010,"file":"P1.json","by":"folder","seen":"changed","fields":{"pid":"P1","sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","version":"2.1.0","status":"waiting","waitingFor":"permission prompt","statusUpdatedAt":3002,"procStart":"-18400000"}}
{"at":8733,"file":"P1.json","by":"folder","seen":"changed","fields":{"pid":"P1","sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","version":"2.1.0","status":"busy","statusUpdatedAt":8725,"procStart":"-18400000"}}
{"at":10480,"log":"S1","lines":[{"type":"user","content":["tool_result"],"permissionDecision":"accept","permissionSource":"user_temporary","permissionScope":"once","timestamp":8730},{"type":"assistant","stop_reason":"end_turn","content":["text"],"timestamp":10391}]}
{"at":13100,"mark":"end","situation":"permission-given","try":1,"saw":["waiting","busy","idle"],"missed":[]}
{"end":true,"words":{},"names":["someNewField"],"dropped":{"file":["peerFeatures","peerProtocol","someNewField"],"log":["uuid","parentUuid"],"message":["usage"]},"droppedOther":0}
```

| Line | Field by field |
|---|---|
| The first | `format`: 1. `os`: `windows`, `linux` or `macos`. `everyMs`: how often it looked. `part`: which run (decision 4). `madeUp`: empty in a recording (decision 8) |
| `mark` | What the owner pressed: `begin`, `end`, `redo`, `skipped`, with the situation and which try it is. An `end` has the statuses that were seen and those that were expected and not seen |
| `file` | The name with the stand-in of the PID. `by`: what made the recorder look, the timer or the folder. `seen`: `appeared`, `changed`, `missing`, `empty`, `not-json`, `not-an-object`, `locked`, `too-long`. `fields`: every field of the list that the file has, in full each time |
| `folder` | What the folder itself reported about a file of ours: the kind of event, and the shape of the name (decision 2) |
| `process` | For a PID of ours: whether it is there, and its start time as the system says it. Written when either changes |
| `log` | The lines that were appended since the last look, each as its shape (decision 5). `S1/A1` is the log of a helper of the session |
| The last | Known only at the end, so it is a line of its own. `words`: what each `other-N` is, for those that the owner kept. `names`: the names of fields that are not on the list and that he kept. `dropped`: every name of a field that was dropped, for a session file, a line of a log and its `message`. `droppedOther`: how many names were not kept |

- **Only a change is written.** A look that finds a file as it was writes nothing. With `everyMs`, a reader of the
  recording knows what any reader would have seen at any moment, also one that looks every 2 s.
- **The lines are not in the order of `at`:** what was held back until a session was known to be ours (decision 3)
  comes later, with the time at which it happened. A reader sorts.
- **A recording without its last line** was cut off by a crash. The check refuses it: record again. `q` and Ctrl+C
  both end with the summary and the last line.

Not chosen: one JSON document for the whole recording (lost when the script is cut off); one file for each situation
(a session lives through several, and what happens between them is part of it); the words in the first line (they
are known at the end, and the file is only appended to).

### 2. What is kept, what is replaced, what is never read

| What | In the recording | So that a test still means something |
|---|---|---|
| A process number | `P1`, `P2`, in the order in which sessions of ours were seen | The same number is the same stand-in, in a name of a file and in a field. A `pid` in a file that differs from its name gets another stand-in |
| The id of a session, of a helper | `S1`, `A1` | A new chat in the same terminal is `S2` in the file of `P1` |
| The folder | `D1` is `play`, `D1/…` is anything below it | Nothing of a path is kept |
| A time in milliseconds, in a file or a log | Milliseconds since the start of the recording, negative when before | Every distance stays. The day and the hour are not in the file |
| A start time of a process | The distance to the start of the recording in units of 100 ns, as text, for the value in the file and for the one that the system gives | They are equal in the recording exactly when they were equal on the machine, and when they differ, by how much. A value of another format: `T1`, `T2`, the same for the same text |
| The version of Claude Code | As it is, when it is three numbers with dots | |
| A word of the list: a status, a reason for a wait, where it runs, a kind of line, a reason for a stop, a kind of content, a name of a tool of Claude Code, a mode of permissions, a kind of denial or of an error | As it is | |
| A word that is not on the list, in a field that holds such words | `other-1`. The word stays in memory, and the owner is asked at the end. It can be kept only when it is at most 60 characters of letters, digits, space and `_ . : < > [ ] -` | |
| Yes or no | As it is: `isSidechain`, `isMeta`, `isApiErrorMessage`, `isAbortedMidStream`, `toolDenialByPerson`, `interrupted`, and whether the model is the one that Claude Code names for its own lines | |
| A small count | As it is, from 0 to 1000: `pendingBackgroundAgentCount` | |
| Only that it is there | `interruptedMessageId` | |
| A value of another kind than the list expects | `{"wrongKind":"number"}` | The finding, without the value |
| **A field that is not on the list** | Dropped. Its name is kept for the last line | See below |
| **The text of a message,** the input and the result of a tool, a thought, a summary, a title, a branch, a model, a count of tokens | **Never in the output.** A text is looked at for one thing: whether it is short and in square brackets. Then it is a word, as above. The two texts of Esc are on the list | |
| **A `.key` file** | **Never opened.** For a session of ours, the folder reports its name, and the recording has `P1.<hash>.key` | B-109 has to skip them, and can test that |
| The names of the folders under `projects` | Read into memory to find the log of a session of ours, and never written | |

**Fields that must never join the list,** written next to it in the code, each with its reason: `pidDomain` (on Linux
it holds an id of the machine), `messagingSocketPath` (a path), `name` (made from the name of the folder), the
credential field, and `credential` in a line of a log.

**The name of a field that is not on the list.** A name is noted only at a place whose names Claude Code wrote into
its program: the top of a session file, the top of a line of a log, and `message` in it. The list starts with the
names that were seen on Linux, so only a new one is a question: it is kept when it looks like a name, a letter and
then at most 39 letters, digits or `_`, and when the owner says yes at the end. Any other one is counted.
**The recorder never goes into a value that it does not know,** so the keys of a map, which can be paths or names, are
not even read.

**The names in the folder of the registry** are written as a shape, and only when they begin with a PID of ours: the
digits are its stand-in; `json`, `key`, `tmp` and `lock` stay; every other run of letters and digits is `x`. So a
temporary file shows as `P1.x.key.tmp.x`.

**Which Claude Code.** `CLAUDE_CONFIG_DIR` when it is set, and `.claude` in the home folder otherwise. The path is
never written.

**What the script itself prints.** A path is printed with `~` for the home folder, as `~\m-control-recording\…`,
because the owner may copy his screen. Of an error only its code is printed, never its message or its stack: both
can hold a path, and a message of `JSON.parse` quotes what it read.

### 3. Only the sessions of the empty folder

**One rule: nothing about a session leaves memory before the recorder has read a `<pid>.json` of that PID whose `cwd`
is `play` or below it.** It holds for every kind of line.

- What the folder reports about a name with another PID, what a look finds in such a file, and whether that process
  is there, **stays in memory, at most 2,000 lines for one PID.** When the session turns out to be ours, the lines
  are written with the times at which they happened. When its `cwd` is another one, or at the end of the run, they
  are dropped. Seen on Linux: the `.key` file came 23 s before the `.json`, so the wait can be long.
- A name in the folder that begins with no PID is dropped: nobody can say whose it is.
- A stand-in `P2` is given only to a session of ours, so a number that is missing tells nothing.
- A log is read only when a session file of ours names its session.
- **How `cwd` is compared:** both paths resolved, links followed, and on Windows without regard to upper and lower
  case, because VS Code may write a small drive letter.
- **`play` is new and empty in each run:** `~\m-control-recording\play-1`, then `play-2`. A name that is there
  already, also as a link, is never used.

**One test:** the same made-up run, once alone and once with a second session in another folder that does everything
at the same time. The two recordings are the same, byte for byte.

### 4. How it is run

In a window of its own, in Windows PowerShell 5.1 or PowerShell 7, without administrator rights:

```
node scripts\record-claude-sessions.mjs                  the terminal part
node scripts\record-claude-sessions.mjs --part=apps      the desktop app and VS Code, after a break
node scripts\record-claude-sessions.mjs --part=short     nine situations, for B-109 alone
```

The script is one file that imports only what Node has. On a computer without the checkout, the one file is enough.

**How the recorder knows which situation is played: the owner presses Enter in its window** when he starts one and
when it is over. Not a word in the prompt: the recorder would have to read prompts. Not one run for each: a session
lives through several.

**The screen shows one situation at a time,** with the prompt to copy and the exact line to choose:

```
5 of 19 · A permission that you give
Needs: the session of step 1, waiting for you.
1. Press Enter here.
2. In the session, send:   Create a file named a.txt with the word test in it.
3. When it asks: wait 5 seconds. Then choose the first line, "Yes". Not "don't ask again".
4. When it has finished: press Enter here.
[Enter] start   [r] again   [s] skip   [q] stop and keep what is there
```

**Enter compares.** Each situation names the statuses that have to appear between its two marks. When one is
missing, the screen says, for example, "I saw no wait. Did it ask you? Press r to play it again, or Enter to keep it
as it is." Keeping is allowed, because Windows may differ from Linux, and then that is the finding; the mark has
`missed`. The recorder also takes the mode of permissions from the log, and says at once when a session is not in the
mode that asks.

**Sessions in a terminal are started as `claude --permission-mode default --setting-sources project`,** which the
screen shows to copy: seen on Linux, the settings of the user can allow a tool, and then nothing asks. The desktop app
and VS Code take no such options, so there the comparison is the only help. An answer such as "don't ask again" has
the same effect for the rest of the session, which is why the screen names the line to choose.

| # | Situation | Has to appear | Session |
|---|---|---|---|
| 1 | A new session. It asks whether the folder is trusted: choose "Yes", not the line that is selected | a file, `idle` | A |
| 2 | A turn to its end | `busy`, `idle` | A |
| 3 | Esc while the answer is coming | `busy`, `idle` | A |
| 4 | Esc at once, before the first word | `idle` | A |
| 5 | A permission that is given | `waiting`, `busy`, `idle` | A |
| 6 | A permission that is denied with "No" | `waiting`, `idle` | A |
| 7 | Esc at a permission prompt | `waiting`, `idle` | A |
| 8 | A question of the agent, and its answer | `waiting`, `idle` | A |
| 9 | Two requests at once: two commands in one message, answered one after the other | `waiting` twice, `idle` | A |
| 10 | A command that runs in the background, until it has ended | `shell`, `idle` | A |
| 11 | A helper that works. Press Enter when the helper is reported as finished, not when the agent first answers | `busy`, `idle` | A |
| 12 | A helper that asks for a permission. The same end | `waiting`, `idle` | A |
| 13 | A menu, opened while nothing runs, left for 5 s and closed | `waiting`, `idle` | A |
| 14 | A menu that is opened in a turn, left open until 5 s after the turn has ended, then closed | `busy`, `waiting`, `idle` | A |
| 15 | A new chat in the same terminal | a new session id | A |
| 16 | A normal end | the file and the process are gone | A |
| 17 | A turn that fails: a session started with a model that does not exist, one message, then a normal end | a file, `idle` | B |
| 18 | A session that works, and its window is closed with the mouse | the process is gone | C |
| 19 | A session that works, and is ended by force: the screen shows `taskkill /F /PID` with its number to copy. Wait 10 s, and start no other session before Enter | the process is gone | D |
| 20 | A session with a permission prompt, answered, and closed | `waiting`, the process is gone | The desktop app, in `play` |
| 21 | The same, with the prompt left open for 10 s | `waiting`, the process is gone | VS Code, in `play` |

- **Three parts.** The terminal part is 1 to 19: one session serves 16 situations, and three short ones follow. The
  part `apps` is 20 and 21, on the same day or another. The part `short` is 1, 2, 5, 9, 11, 12, 16, 18 and 19: what
  the table of B-201 has, so what B-109 needs.
- **The order is fixed,** because each situation leaves what the next one needs. `--only=<names>` plays some of them.
- **A mistake in the middle:** `r` writes the mark `redo` and starts the situation again. Nothing is removed: a test
  takes the last try of a situation that has an `end`. When session A is lost, the screen says how to start a new
  one and goes on.
- **Something that the computer does not have:** `s`. The summary names what was skipped.
- **Each run is one file,** `claude-code-sessions-1.jsonl`, then `-2`, next to the `play` folders: outside of every
  repository, with no date and no name of the machine in its name. A test can use several.
- **At the end, on the screen:** which situations were recorded and what each missed; each word and each name of a
  field that is not on the list, the longest on top, each with "Keep it? (y/n)"; and where the file is. What was seen
  on Linux is on the list already, so this is a handful and not the 19 kinds and 150 names that a run has.
- **What it leaves behind:** the folder `m-control-recording`, and the logs that Claude Code wrote for `play`. The
  summary says how to remove both. It changes no setting and installs nothing.

**How long.** Estimated, not tried on Windows; the attack played the terminal part on Linux and expects about an
hour. The terminal part: 45 to 60 minutes the first time. The part `apps`: about 15. The part `short`: about 20.
Each turn is a short made-up prompt, so it costs little of the plan.

**What can be left out, and what is then not known:**

| Without | Not known |
|---|---|
| 3, 4, 7 | What Esc leaves in a log on Windows. B-203 cannot tell "finished" from "stopped" there, and a turn that you stopped may show "Done, not read" |
| 6 | Whether a deny looks like Esc at a prompt in the log, as on Linux |
| 8 | What the registry says when the agent asks a question: `input needed` was seen once, on Linux |
| 9 | Whether Windows shows two requests as Linux does, one after the other |
| 10 | Whether `shell` exists on Windows. A reader that does not know it says "Status unknown" for a session with a command in the background |
| 11, 12 | How a helper and its request look. The table of B-201 has both rows, so B-109 needs them |
| 13 | Whether a menu moves the time of an idle session ("What it cannot tell" of B-201) |
| 14 | Whether your own menu after a turn lights up as "Probably needs an answer" on Windows too. B-203 decides its rule on Linux alone |
| 15 | Whether a new chat keeps the file and the time, as on Linux |
| 17 | What a failed turn leaves with the real service. "Failed" stays a guess |
| 18, 19 | Which end leaves the file behind on Windows. The table of B-201 has both rows |
| 20, 21 | Everything about the desktop app and VS Code but that they are in the registry. B-203 is not done without a permission prompt in VS Code |

### 5. How often it looks, and what it looks at

- **The registry: every 250 ms, and at once when the folder reports a change.** Seen on Linux: some states lasted 5
  to 70 ms, and a timer alone would miss most of them. The timer stays, because a folder may report nothing on some
  disks. Each event of the folder about a file of ours is written, and the file is read right after it.
- **One file is read at a time,** as `packages/agents/AGENTS.md` asks of a reader. A file of the registry of more than
  64 KB is `"seen":"too-long"` and is not parsed.
- **The log: its size, at every look.** When it grew, the new part is read, at most 4 MB at once, and each whole line
  becomes its shape. A line that is longer is `{"tooLong":true}`. A recording stops taking lines of logs at 5,000,
  and says so.
- **The processes: once a second, and when a file changed.** Whether a PID is there, from Node. Its start time from
  one PowerShell that the recorder starts once and keeps open, since a start takes 3.5 to 5.4 s on the work machine:
  a small script given as `-Command`, which reads a PID from its input and answers with
  `StartTime.ToFileTimeUtc()`, in `powershell.exe`, which every Windows has. No file of a script, so no execution
  policy is in the way. The guide begins when the helper has answered once. Without it, or on Linux, `start` is
  `null`.

**What a line of a log gives,** without a text: `type`; `subtype`; `stop_reason` of the message; the kinds of its
content; the names of the tools, when they are tools of Claude Code; `permissionMode`; `permissionDecision`,
`toolDenialKind`, `toolDenialByPerson`; `apiErrorType`; `isSidechain`, `isMeta`, `isApiErrorMessage`,
`isAbortedMidStream`; `pendingBackgroundAgentCount`; whether `interruptedMessageId` is there; whether the model is
the one of Claude Code's own lines; `interrupted` of the result of a tool; whether its one text is a short one in
square brackets, and then which word it is; its time. The names from `permissionDecision` on were seen on Linux.
B-203 then reads off what the last lines are when the registry says `idle` after a turn that ended by itself (2, 5,
8), after each Esc (3, 4, 7), after a deny (6), after a failure (17), and while a helper still runs (11).

**Recorded once, for both.** B-109 needs the fields of the session files, the processes and their start times, the
`.key` names, and the situations of the part `short`. B-203 needs on top the events of the folder, the lines of the
logs, and the other situations. Neither needs a run of its own.

### 6. Who proves that nothing personal is left

| Who | What it proves | What it cannot see |
|---|---|---|
| **The recorder, by how it is built** | No value reaches the output but through one function for each kind of the list. Tests: files and logs in which every value **and every key** holds a marked text, and the output has none; the test of decision 3; no `.key` file is opened; nothing that it prints holds what it read or a home folder | A fault in the list itself: a field that is kept as a word and holds something else in a new version. Such a value is not on the list of words, so it is `other-1`, and the owner sees it. What the shape of a recording tells: how fast the owner answered, which version he has |
| **`pnpm leaks`, in `verify`** | In a recording, field by field, what its value may be. In every tracked file, the patterns below | Whether a word of the list is harmless: the list is in the repository, and a change of it is reviewed. In the other files: a name of a person, a client, a project or a machine that looks like any word, and a path without a user's folder in it, such as `D:\work\<client>`. Names and addresses in the data of a commit, which is no file |
| **A second reader** that did not write the recorder, before the commit (question 2) | That the file is what the design says, with eyes that did not make the list: the last line first, with every word and name that the owner kept | What is personal to the owner and looks harmless: it does not know his clients and projects |
| **The owner,** before he hands it over | That no word and no name on his screen is his | A leak that does not look like one to him, such as the shape of a token. The check has that |

**`pnpm leaks`.** A new step of `verify`, next to `raw-values`.

- **In a recording** (a `.jsonl` under `test/fixtures/golden/` whose first line has `recording`), **each field has its
  rule:**
  - a stand-in only where one belongs, and of its shape: `P` and a number for a PID, and so on;
  - a number only in a field that the rule names, and within a range: a time within one day of the start, a count
    from 0 to 1000. So a real PID or a real time fails;
  - a word of the list, or `other-N`, in the fields for words. What `words` says of an `other-N` has to be of the
    shape of decision 2;
  - a name in `dropped` has to be on the list of names, or in `names` of the same file, which the owner and the
    second reader have seen;
  - no field that the rule does not name, and a last line.
- **In every tracked text file** (not pictures and fonts, not `pnpm-lock.yaml`):
  - a path with a user's folder: `<drive>:\Users\<name>`, also with two backslashes as JSON writes it, `/home/<name>`,
    `/Users/<name>`, and `<drive>--Users-<name>-`, which is how Claude Code names its folders under `projects`;
    unless the name is a placeholder: `you`, `user`, `someone`, `Public`, `node`, `runner`, one letter, or something
    in `<>`, `{}`, `%…%` or `$…`;
  - a mail address, also with `%40`, when the last part of its domain has only letters. Not `git@`, not `noreply@`,
    not a domain for examples (`example.com`, `.example`, `.test`, `.invalid`). So `package@1.2.3` and a name before
    an IP address are no findings;
  - the shapes of tokens: the prefixes of keys of Anthropic, OpenAI, GitHub, GitLab, npm, Slack, AWS and Google, a
    JWT, a private key, and `Bearer` or `Basic` with 20 or more characters behind it.
- **In files under a folder `fixtures`** also an IPv4 address that is not for documentation or the machine itself, and
  a path `\\<machine>\<share>`. Not everywhere: a version such as `12.6.0.0` looks like an address.
- **An exception** is one line in the rules: the file, the exact text and the reason.
- **Tried on the repository twice,** with throwaway code, by the author and by the attack: about 750 files, 0.24 s
  and 0.5 s, 13 and 14 findings, all of them harmless. With the placeholders above, two exceptions are left: the
  address in the licence of a font, in four files, and one address made up for a test of web addresses.
- **Its own test** plants a path, an address and a token in a throwaway folder and expects each to fail, with the
  file and the line. It has to build them from parts, or it would fail the check itself.
- **Cost:** about one second in each run of `verify`. **It prevents:** a personal path, an address or a token in a
  commit, and a recording with a value that no rule allows.
- GitHub scans a public repository for tokens too. That comes after the push, so it does not replace this.

### 7. Hooks: not in this recording

A hook gets the prompt, the folder and the input of a tool, so it needs a second list and a second review; to record
one, something has to install hooks into the settings of the owner, which is what B-202 builds, with its backup; and
what B-202 has to learn from a recording is decided in its proposal. A recording has marks and times, so lines of
hooks can stand next to them later. On the work machine the policy blocks hooks, and that fact needs no recording.

### 8. What cannot be recorded, and what a test does then

| What | Why not | What a test does |
|---|---|---|
| A reused PID | Windows decides when a number comes again | B-109 makes one from a recording. Such a file is named `….made-up.jsonl`, and `madeUp` in its first line says what was changed. The check refuses a file that has one of the two without the other; that rule is in this item |
| A dialog that stops a turn (B-031 saw it, when the auto mode could not run its check) | Nobody can make it happen | B-203 says in its proposal that the real one was never recorded |
| A failure of the service itself, a limit of the plan | Not on demand | Situation 17 is the one failure that can be made |
| Two requests that the registry shows as two | Seen on Linux: it never does | The table of B-201 has two requests only for a source that can count them |
| A machine that slept, a clock that was set back | Not worth a recording | Stays a test of the model with a made-up clock, as in B-201 |
| Approving a plan, and resuming an old session | Not in the list of the item | A second file, when B-203 asks for them |

## For B-203: a menu that is opened in a turn

Not solved here. The facts: seen on Linux, 2.1.358, with a made-up service, twice: with `/config` opened while a turn
ran, the session file said `busy` for as long as the turn ran, and when the turn ended it went straight to `waiting`
with `dialog open`. The model of B-201 (decision 2 of its design, and the item B-203) takes a dialog right after
`busy` for a wait that stopped the turn, and shows "Probably needs an answer", lit. So the owner's own menu would
light up after every turn that ends while it is open. B-031 saw the other case on Windows: a dialog that did stop a
turn. The registry alone may not tell the two apart. What might: in the case that was seen, the log has the end of
the turn before the dialog shows. That is a guess, and situation 14 records it on Windows.

## What the building changed

The script was tried with the real Claude Code 2.1.358 on Linux and a made-up service, all 19 situations of the terminal,
while a second session worked in another folder. Where a text above says otherwise, this is what was built.

| What | Above | Built | Why |
|---|---|---|---|
| A step in which something was not seen | Enter keeps it | Enter looks again, `k` keeps it | Enter pressed too early is the mistake that happens most, and a second Enter must not cost the step |
| `idle` | It has to appear | It has to appear, and be the last one | Enter can come while the next answer already runs |
| `q` and Ctrl+C | They end the run | They ask once. A second Ctrl+C ends it | Ctrl+C is also what people press to copy |
| Situation 17 | A file, `idle` | A file, an error in the log, the process is gone | Without the error, nothing says that the turn failed |
| `permissionDecision` in a log | A word | An object. Three words of it are kept: `permissionDecision`, `permissionSource`, `permissionScope` | Seen on Linux |
| The names of tools | Of Claude Code only | `mcp` stands for every tool of a server that the user added | Such a name has the name of the server in it |
| What is held for a PID that is not known yet | Lines | Functions that would make the lines. They hold raw values, in memory only | A line needs stand-ins, and one for a session elsewhere would leave a number out |
| A process whose session is not known yet | What it does is held | It is not asked about. When it is gone, what is held about its PID is dropped | The number can come again, for a session of ours |
| A PID of ours whose process is gone or was replaced | Ours to the end of the run | Nobody's from the moment when that is seen. One last look at that moment writes that the file went away with it, and the last lines of its logs; none after a replacement. Only a whole session file with our `cwd` makes the PID ours again | A session elsewhere can get the number at once. The next Claude Code removes the file of a forced end, wherever it starts. When its file goes away first, what comes next under the number is held until a whole file says where it is. **Lost:** when the file of a forced end goes away, and what the folder tells after the file of ours is gone, such as the end of its `.key` file. **What is left:** after a forced end the file stays, and the script looks at the process every 250 ms. A Claude Code elsewhere that gets the same number within that time can still be written until its file is whole: the shapes of names, that a file is `not-json`, or a whole file that has no `cwd`. When nobody saw the number free, only its start time tells the two apart, which Windows is asked for once a second |
| A session that leaves `play` or comes into it | Only its session file was thought of | Its logs are read only while it is there. A log that is older than its stay is read from its end on. The stay begins with the program (`startedAt`, or `procStart` when it is a FILETIME), or when a session that was seen elsewhere comes. `{"log":"S1","fromEnd":true}` says that lines are missing before, and the screen says it too. Where the disk has no time of birth, the first time in the log counts. When nothing tells, it is read from its end | What it did elsewhere is not ours. **Lost:** the lines between the last look and the moment when it left, and what an old chat that is opened again had before |
| Links in a `cwd` | Always followed | Only when a part of the path has the name of `play` | The folder of another session can be on a drive of the network that is slow |
| Who checks a line | `pnpm leaks`, in the repository | The script too, before it writes each line, and once more for the whole file. One set of rules | A fault in a function that makes values then costs a line that says `refused`, and no value |
| A word with a name of the user or the computer, or the shape of a token in it | The owner is asked | Never kept, and he is not asked | One question less that can be answered wrongly |
| The disk | Each line is forced to it | Written at once, forced at the end | Forcing takes as long as some states last. Only a power cut can lose a line |
| `pnpm leaks` | Files that git has | Also those that it would add, text in UTF-16, the names of all files and the targets of links | It says so before the commit. Windows PowerShell 5.1 writes UTF-16, and Claude Code names its folders after paths |
| A `.jsonl` with the golden fixtures | A recording when its first line says so | Always, or named in an exception | One that lost its first line would pass with every value in it |
| Exceptions | Two | The same two texts, in five files | |

**The time of birth on NTFS.** Windows gives a new file the time of birth of one with the same name that was removed or
renamed at most 15 seconds before. The name of a log is the id of its session, so the old one was the log of the same
session, and its time is the right one. A log that is replaced by a rename keeps the time too. On a folder of the network
the clock is the one of the server: when that is more than 100 ms behind, a new log counts as an old one, and `fromEnd` says so.

## What the attack changed

The attack is a comment in the pull request. All of its "must" and "should" points are taken.

| What | Before | Now |
|---|---|---|
| Other sessions | Every event of the folder was written, so each change of a session elsewhere was a line | Decision 3: one rule, one test |
| The check of a recording | "A stand-in, a number or a word": it refused `dropped` and let a real PID pass | A rule for each field, with ranges; `names` |
| The situations | 15 | 21: three ends of Esc, a menu in a turn, a command in the background, a failed turn, an end by force |
| The guide | Marks only | It compares at Enter, starts sessions so that they ask, and says which line to choose |
| The step of the trust question | The guide gave up after 30 s | The clock starts after the answer |
| The log | Six kinds of fields | Also the fields that say how a turn ended, a request was answered and whether a helper runs |
| The limit of a word | 40 | 60: the longer text of Esc has 42 |
| What is known at the end | In the first line | A last line |
| The summary | "Every different text, some dozens" | Only what is new, the longest on top; the list starts with what was seen on Linux |
| What the script prints | Paths in full | `~` for the home folder, codes of errors only |
| The patterns | As first written | Paths as JSON writes them, the names of project folders, `%40`, more keys; fewer false alarms |
| The size | S, with a reader for tests | M; the reader and the reused PID are B-109's |

## Risks / Trade-offs

- **The guide is long, and the owner does it once.** → It compares and says what is missing, a situation can be
  played again, a part can be another day, and the table says what each one is worth.
- **The list is a guess about files that nobody documents.** → Whatever is not on it is dropped and named, so the first
  recording shows what is missing, and a second run of some situations is cheap.
- **The owner approves a word at the end that he should not.** → A word can be at most 60 characters of a small set,
  the check knows the shapes of tokens, the last line is what the second reader reads first, and the commit is made by
  that reader.
- **What is held back for a session that turns out to be another's is in memory for the whole run.** → At most 2,000
  lines for one PID, of stand-ins and words, never a raw value.
- **The helper for start times was never run on Windows PowerShell 5.1.** → Its test runs in CI on Windows, in both
  PowerShells. If it fails on the machine, the recording has no start times and says so.
- **The recording is of one version of Claude Code.** → The version is in every session file, and a reader that meets
  another one says "unknown" where the file differs, as B-031 does.
- **A check over every file can stop a pull request for nothing.** → Tried twice on all files; an exception is one
  line with its reason.

## Not checked

- **Nothing was run on Windows:** not the helper process, not the events of the folder, not closing a window, not the
  keys of the guide in either PowerShell, not the drive letter that VS Code writes.
- **The desktop app and VS Code,** on any system.
- **The real service.** Everything "seen on Linux" had a small server in its place, which chose the tools itself. So
  the prompts for two requests, a question and a helper, and what a model that does not exist leaves, are a first try.
- **No file under a real folder of Claude Code was read,** by the author or by the attack. The author printed the
  names of keys and the kinds of lines of the attack's throwaway home, and nothing else.
- **The times in decision 4** are estimates.
- **The patterns of the check** were tried as throwaway code that is not on the branch, in their first wording. The
  corrected ones were not run.

## Open Questions

- The exact prompts of the guide were tried with a made-up service that knows them. The first run with the real one
  (O-16) corrects them.
