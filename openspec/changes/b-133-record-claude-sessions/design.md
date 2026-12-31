# Design

## The gist

- **One script, one file.** `node scripts/record-claude-sessions.mjs` guides the owner through 15 situations and
  writes one recording, a text file with one JSON object in each line ([the file](#1-the-file-of-a-recording)).
- **A list, not a filter.** Nothing is copied and then cleaned. For each field that the list names, the script makes a
  new value: a stand-in, a relative time, or a word that the list knows. Everything else never leaves the function
  that read it ([how each thing is replaced](#2-what-is-kept-what-is-replaced-what-is-never-read)).
- **Only sessions of one empty folder** that the script makes itself are followed. Other sessions on the machine are
  neither written nor counted.
- **Four proofs, and each is blind somewhere** ([who proves what](#5-who-proves-that-nothing-personal-is-left)): the
  script by how it is built, `pnpm leaks`, a second reader, and the owner, who gets every different text of the
  recording on one screen.
- **Almost every fact about the files is an assumption** until the first recording
  ([what is known](#what-is-known-and-what-is-assumed)). A wrong one costs a line that says "not as expected", never a
  crash and never a value.
- **Nothing here was run on Windows,** and no file of Claude Code was read for it
  ([not checked](#not-checked)).

## Context

Read first: B-133, B-109, B-203 and O-16 in `BACKLOG.md`; `packages/agents/AGENTS.md`, `src/facts.ts` and
`test/situations.ts`; the archived design of B-201, decisions 5 and 6 and "What it cannot tell";
`tools/agents/agent-status/lib/claude-sessions.js` and `processes.js`; `docs/architecture/constraints.md` §3.

Words: the **registry** is the folder `sessions` in the folder of Claude Code, with a file `<pid>.json` for every
running session. The **log** of a session is the file `<session id>.jsonl` under `projects` there, which Claude Code
appends to. A **look** is one reading of the registry by the recorder.

### What is known, and what is assumed

**Seen** means: on the real machine, in the probes of B-024 and B-031. **Documented** means the public page of the
agent view, read on 2026-12-31. Everything else is an assumption, and the column says what the recorder does when it
is wrong.

| About | Known | Assumed | When the assumption is wrong |
|---|---|---|---|
| A file `<pid>.json` for each live session, on Windows | Seen | That it is so in the version of the day of the recording | After 30 s without one, the guide says so and stops. The recording then holds the shapes of the names in the folder, which is the finding |
| Its fields `sessionId`, `cwd`, `status`, `waitingFor`, `entrypoint`, `procStart`, `statusUpdatedAt`, `kind`, and a credential field | Seen, as names | That there are no others. `procStartFt`, `pid`, `startedAt`, `updatedAt`, `name` and `version` are on the list as guesses | A field that is not there costs nothing. One that is not on the list is dropped and its name is noted |
| `status`: `busy`, `waiting`, `idle`. `waitingFor`: `permission prompt`, `input needed`, `sandbox request`, `worker request`, `dialog open`. `kind`: `interactive`, `background` | Documented, for `claude agents --json`. Seen in a file: the three statuses, `permission prompt`, `dialog open` | That a file has the same words | Another word is `other-1`, and the owner is asked at the end (question 3) |
| `entrypoint`: `cli`, `claude-vscode`, something that starts with `claude-desktop` | Seen | The exact word of the desktop app | The same |
| `procStart` is the start of the process as a Windows FILETIME, as text | Seen, for three processes | That it is so for VS Code and the desktop app | A value that is no FILETIME between 2000 and 2100 becomes a stand-in that keeps only "the same or not" |
| Whether Claude Code removes or empties the file while it writes it | Not known | Nothing | The recorder writes what it saw: `missing`, `empty`, `not-json`, and what the folder reported |
| The log: where it is, and that a line has `type`, and for some `subtype`, `message.stop_reason`, `message.content[].type`, `isSidechain`, `isApiErrorMessage` | Public write-ups by others, of versions of 2025; `agent-status` reads `type` and `stop_reason` today, tested with invented lines | All of it | A log that is not found is one line `"log":"not found"`. A line of another shape is its `type` and the names of its fields |
| What Esc leaves in a log | Not known. From memory of the author, not seen: a line of the user whose text is `[Request interrupted by user]`, and `interrupted` in the result of a tool | All of it | The recorder knows no such text as a fact. It notes a short text in square brackets as "a word that it does not know", and the owner decides (decision 2) |
| The log of a subagent | Not known. Write-ups: lines with `isSidechain`, or a file of its own in a folder `subagents` next to the log | All of it | The recorder looks for both and says which it found, or neither |
| A session in the cloud | Seen on the machine of this proposal, Claude Code 2.1.358 on Linux: the registry holds one `.key` file and no `<pid>.json`, and the only line of the only log has the type `pr-link`, which no write-up names | That Windows differs | Nothing of the cloud is used. It shows that a kind of line that nobody knows is normal |

The public page also names `jobs/<id>/state.json` and `daemon/roster.json` for sessions in the background, and calls
them no stable interface. The recorder opens neither. The first line of a recording says whether the two folders are
there, so B-203 knows whether there is a second place to study.

## Goals / Non-Goals

**Goals:** "Done when" of the item: the owner records every situation of the list in one go; the check fails on a
planted path, address and token; B-109 and B-203 can use the result.

**Non-Goals:** hooks; a reader of sessions; Linux and macOS as a place to record; any change of the product.

## Decisions

### 1. The file of a recording

One JSON object in each line, appended and written to the disk line by line, so a recording that was cut off is valid
up to its last line. A made-up example, a permission that is given:

```
{"recording":"claude-code-sessions","format":1,"claudeCode":"2.1.0","os":"windows","everyMs":250,"words":[],"madeUp":[],"alsoThere":{"jobs":false,"daemon":false}}
{"at":0,"mark":"begin","situation":"permission-given","try":1}
{"at":412,"file":"P1.json","by":"watch","seen":"changed","fields":{"sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","status":"busy","statusUpdatedAt":398,"procStart":"-18400000"},"dropped":["peerToken:string"]}
{"at":420,"process":"P1","alive":true,"start":"-18400000"}
{"at":2950,"log":"S1","lines":[{"type":"assistant","stop_reason":"tool_use","content":["text","tool_use"],"tools":["Write"],"timestamp":2931}]}
{"at":3010,"file":"P1.json","by":"watch","seen":"changed","fields":{"sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","status":"waiting","waitingFor":"permission prompt","statusUpdatedAt":3002,"procStart":"-18400000"},"dropped":["peerToken:string"]}
{"at":8733,"file":"P1.json","by":"watch","seen":"changed","fields":{"sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","status":"busy","statusUpdatedAt":8725,"procStart":"-18400000"},"dropped":["peerToken:string"]}
{"at":10480,"log":"S1","lines":[{"type":"user","content":["tool_result"],"timestamp":8730},{"type":"assistant","stop_reason":"end_turn","content":["text"],"timestamp":10391}]}
{"at":10502,"file":"P1.json","by":"timer","seen":"changed","fields":{"sessionId":"S1","cwd":"D1","entrypoint":"cli","kind":"interactive","status":"idle","statusUpdatedAt":10466,"procStart":"-18400000"},"dropped":["peerToken:string"]}
{"at":13100,"mark":"end","situation":"permission-given","try":1}
```

| Line | Field by field |
|---|---|
| The first | `format`: 1. `claudeCode`: the version, kept only when it is three numbers with dots. `os`: `windows`, `linux` or `macos`. `everyMs`: how often it looked. `words`: the words that the owner kept at the end (question 3). `madeUp`: empty in a recording (decision 7). `alsoThere`: see above |
| `mark` | What the owner pressed: `begin`, `end`, `redo`, `skipped`, with the situation and which try it is |
| `file` | The name with the stand-in of the PID. `by`: what made the recorder look, the timer or the folder. `seen`: `appeared`, `changed`, `missing`, `empty`, `not-json`, `not-an-object`, `locked`. `fields`: every field of the list that the file has, in full each time. `dropped`: the names of the other fields, each with the kind of its value |
| `folder` | What the folder itself reported: the kind of event, and the shape of the name (decision 2) |
| `process` | For a followed PID: whether it is there, and its start time as the system says it. Written when either changes |
| `log` | The lines that were appended since the last look, each as its shape (decision 2). `S1/A1` is the log of a helper of the session |

**Only a change is written.** A look that finds a file as it was writes nothing. With `everyMs`, a reader of the
recording knows what any reader would have seen at any moment, also one that looks every 2 s.

Not chosen: one JSON document for the whole recording (lost when the script is cut off); one file for each situation
(a session lives through several situations, and what happens between them is part of it).

### 2. What is kept, what is replaced, what is never read

| What | In the recording | So that a test still means something |
|---|---|---|
| A process number | `P1`, `P2`, in the order in which they were seen | The same number is the same stand-in, in a name of a file and in a field. A `pid` in a file that differs from its name gets another stand-in, and that shows |
| The id of a session, of a helper | `S1`, `A1` | A new chat in the same terminal is `S2` in the file of `P1` |
| A folder | `D1` is the folder of the recording, and `D2` and on are others | Nothing of a path is kept, not its depth and not its last part |
| A name of a session | `N1` | |
| A time in milliseconds, in a file or a log | Milliseconds since the start of the recording, negative when before | Every distance stays. The day and the hour are not in the file |
| A start time of a process | The distance to the start of the recording in units of 100 ns, as text, for the value in the file and for the one that the system gives | They are equal in the recording exactly when they were equal on the machine, and when they differ, by how much. A value of another format: `T1`, `T2`, the same for the same text |
| A word of the list: a status, a reason for a wait, where it runs, a kind of line, a reason for a stop, a kind of content, a name of a tool of Claude Code | As it is | |
| A word that is not on the list, in a field that holds such words | `other-1`. The word stays in memory, and the owner is asked at the end. Kept only when it is at most 40 characters of letters, digits, space and `_ . : < > [ ] -` | |
| Yes or no (`isSidechain`, `isApiErrorMessage`, `interrupted`, whether the model is the one that Claude Code names for its own lines) | As it is | |
| A value of another kind than the list expects | `{"wrongKind":"number"}` | The finding, without the value |
| **A field that is not on the list** | Dropped. Its name goes into `dropped` | See below |
| **The text of a message,** the input and the result of a tool, a thought, a summary, a title, a branch, a model, a count of tokens | **Never in the output.** A text is looked at for one thing: whether it is short and in square brackets. Then it is "a word that is not on the list", as above | |
| **A `.key` file** | **Never opened.** The folder reports its name, and the recording has `P1.<hash>.key` | B-109 has to skip them, and can test that |
| The names of the folders under `projects` | Read into memory to find the log of a followed session, and never written | |

**The name of a field that nobody knows yet.** A name is noted only at a place whose names Claude Code wrote into its
program: the top of a session file, the top of a line of a log, and `message` in it. There the name is kept when it
looks like one, a letter and then at most 39 letters, digits or `_`. Any other name there is counted
(`"droppedOther":2`). **The recorder never goes into a value that it does not know,** so the keys of a map, which can
be paths or names, are not even read: the name of the field is all that is left of it. A name that looks like one can
still be personal in theory, so the names are on the screen of the owner at the end, and the second reader gets them
as a list.

**The names in the folder of the registry** are written as a shape: digits are the stand-in of the PID when the name
begins with one, and `N` otherwise; `json`, `key`, `tmp` and `lock` stay; every other run of letters and digits is
`x`. So a temporary file next to `<pid>.json` shows as `P1.json.x` or `P1.json.tmp`.

**The folder of the recording.** The recorder makes `m-control-recording` in the home folder, with an empty folder
`play` in it, and follows a session only when its `cwd` is `play` or below it. A file whose `cwd` cannot be read is
followed only when its PID was followed before. The recording is written next to `play`, as
`claude-code-sessions-1.jsonl`: outside of every repository, and with no date and no name of the machine in its name.

**Which Claude Code.** `CLAUDE_CONFIG_DIR` when it is set, and `.claude` in the home folder otherwise. The path is
never written.

### 3. How it is run

One command, in a window of its own, in Windows PowerShell 5.1 or PowerShell 7, without administrator rights:

```
node scripts\record-claude-sessions.mjs
```

The script is one file that imports only what Node has. On a computer without the checkout, the one file is enough.

**How the recorder knows which situation is played: the owner presses Enter in its window** when he starts one and
when it is over. Not a word in the prompt: the recorder would have to read prompts. Not one run for each: a session
lives through several, and each start costs the seconds that PowerShell needs.

The screen shows one situation at a time: what has to be open before, what to type, with a prompt to copy, what to
wait for, and the keys. For example:

```
4 of 15 · A permission that you give
Needs: the session of step 1, waiting for you.
1. Press Enter here.
2. In the session, send:   Create a file named a.txt with the word test in it.
3. When it asks for permission: wait 5 seconds, then allow it once.
4. When it has finished: press Enter here.
[Enter] start   [r] again   [s] skip   [q] stop and keep what is there
```

| # | Situation | Where |
|---|---|---|
| 1 | A new session, started as `claude --permission-mode default`. If it asks whether the folder is trusted: wait 5 s, then yes | Terminal |
| 2 | A turn to its end | |
| 3 | Esc in a turn | |
| 4 | A permission that is given | |
| 5 | A permission that is denied | |
| 6 | A question of the agent, and its answer | |
| 7 | Two requests at once: two commands in one message, answered one after the other | |
| 8 | A subagent that works | |
| 9 | A subagent that asks for a permission | |
| 10 | A menu, opened, left for 5 s and closed | |
| 11 | A new chat in the same terminal | |
| 12 | A normal end | |
| 13 | A second session that works, and its window is closed with the mouse | A second terminal |
| 14 | A session with a permission prompt, answered, and closed | The desktop app, in `play` |
| 15 | The same, with the prompt left open for 10 s | VS Code, in `play` |

- **The order is fixed,** because each situation leaves what the next one needs. `--only=<names>` plays some of them,
  for a second file.
- **A mistake in the middle:** `r` writes the mark `redo` and starts the situation again. Nothing is removed: a test
  takes the last try of a situation that has an `end`. The recorder goes on looking all the time, also between two
  situations.
- **Something that the computer does not have:** `s`. The summary names what was skipped.
- **Stopped, or cut off:** the file is valid up to its last line. The next run writes a new file,
  `claude-code-sessions-2.jsonl`, and a test can use several.
- **At the end, a summary on the screen:** which situations were recorded; each word that the list does not know, with
  the question whether to keep it; then **every different text of the whole recording,** which is some dozens,
  because a recording is made of stand-ins, numbers and words; and where the file is. That list is what the owner
  reads before he hands the file over.
- **How long:** about 30 minutes for the terminal and 10 for the desktop app and VS Code. Estimated, not tried. Each
  turn is a short made-up prompt, so it costs little of the plan.
- **What it leaves behind:** the folder `m-control-recording`, and the logs that Claude Code wrote for `play`. The
  summary says how to remove both. It changes no setting and installs nothing.

### 4. How often it looks, and what it looks at

- **The registry: every 250 ms, and at once when the folder reports a change.** A reader of the hub will look every
  2 s; the recorder has to see what such a reader misses, such as a menu that is open for a second. Whether Claude
  Code removes or empties a file while it writes it is not known, and a timer alone would see that only by luck: so
  each event of the folder is written (`"folder"`), and the file is read right after it. A file that was replaced
  shows in the events also when every look found it whole.
- **One file is read at a time,** as `packages/agents/AGENTS.md` asks of a reader. A file of the registry is small; one
  of more than 64 KB is `"seen":"too-long"` and is not parsed.
- **The log: its size, at every look.** When it grew, the new part is read, at most 4 MB at once, and each whole line
  becomes its shape. A line that is longer is `{"tooLong":true}`. So the recording has every line of the log with the
  time at which it was there, and "the end of the log" at any moment follows from it. A recording stops taking lines
  of logs at 5,000, and says so.
- **The processes: once a second, and when a file changed.** Whether a followed PID is there, from Node. Its start
  time from one PowerShell that the recorder starts once and keeps open, since a start takes 3.5 to 5.4 s on the work
  machine: a small script given as `-Command`, which reads a PID from its input and answers with
  `StartTime.ToFileTimeUtc()`, in `powershell.exe`, which every Windows has. No file of a script, so no execution
  policy is in the way. The guide begins when the helper has answered once. Without it, or on Linux, `start` is
  `null`.
- **The version:** from the lines of the log, and from `claude --version` when that answers.

**What the end of a log gives for "finished" and for Esc,** without a text. For each line: `type`; `subtype`;
`stop_reason` of the message; the kinds of its content (`text`, `tool_use`, `tool_result`, `thinking`); the names of
the tools, when they are tools of Claude Code; `isSidechain`, `isMeta`, `isApiErrorMessage`; whether the model is the
one of Claude Code's own lines; `interrupted` of the result of a tool; whether its one text is a short one in square
brackets, and then which word of the list it is; its time; and the names of the fields that were dropped. B-203 then
reads off: what the last lines are when the registry says `idle` after a turn that ended by itself (situations 2, 4,
6), after Esc (3) and after a deny (5).

**Recorded once, for both:** all of it is one file. **B-109 needs of it** the fields of the session files, the
processes and their start times, the `.key` names, and the situations of the table of B-201: working, waiting, idle,
killed, a subagent, two requests. **B-203 needs on top** the events of the folder, the lines of the logs, the menu,
the new chat in the same terminal, and whether `statusUpdatedAt` changes only with the status. Neither needs a run of
its own.

### 5. Who proves that nothing personal is left

| Who | What it proves | What it cannot see |
|---|---|---|
| **The recorder, by how it is built** | No value reaches the output but through one function for each kind of the list. A test gives it files and logs in which every value **and every key** holds a marked text, and the output has none. Another test proves that it opens no `.key` file, and that a message of an error never holds what was read | A fault in the list itself: a field that is kept as a word and holds something else in a new version. Such a value is not on the list of words, so it becomes `other-1`, and the owner sees it. What the shape of a recording tells: how many sessions ran in `play`, how fast the owner answered, which version he has |
| **`pnpm leaks`, in `verify`** | In a recording: every value is a stand-in, a number, yes or no, or a word of the list or of `words`. Anything else fails, also what no pattern knows. In every tracked file: the patterns below | Whether a word of the list is harmless: the list is in the repository, and a change of it is reviewed. In the other files: a name of a person, a client, a project or a machine that looks like any word, and a path without a user's folder in it |
| **A second reader** that did not write the recorder, before the commit (question 2) | That the file is what the design says, with eyes that did not make the list: every different value, every name in `dropped`, every word in `words` | What is personal to the owner and looks harmless: it does not know his clients and projects |
| **The owner,** before he hands it over | That no word on the screen is his: the summary shows every different text of the recording, some dozens | A leak that does not look like one to him, such as the shape of a token. The check has that |

**`pnpm leaks`.** A new step of `verify`, next to `raw-values`.

- **In every tracked text file** (not pictures and fonts, not `pnpm-lock.yaml`):
  - a path with a user's folder: `<drive>:\Users\<name>`, `/home/<name>`, `/Users/<name>`, unless the name is a
    placeholder (`you`, `user`, `someone`, one letter, `runner`, something in `<>`, `%…%` or `$…`);
  - a mail address, unless its domain is one for examples (`example.com`, `.example`, `.test`, `.invalid`);
  - the shapes of tokens: the prefixes of keys of Anthropic, OpenAI, GitHub, Slack, AWS and Google, a JWT, a private
    key, and `Bearer` or `Basic` with 20 or more characters behind it.
- **In files under a folder `fixtures`** also an IPv4 address that is not for documentation or the machine itself, and
  a path `\\<machine>\<share>`. Not everywhere: a version such as `12.6.0.0` looks like an address.
- **In a recording** (a `.jsonl` under `test/fixtures/golden/` whose first line has `recording`): the list, value by
  value, as above. A file there that is no recording and no other kind that the check knows fails: a new kind of
  recording brings its list.
- **An exception** is one line in the rules: the file, the exact text and the reason.
- **Tried on the repository of today,** with throwaway code: 747 files, 5.9 MB, 0.24 s on 2 cores. The ten fixtures
  that exist: no finding. Everywhere else: 13 findings, all of them harmless. Seven are paths with a made-up name and
  go with the placeholders above, one is a made-up address in `.example`, and five need two exceptions: the address in
  the licence of a font, in four files, and one address made up for a test of web addresses. The rule for IPv4 would
  give seven more for the version of a plugin, `12.6.0.0`, which is why it is only for `fixtures`.
- **Its own test** plants a path, an address and a token in a throwaway folder and expects each to fail, with the
  file and the line. It has to build them from parts, or it would fail the check itself.
- **Cost:** about one second in each run of `verify`. **It prevents:** a personal path, an address or a token in a
  commit, and a recording with a value that nobody listed.
- GitHub scans a public repository for tokens too. That comes after the push, so it does not replace this.

Not chosen: patterns only in `fixtures` folders. The whole repository costs a fifth of a second more, and a personal
path is as public in a test or a document as in a fixture.

### 6. What the tests of B-109 and B-203 get

`packages/agents/test/recording.ts` reads a recording and gives it back for a reader to run on: the stand-ins become
made-up values of the right kind (`P1` a PID, `S1` a UUID, `D1` a folder), the times become times from a fixed day,
and a start time becomes a FILETIME from that day, so the comparison of a reader works on it as on the real one. It
can give the files of the registry as they were at any moment of a situation, or as a reader that looks every N ms
would have found them. It ignores a kind of line that it does not know, which is the room for the hooks of B-202.

It is in this item because both later items need it, and because the meaning of the file is decided here. It can move
to B-109 when this item has to shrink.

`example.made-up.jsonl` is a made-up recording of two situations. The tests of the recorder, of the check and of this
reader use it, and B-109 can start on it before the real one exists. Its name and its first line say that it is made
up.

### 7. What cannot be recorded, and what a test does then

| What | Why not | What a test does |
|---|---|---|
| A reused PID | Windows decides when a number comes again | It is made from a recording: the lines of a process get another start time. The file is named `….made-up.jsonl`, and `madeUp` in its first line says what was changed. The check refuses a file that has one of the two without the other |
| A dialog that stops a turn (B-031 saw it, when the auto mode could not run its check) | Nobody can make it happen | Made from the recording of a menu, in the same way. B-203 says in its proposal that the real one was never recorded |
| A turn that fails: an error of the service, a limit of the plan | Not on demand without breaking something | Not in the list of the item. The invented line of today stays, and the status says "Probably" |
| A file that is half written | Only by luck, if it happens at all | If the recording has one, it is used. Otherwise the invented one of B-031 stays, named as invented |
| Two requests that the registry shows as two | The registry names one reason | Whatever situation 7 shows is the truth, also "it looks like one". The table of B-201 has two requests only for a source that can count them |
| A machine that slept, a clock that was set back | Not worth a recording | Stays a test of the model with a made-up clock, as in B-201 |

### 8. Hooks: not in this recording

Advice for question 4, with the reasons: a hook gets the prompt, the folder and the input of a tool, so it needs a
second list and a second review; to record one, something has to install hooks into the settings of the owner, which
is what B-202 builds, with its backup; and what B-202 has to learn from a recording is decided in its proposal. The
recording of today has marks and times, so lines of hooks can stand next to them later, and a second run on the
private computer is 30 minutes. On the work machine the policy blocks hooks, and that fact needs no recording.

## Risks / Trade-offs

- **The list is a guess about files that nobody documents.** → Whatever is not on it is dropped and named, so the first
  recording shows what is missing, and the second run is cheap.
- **The owner approves a word at the end that he should not.** → A word can be at most 40 characters of a small set,
  the check knows the shapes of tokens, `words` is in the first line where the second reader sees it, and the commit
  is made by that reader (question 2).
- **The helper for start times was never run on Windows PowerShell 5.1.** → Its test runs in CI on Windows, in both
  PowerShells. If it fails on the machine, the recording has no start times and says so; the rest is worth as much.
- **The folder may report nothing on some disks.** → The timer looks anyway.
- **The recording is of one version of Claude Code.** → The version is in the first line, and a reader that meets
  another one says "unknown" where the file differs, as B-031 does.
- **A check over every file can stop a pull request for nothing.** → Tried on all of today's files; an exception is one
  line with its reason.

## Not checked

- **Nothing was run on Windows:** not the helper process, not the events of the folder, not the keys of the guide in
  either PowerShell.
- **No file of Claude Code was read.** On the machine of this proposal there is none to read but the one line of
  the cloud, of which only the names of the keys and the `type` were printed. Every field in this design is from
  B-024, B-031, the public page or a write-up.
- **`claude --permission-mode default`** is from memory of the documentation, not tried.
- **How the owner makes two requests at once, a question, and a request of a subagent** with a made-up prompt: the
  prompts are a first try, and the guide lets him repeat a situation.
- **The times in decision 3** are estimates.
- **The patterns of the check** were tried as throwaway code that is not on the branch.

## Open Questions

- The exact prompts of the guide. The builder writes them, and the first run corrects them.
- Whether the reader for tests gives a reused PID as a function too, next to the made-up file. B-109 decides.
