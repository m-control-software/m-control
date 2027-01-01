# Design

## The gist

- **A tap on a tile opens the session.** The page then asks the hub for the end of its conversation, once, and every
  two seconds while the view is open. Nothing is asked before the tap, and nothing is kept after the answer.
- **The hub reads a part of the log for each request, with fixed limits,** and makes entries of a contract that knows
  nothing of Claude Code: what somebody said, what the agent called, how a call ended, and a note. The chat of
  Phase 3 (B-307) gets the same entries.
- **It reads in the thread of the hub, in slices.** Parsing 2 MB takes 4 ms here ([measured](#what-was-checked-and-how)),
  and one request parses no more. One read of a log is open at a time for all views together. A read that hangs costs
  that one place, and never a tile.
- **The text is hostile.** The hub sends it as text, the page shows it as text. A small parser of the page makes
  code blocks, lists, headings, tables and bold of it, as elements and never as HTML. No link, no picture.
- **A new wait stays in sight.** The lane stays where it is. When the view fills the window, one line with the count
  and the oldest wait takes the place of the lane.
- **Cut from this item:** the diff stat and anything else that needs git, with [the reason](#10-files-branch-and-diff-stat).
  The buttons are B-142.
- **One open question,** about a view that is left open on a screen. It does not stop the build.
- **It is an M and a large one:** a contract, a reader, a route and a view. It is built in [five groups](tasks.md)
  that can be pushed one by one.

For ten minutes: this, decisions 1 to 4 and 7, the choices and the risks.

## What was checked, and how

- **Recorded:** the two recordings of O-16 in `packages/agents/test/fixtures/golden/` (Windows 11, Claude Code
  2.1.358). They hold the shape of every line and no content: its kind, its time, the kinds of its parts, the name of a
  tool, and some marks. They hold **no name of a field inside the input or the result of a tool,** no id of a message
  and no id of a call.
- **Measured here:** Node 24.24.0 on Linux arm64, 2 cores, made-up lines, file in the cache of the system. The script is
  not on the branch; task 5.5 puts it into `scripts/measure-sessions.mjs`. Nothing is measured on Windows.
- **Read:** in the code, with the place.
- **From elsewhere:** the public description of the Messages API and of the tools of Claude Code. Not recorded, so a
  guess until task 2.1 has checked it with the real Claude Code on Linux.

| Claim | How it is known |
|---|---|
| A line of a message has `type` `user` or `assistant`, a time, `isSidechain`, and a list of parts of the kinds `text`, `thinking`, `tool_use`, `tool_result`; a prompt can be one plain text | **Recorded** |
| One answer of the model is several lines, one for each part: a line with `thinking` alone, then one with `text` alone, then one with `tool_use` alone | **Recorded** (terminal: 4 lines `thinking` with `end_turn`, 9 with `text`) |
| The tools seen: `Write`, `PowerShell`, `AskUserQuestion`, `Agent`, a tool of an MCP server, two that the recorder did not know | **Recorded** |
| Lines of a helper are in the same log, with `isSidechain: true`; a helper can also have a log of its own | **Recorded** (terminal, 29 lines), and the spec `claude-sessions` |
| Esc leaves a prompt whose whole text is `[Request interrupted by user]`; a denied call leaves a result with `toolDenialKind` | **Recorded** |
| In a terminal the line of a call that waits for a permission comes only after the answer; for a question and in VS Code and the desktop app it is there within 0.4 s. While an answer is written the log is silent | **Recorded** (B-203 in `BACKLOG.md`) |
| A log also has lines that are no message: 20 kinds, such as `attachment`, `api-request-blob`, `file-history-snapshot` | **Recorded** |
| Compaction, a picture in a prompt, and a line of many megabytes | **Not recorded.** From elsewhere, or reasoning |
| A call has `id`, `name` and `input`; a result names its call in `tool_use_id` and has `is_error`; `Read`, `Edit` and `Write` have `file_path`; `Bash` has `command`; `AskUserQuestion` has `questions` with `question` and `options` | **From elsewhere** |
| Decode and parse, line by line: 256 kB in 0.5 ms, 2 MB in 3.8 ms, 8 MB in 13 ms. The longest single line of 40 kB: 0.2 ms | **Measured** |
| One line of 1 MB: 0.5 ms. One of 50 MB: 37 ms to parse, 2.4 ms to find its end without parsing. 1 MB of nested brackets: 27 ms, no error | **Measured** |
| A file of 200 MB: open and read its last 256 kB in 0.1 to 1 ms. 16 MB of it in 64 parts, looking for line ends only: 4 ms | **Measured** |
| The status reader reads the last 256 kB of a log, and only while a session is idle | **Read:** `packages/agents/src/claude-logs.ts:10`, spec `claude-sessions` |
| A profile whose folder is on a network is given no files and no logs at all | **Read:** `packages/agents/src/index.ts:75` on `main`, `:98` on the branch of B-208 |
| A `GET` has no body and no parameter; the function of a route gets the body and not the device | **Read:** `packages/contracts/src/routes.ts:14`, `apps/hub/src/adapters/api.ts:28` |
| The answer of every `POST` with a scope is kept for a day, with a record in the audit | **Read:** `apps/hub/src/app/actions.ts`, `apps/hub/AGENTS.md` |
| Every browser that signs in has the scope `content` | **Read:** `apps/hub/src/app/devices.ts:102` |
| The page may load nothing that is not a file of the hub, and run nothing inline | **Read:** `apps/hub/src/adapters/page.ts:66` |

## Decisions

### 1. How a part of a log is read

A log is lines that are only added. So a place in it is a number of bytes, and a request reads a window at a place.

- **The first request reads from the end backwards,** in parts of 256 kB, until it has lines of 2 MB in all or 200
  entries, or has reached the start. A request for older ones goes on backwards from where the first began. A request
  for newer ones reads forwards from where the last one ended.
- **A window is cut at line ends only.** The byte of a line end is never a part of another character, so every line
  is whole text. A last line without its end is not read: Claude Code is writing it. The next request gets it.
- **The limits of one request,** each a constant with a test:

  | What | Limit | Then |
  |---|---|---|
  | Bytes that are parsed | 2 MB | The answer ends there, and says that older ones exist |
  | One line | 1 MB | It is not parsed. The answer has the note `too-large` in its place |
  | Bytes that are looked through for line ends only | 16 MB | The same note, and older ones go on from there. A line of 50 MB takes four requests |
  | Entries | 200 | The answer ends there |
  | Text in one answer | 1 MB, and 512 kB in one entry | Older entries are left for the next request. A text above 512 kB is cut at its end and says by how much |
  | Time | 2 s | The answer is `not-now` |

  An answer of the model cannot be longer than 512 kB (reasoning: the most that a model writes in one answer is far
  below it), so "the last answer in full" holds.
- **A line of 50 MB** is never parsed and never a string: only its end is looked for.
- **A file that was replaced, shortened or has moved:** a place is only good for the file that it was made for. The
  [cursor](#3-the-contract) names the session id of the agent and the folder of the log. When the file is smaller than
  the place, when the byte before the place is no line end, or when the log of the session is another one now (after
  `/clear`, or in a worktree), the answer says `reset` and begins at the end again. The page drops what it has.
- **A file that is gone** between the look and the read: `not-yet`, as for a session without a log.
- **A file that hangs:** the request ends at 2 s with `not-now`. The read itself cannot be taken back, so its place
  stays taken until it returns. Every request meanwhile gets `not-now` at once, and no second read is opened.
- **Two browsers that open two sessions:** their reads wait in one line, at most four. A fifth gets `not-now`, and the
  page asks again two seconds later by itself. So the views use one of the four threads that Node has for files,
  whatever their number. The status reader keeps its own one for each profile.
- **What runs in the thread of the hub:** looking for line ends, decoding, `JSON.parse`, picking fields, and the
  answer through its schema. It gives the thread back after every 256 kB of lines, and after every line above that.
  So one slice is about 0.5 ms here, and 27 ms for the worst line that I could make (1 MB of nested brackets). A whole
  request is about 5 ms of work, spread over some turns of the loop.
- **Why the tiles do not wait:** the status reader has its own timer and its own limit, and shares no state and no
  line with a view. It runs between the slices. A read that hangs takes no second thread. A process of its own is not
  needed, because `packages/agents/AGENTS.md` already allows "a file of unknown size of which a fixed number of
  bytes is read at a place", and a profile on a network is not read at all.

*Considered:* a worker thread or a child process for each request. It would keep even the 5 ms away from the hub. It
costs a second file in a hub that has to be one file, 40 to 100 ms for each start, and a process to end. The numbers do
not ask for it. If Windows measures ten times worse, it is still 50 ms in slices. *Considered too:* keeping the parsed
end of a log in memory between requests. It would be the first place where the hub keeps text, so no.

### 2. Which file is the log of a session

Nothing from the page takes part but the id of the session, a UUID, which is compared with the ids on the board and
never becomes a part of a path.

- The hub asks `Sources` for the conversation of an id. `Sources` finds the source that holds a session with this id
  (`Sessions.held()` has its PID and the id that the agent gave it) and asks that source.
- The reader of Claude Code finds the log by the rule of B-203, and shares its code: the session id from the session
  file, only if it is 8 to 64 letters, digits and `-`; the name `<id>.jsonl`; looked for with `lstat` in at most 2,000
  folders directly below `projects` of the config folder **of that profile**; a regular file only, never a link. It
  remembers the folder for the session, in a memory of its own, and looks inside its place in the line of decision 1.
- With B-208 a session belongs to a profile with a config folder of its own. A source is one profile, so the log is
  looked for in that folder and in no other. A profile on a network has no logs: `no-conversation`.
- The status reader looks for a log only while a session is idle. So a view cannot use what that reader found: a
  session that has worked since the hub started would have no log.
- A session of another source, and a source that cannot give a conversation: `no-conversation`.

### 3. The contract

**One new route:** `GET /api/session-conversation`, scope `content`, with the session and a place in the query:
`?session=<id>`, and `&before=<cursor>` or `&after=<cursor>`.

- **Why a `GET` with a query.** A `POST` with a scope is an action: its answer is kept for a day and it gets a record in
  the audit on every request. That would store the text. A parameter in the path needs a second way to find a route in
  `api.ts`, where the gate goes by the function that Hono runs. A query needs neither. `GetRoute` gets an optional
  `query`, a strict object of texts; `api.ts` checks it for every route, refuses a name that it does not know and one
  that comes twice, and hands it to the function. The function of a route also gets the device from now on.
- **What gets into an address:** a UUID that is made from a hash and says nothing, and a sealed cursor. The hub logs no
  address (spec `hub`, "The log has no content and no credentials"). A request of `fetch` is in no history of a browser.
  The page sends no referrer. **Every answer of the API gets `cache-control: no-store`,** so no browser keeps a
  conversation on its disk.
- **Who gets it:** a device with `content`, on this machine, for a session that it sees on the board. Everybody else
  gets `NOT_FOUND`, as for a session that does not exist. A device elsewhere gets none, also for a session that is
  `full`: the owner said "on this computer". Phase 7 can open that.

**The answer, `SessionConversation`.** Every field is always there.

| Field | What it says |
|---|---|
| `hubId`, `id` | The session |
| `readable` | `yes`. `no-conversation`: m-control cannot read one for this kind of session. `not-yet`: it has no log yet, as before the first prompt. `not-now`: it could not be read this time; ask again |
| `reset` | true: this is the end of the conversation anew. Drop what you have |
| `entries` | In the order of the conversation. Empty when nothing is new |
| `older` | A cursor for what is before the first entry. null: this is the beginning |
| `newer` | A cursor for what comes after the last entry. null: only with `readable` other than `yes` |

**An entry** has `kind`, an `id` that is the same in every answer while nothing was reset, and `at`, a time or null.

| Kind | Fields | From a log of Claude Code |
|---|---|---|
| `said` | `by`: `user` or `agent`. `text`. `cut`: how many characters are missing at its end, mostly 0. `failed`: it is the error that ended a turn | A part `text` of a message; a prompt that is one text |
| `call` | `does`: `read`, `edit`, `run`, `search`, `fetch`, `ask`, `delegate`, `plan` or `other`. `tool`: its name as the agent has it, 80 characters at most. `about`: one line, 300 characters at most, or null. `questions`: a list of a text and its choices, empty but for `ask` | A part `tool_use`. Its `id` is the id of the call |
| `result` | `of`: the id of its call. `outcome`: `ok`, `failed`, `refused` or null | A part `tool_result`. Nothing of what the tool gave |
| `note` | `is`: `interrupted`, `summarised`, `too-large` | The text of Esc; a compaction; a line above a limit |

- **No word of Claude Code is in it.** `does` is what a person would say. The table from the name of a tool to `does`
  and to the field that becomes `about` is in one file of `packages/agents`, next to the reader: `Read` is `read` with
  the file; `Write`, `Edit` and `NotebookEdit` are `edit` with the file; `Bash` and `PowerShell` are `run` with the first
  line of the command; `Grep` and `Glob` are `search` with the pattern; `WebFetch` and `WebSearch` are `fetch`;
  `AskUserQuestion` is `ask`; `Agent` and `Task` are `delegate` with the description; `TodoWrite` and `ExitPlanMode` are
  `plan`. **A tool that nobody knows is `other`** with its name and no `about`, and so is every tool of an MCP server.
  A field that is not the text that the table expects gives `about: null`. The input of a tool never leaves as a whole.
- **A file in `about`** is told from the folder of the session, with `/`, when it is inside of it. Otherwise only its
  name: the rest of the path has the name of the user in it.
- **A result is an entry of its own,** because it can come minutes after its call, in another answer. The page puts
  the two together by the id, and the time between them is how long the call took. The chat of B-307 needs the same.
- **The id of a `said` and of a note** is made from the place of its line and the number of its part, so it needs
  nothing of the agent. A driver of Phase 3 makes ids in its own way; the contract only says that they are the same
  each time.
- **Left out, and never sent:** thinking, what a tool gave, every line of a helper, the notes of Claude Code itself
  (`isMeta`, `system`, attachments, and the 20 kinds that are no message), and the input of a tool but for `about`.
- **The text is cleaned once, in `packages/agents`:** a control character other than a line break and a tab, and the
  characters that turn the direction of text around, become U+FFFD. So a text cannot draw over the words of the page.
- **Order:** the lines of one write are not in the order of their times (B-203). Entries are in the order of the file.
  Within one answer, entries with a time are sorted by it, and the place in the file breaks a tie.
- **The cursor** is sealed as the one of the stream is (`apps/hub/src/adapters/cursor.ts`): encrypted with a key of
  this run, and good for one device and one session. In it: the session id of the agent, a digest of the folder, and
  the place. One that cannot be opened gives `reset`, and no error.
- `CONTRACT_VERSION` goes up by one, on top of the 9 of B-208.

**How the page follows a session that goes on.** It asks with `after` every 2 s while the view is open, the tab is
seen, the hub answers and the session has not ended; and at once when the stream says that this session changed.

- *Cost of asking:* the gate and one `lstat`. When the size is the place of the cursor, nothing is opened and the
  answer is 150 bytes. Two browsers with two views each are two `lstat` a second. The hub keeps nothing about who
  looks.
- *Considered: a word on the stream,* "the log grew", without text. The hub would then watch the log of every session
  that somebody has open, keep a list of who looks, and answer what a device may know of a session that it sees no
  more. It saves one `lstat` a second. Not worth it.
- **What the page cannot show:** an answer while it is written (the log is silent until it is whole), and in a
  terminal the call that waits for a permission. See decision 4.

**Errors.** Those of the contract, unchanged: `INVALID_REQUEST` for a query that is not valid, with `before` and `after`
together, or without `session`; `NOT_ALLOWED` without the scope; `NOT_FOUND` as above. "No log that can be read" is no
error: it is `readable`, because the page shows a sentence for each word.

### 4. The view that opens: steps in short, and the last word in full

As in the approved picture, `docs/design/images/strip-open-session.png`: the lane stays on the left, the view
takes the place of the board.

- **The head** has the project, the title and the branch in full, on as many lines as they need, then the agent, the
  profile, where it runs, and the status with its time. A tile cuts them, and touch has no tooltip.
- **The steps are the last turn:** from the last prompt of the user to the end. The page makes sentences of the
  entries, in `apps/dashboard/src/session/words.ts`:
  - The prompt: "You asked:" and its first 200 characters.
  - Calls of one kind in a row are one step: "Read package.json and 11 more files", "Edited package.json,
    build/pack.mjs and 4 more files", "Searched 3 times".
  - A `run` is a step of its own: "Ran npm run build. It passed in 48 s", "It failed after 3 s", "It was not allowed",
    and "It runs" without a result.
  - `other`: "Used <name>", and "Used <name> 4 times".
  - `delegate`: "Started a helper: <description>". What the helper did is not shown.
  - What the agent said between calls is not a step. The whole conversation has it.
- **Then the last `said` of the agent, in full and [formatted](#6-how-an-answer-is-formatted),** or the last question:
  "Asked you a question." with each question and its choices as text. It is lit in the colour of "needs you" only when
  the status of the session says that it waits.
- **A permission that is open.** When the log has the call, the last step says "Wants to run: npm publish", lit. In a
  terminal the log does not have it yet, so the page says what the status says and no more: "Needs permission. The
  terminal shows for what." It never makes up a call.
- **When the last prompt is not in the first answer,** the page asks for older ones, three times at most. After that
  the steps begin with "Earlier steps are not shown" and a button "Show earlier".
- **While it works** the last line is "Working", with the time of the status. No text moves.
- **The right column** says where to answer: "Answer in the terminal. m-control only watches this session, so it
  cannot answer for you." Below it, "Files of this turn": the names of the `edit` steps that have a result `ok`,
  without numbers. No button: B-142 puts its two there.
- **Each word of `readable` has a sentence** in place of the steps: "m-control cannot read the conversation of this
  session.", "This session has no conversation yet.", "The conversation could not be read. Trying again." A device
  without `content` gets "This screen may not show conversations."

Done when, in taps: one tap on a tile, or on a name in the lane, shows the steps and the last word.

### 5. The whole conversation

A switch with two sides, "Steps" and "Conversation", in the head.

- It shows every `said` of both sides, formatted, and between them the same steps as lines. A button "Show earlier" at
  the top asks for older ones, one answer at a time, and the text under the finger does not move when they arrive.
- **One line at the top says what is left out:** "Without the thinking of the agent, what the tools gave, and the work
  of helpers." A `too-large` is a line "A part here is too large to show", and `summarised` is "The agent has
  summarised the conversation here."
- **Reading with a finger on a strip of 720 px.** The text scrolls by itself, with the scroll of the browser
  (`touch-action: pan-y`, and the page behind it does not scroll along). Two buttons beside the text, "Up" and "Down",
  move it by nine tenths of what is seen, and "To the end" jumps there. Arrow keys, Page Up, Page Down, Home and End do
  the same. A line of text is 100 characters at most.
- **The view follows the end only while the reader is at the end.** Otherwise a line "New below" appears, and nothing
  moves.
- A code block with long lines scrolls sideways in itself. So does a table.

### 6. How an answer is formatted

**Advice, and taken: a parser of our own for a small subset, in the page, that makes a tree of typed nodes. The
templates of Angular make elements of the tree. Nothing is ever HTML.**

- **The subset:** paragraphs with line breaks, headings, lists with points and numbers up to four levels deep, fenced
  code blocks, quotes, tables, and in a line: code, bold, italic. Everything else is shown as it was written.
- **A link is text.** `[the docs](https://example.com)` is shown as "the docs (https://example.com)", so no label
  hides where it leads, and nothing can be tapped. **A picture is text too,** and nothing is loaded. HTML in an
  answer is shown as the characters that it is.
- **It is one pass over the lines and one over the characters of a line,** without a pattern that can go back. A test
  counts the steps: they grow with the length and not faster. A text that freezes the page would hide a new wait, so
  this counts more than completeness.
- **Why not a library.** The danger of a renderer is not HTML here, because we would take its tokens and not its HTML.
  It is time. `marked` (18.4.5, no dependencies, since 2011, 0.9 MB unpacked, about 40 kB in the page as a guess) reads
  with patterns, and has had reports of texts that take very long, each fixed since. It would need a worker and a limit
  in time to be safe. `markdown-it` has six dependencies, `mdast-util-from-markdown` twelve. Our subset is some 300 lines that we can
  bound and test, and what it does not know stays readable as plain text.
- *What it costs:* an answer with something outside of the subset, such as a footnote or a nested quote in a list,
  shows some characters of Markdown. That is ugly and honest.

### 7. The whole window, and the wait that must be seen

A button "Whole window" in the head lets the view cover the lane too. It is for a long answer on a desktop, where the
view is otherwise below the board.

- **One line stays at the top, in place of the lane:** the count in its colour ("2 need you"), the oldest wait with its
  project, its status and its time, and the button "Back to the board". It is made from the same signal as the lane
  (`LaneNeeds`), so it changes in the same moment. A new wait lights it. A tap on the wait opens that session in its
  place.
- **The label of a demo, its frame, "the hub does not answer" and the notices** stay where the shell has them.
- **Closing:** the button "Close", and Esc. Esc in the whole window goes back to the view with the lane first, and
  the second Esc closes the view. The focus returns to the tile that was opened. The view sets `inert` on what is
  below it, as every view over the board does.
- **The open session has no address.** It is state of the page and not after `#`. So a page that is loaded again, or
  a browser that restores its tabs, shows no conversation without a tap, and no history has the id of a session.
- **The session ends** while it is open: the head says "Ended", one last request is made, the text stays.
- **The session is taken off the board,** five minutes after its end, or because this device may not see it any more:
  the text goes at once, and the view says "This session is gone." with "Close".
- **The hub goes away:** the text stays, the head says since when the hub does not answer, and nothing is asked. When
  it is back, the page asks again. After a restart of the hub no cursor can be opened, so the answer is a `reset`.
- **Closing drops the text** from the memory of the page.

### 8. What keeps the text from getting anywhere else

It is the text of the owner's conversations, and some of it belongs to his clients.

- **Read only for a request, handed only to its answer.** No field of a class holds an entry. The reader gives entries
  or one word out of a list (`not-yet`, `not-now`, and for the log `not-opened`, `late`, `busy`), and never an error:
  V8 quotes the text in the message of a parse error, and Node the path.
- **The log of the hub** gets one line for a conversation that could not be read: a word of the list, the name of the
  source and a PID. A fault of the route goes through `describeFault()` as every fault does, which has no message.
- **No action, so no record in the audit and nothing in the store.** The stream carries nothing of it.
- **The rule for a log in `packages/agents/AGENTS.md` gets a second half:** the status reader still takes six fields
  and no text. The conversation reader is one more file where every field that leaves a log is picked by its name, and
  what it gives goes to the function that asked and nowhere else.

### 9. The demo hub

A demo hub reads no log. `apps/hub/src/app/demo-conversations.ts` has invented conversations, with the projects of the
mockup, and answers through the same route, the same limits and the same cleaning. Pictures and journeys are made
there.

| Session of the demo | What its conversation shows |
|---|---|
| gantry, needs an answer | The picture: a prompt, three steps, a question with two choices |
| tidepool, needs permission, terminal | Steps, and no call at the end: "The terminal shows for what" |
| larkspur-api, needs permission, VS Code | The call is there: "Wants to run" |
| One that is done | A very long answer, 40 kB: headings, lists, a table, code with long lines |
| One that works | 300 entries, so that "Show earlier" has something to ask for, and a new step every few seconds |
| One that failed | The error that ended the turn |
| One with hostile text | A script tag, a link with `javascript:`, a picture from another host, characters that turn the text around, 100,000 characters without a space, a list 50 levels deep, and a text that looks like a button of the page |
| One of an agent without a reader | `no-conversation` |

A new scene, `open-session`, has them. `pnpm ui:shot` gets `--open=<title>` and `--whole-window`.

### 10. Files, branch and diff stat

The branch is a field of the session already, from the session file. The picture also has "6 files changed" with
lines added and removed for each file.

- **The log cannot say it.** It has the calls that edit a file, and not what the file was before. Counting lines from
  the input of an `Edit` is wrong as soon as two edits touch the same lines, and says nothing of a command that
  changes files.
- **git can, and is not safe to run for a page.** `git diff` and `git status` in a folder can start programs that the
  folder names: a file system monitor (`core.fsmonitor`), a filter of an attribute, a driver for a diff. An agent
  writes in that folder, so a session could make the hub run something. They can take `index.lock`, and take seconds in
  a large tree. A safe way exists in part (`--no-optional-locks`, `-c core.fsmonitor=false`, `--no-ext-diff`,
  `--no-textconv`, a process of its own with a limit), but a filter cannot be switched off without knowing its name.
- **So the diff stat is cut from this item.** The view shows the names of the files that the turn edited, from the
  steps. The numbers want an item of their own, with a design for starting a program in the folder of a session. B-142
  has to answer the same question for "Open the folder", so the two fit together.

### 11. What this item leaves for the buttons (B-142)

The place in the right column, the sentence that says where the session runs, and `surface` on the session, which is
there since B-201. B-142 names a session by its id in an action, as this route does in a query. No path and no command
is in the contract.

### 12. Tests

- **No text gets out.** Every text of a made-up log has the mark that `packages/agents/test/recording.ts` already
  has (`MARK`): prompts, answers, thinking, inputs and results of tools, keys, the `credential` field, and a line that
  is no JSON. One integration test starts a real hub in a throwaway home with such a session, and three devices: one
  with `content` here, one without `content`, one elsewhere. The first gets the mark in the answer of the route, which
  proves that the test can see it. Then the mark is searched in: the log of the hub, every file of its state folder
  (`hub.db` with its side files, `devices.json`), every message of all three streams, and every answer to the other
  two devices. The same again after requests that go wrong: a reader that throws an error with the mark in its message
  and in its path, a log whose lines are half JSON, and an answer that its schema refuses.
- **Unit tests of the reader** prove that thinking, a result and a line of a helper give no entry, and that an input
  leaves only as `about`.
- **The tiles stay quick, by what it means and not by a clock** (B-136). With made-up files and the made-up clock of
  `packages/agents/test/fake-clock.ts`: (1) a read of a view never returns, and the status reader of the same profile
  still reads and tells its changes; (2) that request is `not-now` at its limit, and the next one at once; (3) never
  more than one read of a view is open, with five requests at once; (4) between two times that the reader gives the
  thread back, it has parsed 256 kB at most or one line: counted by a function that is handed in, not timed.
- **The limits** of decision 1, each with a made-up file at its edge: a line of 1 MB and one byte, a line longer than
  16 MB made with a hole, a half line at the end, a file that shrinks between two requests, a cursor of another
  device.
- **The page:** the parser with a table of texts and the count of its steps; jsdom tests for the sentences of the
  steps; the hostile conversation of the demo in the real page, where `scripts/smoke-page.mjs` fails on a request to
  another host, on anything that the content policy reports, and on an element that the text made.
- **Two journeys** in `apps/dashboard/e2e/`: open a session with one tap, switch, whole window, Esc twice; and a wait
  that comes while the view fills the window.

## Choices that were taken

Each can be changed later, and loses nobody's data.

1. A `GET` with a checked query, and `no-store` on every answer of the API.
2. Reading in the thread of the hub, in slices, with the limits of decision 1. No worker, no process, no cache.
3. The page asks every 2 s while a view is open. Nothing new on the stream.
4. A device elsewhere gets no conversation, also of a session that is `full`.
5. Opening a conversation is not written into the audit.
6. A parser of our own for Markdown. No link and no picture in an answer.
7. The open session has no address, so it is closed after a reload.
8. The layout follows the approved picture: steps and the last word in the middle, where to answer on the right.
9. The diff stat is cut. The names of the edited files of the turn are shown.
10. Thinking, results of tools and helpers are not shown, and the view says so in one line.
11. The command of a `run` is shown, first line, 300 characters. It can hold what the owner typed into a command.

## Open question for the owner

**A view that nobody closes shows a conversation on the screen for as long as the page is open.** That may be a
conversation of a client, on a screen that others can see.

- **A.** It stays until it is closed. This is what gets built if nobody answers.
- **B.** It closes itself after ten minutes without a touch, a key or a scroll.
- **C.** B, and the time is a setting.

Advice: **A now.** The owner opened it, on his own desk, and a view that closes while he reads a long answer is the
worse fault. B is a few lines later, when a week of real use shows that views are left open.

## Risks

- **The fields inside a call are not recorded.** `file_path`, `command`, `questions`, `tool_use_id` and `is_error` are
  from the public descriptions. If one has another name, its steps say "Used Read" in place of "Read package.json",
  and nothing breaks. Task 2.1 runs the real Claude Code 2.1.358 on Linux with a made-up service, as the attack on
  B-203 did, before the table is written. Windows, the desktop app and VS Code stay unchecked until the owner opens a
  real session.
- **How long a call took** is the time of the result minus the time of the call. Whether the time of a line is when
  it happened or when it was written is not known. In a terminal the line of a call can be 6 to 12 s late. So "in
  48 s" can be wrong by that much. If task 2.1 shows it, the step says no time.
- **Compaction and pictures are not recorded.** A compaction that is not recognised shows its summary as a prompt of
  the user. A picture makes its line large, and a line above 1 MB is not shown at all, with the text that was typed
  next to the picture.
- **Three profiles and a view are four reads at once,** which is all the threads that Node has for files. Four that
  hang stop the hub. They hang only on a disk that does not answer, and a profile on a network is not read. Named
  here because B-208 and this item add up.
- **Nothing is measured on Windows,** where a scanner looks at every file that is opened. The limit of 2 s and the
  word `not-now` are the answer if it is slow.
- **Scrolling with a finger in the window of B-108** is not tried. It is the scroll of Chrome and should work; the
  buttons "Up" and "Down" are there in any case.
- **CI.** `Windows, checks` has 600 s and took 417 s on #82. This item adds to it unit tests, checks of the real page,
  two journeys and two pages of `pnpm look`: some 40 to 60 s, as a guess. Each group reports the time of that job.
  Above 520 s the orchestrator has to split the job before the next group.

## What has to be checked on the real machine

By the owner, on Windows, before it is merged: the pictures; a real session in a terminal, in VS Code and in the
desktop app, each opened with one tap; a long answer read with a finger on the Xeneon; a wait that arrives while a
view fills the window; and a log of some hundred megabytes, with `node scripts/measure-sessions.mjs`.
