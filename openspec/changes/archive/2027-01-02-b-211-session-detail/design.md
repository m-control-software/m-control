# Design

## The gist

- **A tap on a tile opens the session.** The page then asks the hub for the end of its conversation, and every two
  seconds while the view is open. Nothing is asked before the tap, and nothing is kept after the answer.
- **The hub reads a part of the log for each request, with fixed limits,** and makes entries of a contract that knows
  nothing of Claude Code: what somebody said, what the agent called, how a call ended, and a note. The chat of
  Phase 3 (B-307) gets the same entries.
- **It reads in the thread of the hub, in slices.** Parsing 2 MB takes 4 ms here. One read of a log is open at a time
  for all views together. A read that hangs costs that one place, and never a tile.
- **The text is hostile.** The hub sends it as text, the page shows it as text. A small parser of the page makes
  code blocks, lists, headings, tables and bold of it, as elements and never as HTML. No link, no picture.
- **The view never says more than the log knows.** A log is behind its session: a permission or a question can be on
  the screen of the agent and not in the log. So the status says that a session waits, and the place where it runs
  shows for what. The calls that are open in the log stand below that, and the view does not say that one of them waits.
- **A new wait stays in sight.** The lane gets a plain list of the waits, and stays where it is. When the view fills
  the window, one line with the count, the newest and the oldest wait takes its place.
- **Cut from this item:** the diff stat, and how long a command took. The buttons are B-142.
- **One open question,** about a view that is left open on a screen. It does not stop the build.
- **Two implementers build it in one branch:** the contract, the reader and the hub; and the page. [The tasks](tasks.md)
  say who has which files.

For ten minutes: this, decisions 1, 3, 4 and 7, and the risks.

## What was checked, and how

- **Run on Linux:** the real Claude Code 2.1.358 in a terminal, with a throwaway home, a made-up key and a made-up
  service, by the attack on this proposal, looked at every 20 ms. Field names are from there.
- **Recorded on Windows:** the two recordings of O-16 in `packages/agents/test/fixtures/golden/` (Windows 11, the same
  version). They hold the kind and the time of every line and no field of a call.
- **Measured here:** Node 24.24.0 on Linux arm64, made-up lines, file in the cache of the system.
- **Not seen by anybody:** a compaction that Claude Code starts by itself, and the fields of a call in VS Code, in the
  desktop app and on Windows.

| Fact | From |
|---|---|
| One answer of the model is one line for each part (`thinking`, `text`, `tool_use`), with the same `message.id`. One answer can have several texts | Linux, Windows |
| A call is `tool_use` with `id`, `name`, `input`. A result is a user line with `tool_result`: `tool_use_id`, `content`, `is_error` (true, false or missing). A refused one has `toolDenialKind` | Linux; the mark also on Windows |
| `Read`, `Edit`, `Write` have `file_path`. `Bash` has `command` and `description`. `Grep` and `Glob` have `pattern`. `Agent` has `description`. `ExitPlanMode` has `plan`. `AskUserQuestion` has `questions[]` with `question`, `header`, `options[]` with `label` and `description` | Linux |
| `Grep`, `Glob` and `TodoWrite` were switched off, so searching was `Bash` | Linux |
| The time of a line is when it happened. The line is written later: at the end of the answer, or after the permission, 75 s late in one run | Linux |
| **A call that waits for a permission is in the log only after the answer,** unless something wrote the log before. With three calls in one answer all three were there, and the one that waited was the second | Linux; the first half also on Windows |
| **A question was in the log only after it was answered, 4 of 4 times, up to 32 s.** On Windows it was there after 0.25 s, with the same version. Nobody knows why they differ | Linux, Windows |
| The permission of a helper leaves nothing in the log of its session. A helper has a log of its own, below the one of the session; on Windows its lines were in the log of the session, with `isSidechain` | Linux, Windows |
| A prompt that the user typed has `origin.kind` `human`. One that he typed while a turn ran is no user line: it is an `attachment` of the type `queued_command`, with `prompt` and that `origin` | Linux |
| User lines that nobody typed, without `isMeta`: the end of a helper or of a background command (`<task-notification>`), what a command of the user printed (`<local-command-stdout>`, `<bash-stdout>`, `<bash-input>`, `<command-name>`), and the summary of a compaction (`isCompactSummary`, after a `system` line `compact_boundary`) | Linux |
| A command of the user's own (`/mycmd`) is a user line with `origin` `human` and the tags `<command-name>` and `<command-args>` | Linux |
| Esc is a text `[Request interrupted by user]`, or `[Request interrupted by user for tool use]` at a permission. Esc before any answer leaves the prompt and nothing else | Linux; the first form on Windows |
| A rewind removes nothing. The log is a tree by `parentUuid` | Linux |
| A prompt with three pasted pictures is one line of 1.9 MB. Reading one picture gave a result line of 1.3 MB. The output of `Bash` is cut to 30 kB | Linux |
| Every message line has `cwd` | Linux |
| No line was written twice or changed, no log shrank, no half line was seen. `/clear` begins a new log | Linux |
| Decode and parse line by line: 256 kB in 0.5 ms, 2 MB in 3.8 ms, 8 MB in 13 ms. A picture line of 8 MB: 4.5 ms. Nested brackets: 1 MB in 27 ms, 8 MB in 534 ms | Measured, twice |
| A file of 200 MB: its last 256 kB in 0.1 to 1 ms. 16 MB of it in 64 parts, looking for line ends only: 4 ms | Measured |
| With four file reads that hang, every other one hangs too, also `lstat`. With three, none | Measured by the attack |
| The status reader reads the last 256 kB of a log, only while a session is idle. A profile on a network gets no logs | `packages/agents/src/claude-logs.ts:10`, `index.ts:98` |
| `held()` leaves out a session that has ended | `packages/agents/src/sessions.ts:72` |
| A `GET` has no body and no parameter. The function of a route gets the body and not the device | `packages/contracts/src/routes.ts:14`, `apps/hub/src/adapters/api.ts:28` |
| The answer of every `POST` with a scope is kept for a day, with a record in the audit | `apps/hub/src/app/actions.ts` |
| The command line has `content` and is on this machine, as a browser is | `apps/hub/src/app/devices.ts:101` |
| The lane shows a count and no name | `apps/dashboard/src/lane/needs.ts` |

## Decisions

### 1. How a part of a log is read

A log is lines that are only added. So a place in it is a number of bytes, and a request reads a window at a place.

- **Without a cursor a request reads from the end backwards,** in parts of 256 kB. `before` goes on backwards from a
  place. **`after` reads forwards from a place, oldest first,** and stops at a limit: its answer then says `more`, and
  the page asks again at once. So nothing is skipped after a tab was hidden.
- **A window is cut at line ends only,** so every line is whole text. A last line without its end is not read.
- **The limits of one request,** each a constant with a test:

  | What | Limit | Then |
  |---|---|---|
  | Bytes that are parsed | 2 MB, and always one whole line | The answer ends there |
  | One line | 8 MB, and 64 levels of brackets, counted in one pass over its bytes before it is parsed | The note `too-large` in its place |
  | Bytes that are looked through for a line end only | 16 MB | The same note, and the next request goes on from there |
  | Lines | 32,768: a line counts at least 64 bytes of the 2 MB, also an empty one. Without that, 50 MB of blank lines took 5 GB | The answer ends there |
  | Entries | 200 | The answer ends there |
  | Text in one answer | 1 MB, and 512 kB in one entry | The rest is left for the next request. A text above 512 kB is cut and says by how much |
  | Time | 2 s | `not-now` |

  A line with pictures is parsed for its text; the pictures are dropped with everything else that is not picked.
- **A file that was replaced, shortened or has moved:** the cursor names the log and a place. When the log of the
  session is another one now (`/clear`, a worktree), when it is shorter than the place, or when the byte before the
  place is no line end, the answer says `reset` and begins at the end. A file that is gone is `not-yet`.
- **A file that hangs:** the request ends at 2 s with `not-now`. The read cannot be taken back, so its place stays
  taken until it returns. Every request meanwhile gets `not-now` at once.
- **Two browsers that open two sessions:** their reads wait in one line, at most four. A fifth gets `not-now`. So the
  views use one of the four threads that Node has for files.
- **What runs in the thread of the hub:** looking for line ends, counting brackets, decoding, `JSON.parse`, picking
  fields, and the answer through its schema. It gives the thread back after every 256 kB of lines, and after every
  line above that. One slice is about 0.5 ms here, and 13 ms for a line of 8 MB.
- **Why the tiles do not wait:** the status reader has its own timer and limit, and shares no state with a view. It
  runs between the slices. `packages/agents/AGENTS.md` allows "a file of unknown size of which a fixed number of
  bytes is read at a place" without a process of its own, and a profile on a network is not read at all.
- **While the request waited, things can have changed.** Before it answers, the hub asks again whether this device may
  have this conversation.

_Not taken:_ a worker or a child process (a second file in a hub that has to be one file, for 5 ms of work), and a
copy of the parsed end in memory (the first place where the hub would keep text).

### 2. Which file is the log of a session

Nothing from the page takes part but the id of the session, a UUID, which is compared with the ids that the sources
hold and never becomes a part of a path.

- `Sources` finds the source that holds the id, **also when the session has ended:** `Sessions` gets a lookup of its
  own for that, because `held()` has only those that run.
- The reader of Claude Code finds the log by the rule of B-203 and shares its code: the session id from the session
  file, if it is 8 to 64 letters, digits and `-`; the name `<id>.jsonl`; `lstat` in at most 2,000 folders directly
  below `projects` of the config folder **of the profile of the session**; a regular file only. It finds it also while
  the session is `busy`, which the status reader never needs. It remembers the folder. A log that is not found is
  looked for again as B-203 does: when the session did something, and for five seconds.
- A profile on a network, a source without conversations, and an id that nobody holds: `no-conversation`.

### 3. The contract

**One new route:** `GET /api/session-conversation`, scope `content`, with `?session=<id>`, and `&before=<cursor>` or
`&after=<cursor>`.

- **Why a `GET` with a query.** A `POST` with a scope is an action: its answer is kept for a day and audited. That would
  store the text. `GetRoute` gets an optional `query`, a strict object of texts. `api.ts` checks it for every route,
  refuses a name that is not declared and one that comes twice, and hands it to the function, with the device.
- **What gets into an address:** a UUID that says nothing, and a cursor. The hub logs no address, `fetch` is in no
  history, the page sends no referrer. **Every answer of the API says `cache-control: no-store`.**
- **Who gets it:** a browser that is signed in, with `content`, on this machine, for a session that it sees. Everybody
  else gets `NOT_FOUND`: a device elsewhere, also for a session that is `full`, and `mctl`.
- **The cursor is plain:** eight hex digits and a number, such as `3f9a01c2.1048576`. The digits are a digest of the hub,
  the session id of the agent, the folder of the log, and whether the place is between two lines or inside of one that is
  too large, which takes more than one request; the number is the place. It is hostile input: only this
  shape is read, the number has to be inside of the file, and no part of it becomes a path. A cursor that does not
  fit gives `reset`, and no error. It gives nothing that the device may not read, and is good after a restart.

**The answer, `SessionConversation`.** Every field is always there.

| Field | What it says |
|---|---|
| `hubId`, `id` | The session |
| `readable` | `yes`. `no-conversation`: m-control cannot read one for this kind of session. `not-yet`: it has no log yet. `not-now`: it could not be read this time |
| `reset` | true: this is the end of the conversation anew. Drop what you have |
| `entries` | In the order of the log |
| `more` | true, only after `after`: there is more behind `newer`. Ask again at once |
| `older` | A cursor for what is before the first entry. null: this is the beginning |
| `newer` | A cursor for what comes after the last entry. null: only without a log |

**An entry** has `kind`, an `id` that is the same in every answer, and `at`, a time or null.

| Kind | Fields | From a log of Claude Code |
|---|---|---|
| `said` | `by`: `user` or `agent`. `text`. `cut`: how many characters its end lacks. `failed`: it is the error that ended a turn | A part `text` of the agent. Of the user: a prompt, see below |
| `call` | `does`: `read`, `edit`, `run`, `search`, `fetch`, `ask`, `delegate`, `plan` or `other`. `tool`: its name, 80 characters. `about`: one line, 300 characters, or null. `whole`: the whole command or plan with its line breaks, 64 kB, or null. `cut`. `questions`: each with a text, a heading and choices with a label and a description | A part `tool_use`. Its `id` is the id of the call |
| `result` | `of`: the id of its call. `outcome`: `ok`, `failed`, `refused` or null | A part `tool_result`. Nothing of what the tool gave |
| `note` | `is`: `interrupted`, `summarised`, `too-large` | Both texts of Esc; a compaction; a line above a limit |

- **No word of Claude Code is in it.** The table from the name of a tool to `does`, `about` and `whole` is one file of
  `packages/agents`: `Read` is `read` with the file. `Write`, `Edit`, `NotebookEdit` are `edit` with the file. `Bash` and
  `PowerShell` are `run`, with the first line of the command and the whole of it. `Grep` and `Glob` are `search`.
  `WebFetch`, `WebSearch` are `fetch`. `AskUserQuestion` is `ask`. `Agent` and `Task` are `delegate` with the
  description. `ExitPlanMode` is `plan` with the plan as `whole`; `TodoWrite` is `plan` without. **Any other tool is
  `other`** with its name. A field that is not a text where the table expects one counts as not there. Nothing else of
  an input leaves: not the content of a file that is written, not the old and the new text of an edit.
- **A question has limits too:** ten of them with ten choices each, 4,000 characters for a question, 200 for its heading, 500
  for a label and 2,000 for a description. `cut` counts what they lack. All limits are in `CONVERSATION_LIMITS`, because no
  shape can say how long a text is.
- **What the user said** is a user line with `origin.kind` `human`, and the `attachment` of a prompt that was typed
  while a turn ran. A line with the kind `task-notification` is left out: it is the only other one that a run has shown.
  A line without `origin` (an older version, or another surface), or with a kind that nobody has seen, counts unless its
  text begins with one of the tags of the table above: a prompt that vanishes is worse than one line too many. A command
  of the user's own is shown as he typed it: `/mycmd` and its arguments. What an editor adds before a prompt, in a tag
  that begins with `ide_`, is taken out, and the words behind it stay. No run here has shown that one: it is known from
  VS Code.
- **One entry that the contract refuses is left out,** by the hub, which has the contract at hand: the reader does not
  load zod. An empty text in one entry was an `INTERNAL` for the whole conversation, for as long as its line was in reach.
- **A file in `about`** is told from the folder of the session, with `/`, when it is inside of it, and otherwise by its
  name alone. The folder is the `cwd` of the message line. Two paths of Windows are compared without case.
- **A result is an entry of its own,** because it can come minutes after its call. The page joins them by the id. The
  chat of B-307 needs the same.
- **The id of a `said` and of a note** is the place of its line and the number of its part.
- **Never sent:** thinking, what a tool gave, a log of a helper and every line with `isSidechain`, notes of Claude Code
  (`isMeta`, `system`, every kind that is no message but the one attachment), pictures, and the credential field.
- **The text is cleaned once, in `packages/agents`:** a control character other than a line break and a tab, and a
  character that turns the direction of text around, becomes U+FFFD. ANSI codes go with it.
- `CONTRACT_VERSION` goes from 9 to 10.

**How the page follows a session.** It asks with `after` every 2 s while the view is open, the tab is seen and the hub
answers, and at once when the stream says that this session changed. After the session has ended it asks once more.

- _Cost:_ the gate and one `lstat`. When the size is the place, nothing is opened.
- **Brakes:** while the answer is `not-yet` the page asks every 10 s, and after `not-now` after 2, 4, 8 and then every
  30 s. The log of the hub gets one line for each session and word, not one for each request. The page keeps 2,000
  entries; above that, and with the reader at the end, it begins anew from the end.
- _Not taken:_ a word on the stream that a log grew. The hub would have to watch logs and keep a list of who looks.

**Errors** are those of the contract: `INVALID_REQUEST` for a query that is not valid, `NOT_ALLOWED` without the scope,
`NOT_FOUND` as above. "No log that can be read" is no error: it is `readable`.

### 4. The view that opens: steps in short, and the last word in full

As in the approved picture, `docs/design/images/strip-open-session.png`: the lane on the left, the view in the place
of the board.

- **The head** has the project, the title and the branch in full, on as many lines as they need, then the agent, the
  profile, where it runs, and the status with its time.
- **The steps are the last turn:** from the last prompt of the user to the end. The page makes sentences of the
  entries, in `apps/dashboard/src/session/words.ts`:
  - The prompt: "You asked:" and its first 200 characters.
  - Calls of one kind in a row that went well are one step: "Read package.json and 11 more files", "Edited
    package.json, build/pack.mjs and 4 more files", "Ran npm run build and 11 more commands".
  - **A call that failed, was refused or has no result is a step of its own:** "Ran npm test. It failed.", "It was not
    allowed.", "No result yet."
  - `other`: "Used <name>", "Used <name> 4 times". `delegate`: "Started a helper: <description>".
  - What the agent said between calls is no step.
- **No step says how long it took.** The approved picture has "It passed in 48 s". The log cannot say it: the time
  from a call to its result includes the wait for the permission, so an `rm` "took" 12 s in a run.
- **Then the last answer in full and [formatted](#6-how-an-answer-is-formatted):** every text of the agent since its
  last call that has a result. A question comes with it: each question with its heading, and each choice with its
  description. A plan that waits is shown whole.
- **What waits is lit, and only by the status.** The log is late, so the view goes by the status of the session and
  uses the log only to say more:

  | The status says | The turn shown has | The view says, lit |
  |---|---|---|
  | Needs permission | No call without a result | "Needs permission." and "The terminal shows for what.", with the name of the place where it runs |
  | | One or several | The same, and below it "Open right now:" and each of them, whole, with its line breaks |
  | Needs an answer | An `ask` without a result | The question |
  | | None | "Needs an answer. The terminal shows the question." |

  It never says that an open call is the one that waits. In a terminal the call that waits is normally not in the log
  yet, and a helper can wait while a command of the agent runs, and leaves no trace. "Open right now" is true in each
  case. Of an open edit the view has the file and not the change.
- **The lit part is in sight when the view opens,** also below a long text: the view scrolls to it.
- **When the last prompt is not in the first answer,** the page asks for older ones, three times. After that the steps
  begin with "Earlier steps are not shown" and a button "Show earlier".
- **The right column** says where to answer: "Answer in the terminal. m-control only watches this session, so it
  cannot answer for you." Below it "Files of this turn": the names of the `edit` calls with the result `ok`, each
  once, without numbers. No button: B-142 puts its two there.
- **Sentences in place of the steps:** "Reading the conversation." until the first answer; one for each word of
  `readable`; "The hub had a fault. Its log says where." for `INTERNAL`; "This screen may not show conversations."

Done when, in taps: one tap on a tile, or on a wait in the lane, shows the steps and the last word.

### 5. The whole conversation

A switch with two sides, "Steps" and "Conversation", in the head.

- Every `said` of both sides, formatted, with the same steps between them. "Show earlier" at the top asks for older
  ones, and the text under the finger does not move when they arrive.
- **One line at the top says what is left out:** "Without the thinking of the agent, what the tools gave, and the work
  of helpers." A `too-large` is "A part here is too large to show", `summarised` is "The agent has summarised the
  conversation here.", `interrupted` is "You interrupted."
- **Reading with a finger on a strip of 720 px:** the scroll of the browser (`touch-action: pan-y`, and the page
  behind does not scroll along), the wheel, the arrow keys, Page Up, Page Down, Home and End. A line has 100
  characters at most, and 140 in the whole window. A code block and a table scroll sideways in themselves.
- **The view follows the end only while the reader is at the end.** Otherwise a line "New below" appears with the
  button "To the end", and nothing moves.

### 6. How an answer is formatted

**A parser of our own for a small subset, in the page, that makes a tree of typed nodes. The templates of Angular
make elements of the tree. Nothing is ever HTML.**

- **The subset:** paragraphs with line breaks, headings, lists with points and numbers up to four levels deep, fenced
  code, quotes, tables, a line `---`, and in a line: code, bold, italic. Also a list item that goes on in the next
  line, and fenced code inside a list item. Everything else is shown as it was written.
- **A link is text:** "the docs (https://example.com)", so no label hides where it leads and nothing can be tapped.
  **A picture is text too.** HTML is shown as the characters that it is.
- **Two bounds.** One pass over the lines and one over the characters of a line, without a pattern that can go back:
  a test counts the steps. And one message makes 2,000 nodes at most; the rest of it is plain text with line breaks.
  512 kB of small code pieces froze a page for 0.8 s without that. A page that is frozen hides a new wait.
- _Not taken:_ `marked` (18.4.5, no dependencies, since 2011). It reads with patterns, so it would need a worker and a
  limit in time. `markdown-it` has six dependencies, `mdast-util-from-markdown` twelve.

### 7. A wait that must be seen: the lane, and the whole window

**The lane gets a list of the waits.** Today it has a count and no name, and the open view covers the tiles, so a new
wait would be one changed digit.

- One row for each session whose status needs the user: its time, its project (with the title where the project has
  more than one session, as the lane names sessions already), and its status with the place, as in the approved
  picture. **Without the wait bar.** The oldest wait is first. A tap, a click and Enter open that session.
- **As many rows as fit, and never a wait that nobody sees.** The page measures it. On the strip of 720 px that is
  five rows, as a guess; the pictures say. When more wait than fit, the list has the oldest ones, then one line
  "and 3 more wait", then **the newest as its last row.** So the wait that just came always has a row. In a window that
  is too low for two rows, the lane has the newest and the oldest only, as "Newest of 6".
- **What B-209 finds:** this list in the place `lane-list`, with its rows and their order. It adds the wait bar, the
  alerts, "Got it" and "Remind me", "done" and "failed" as items, and its own order. It may replace the component.

**A button "Whole window"** lets the view cover the lane too, for a long answer.

- **It is for reading, so it has no right column** (decided after the first pictures: with one it showed no more of a long
  answer than the view beside the lane). What waits says where to answer, and the files end the steps. Running text gets
  lines of 140 characters at most, and code and tables have the whole width. A screen has 1.6 times as much running text
  as beside the lane. Code, a table and short points gain little, because their lines do not get longer: more than that
  needs two columns of text, and Chrome cuts a long code block at the end of a column.
- **B-142 puts its two buttons into the head there,** before the switch. On the strip they make a second row, or need
  short names.
- **One row stays at the top:** the count in its colour, then the newest wait and the oldest one, each with its
  project, its status and its time, and then the names of the session and its controls. With very long names it is two
  rows. With one wait it names that one. It comes from
  the same signal as the list. A tap on a wait opens that session in this place.
- **The label of a demo, its frame, "the hub does not answer" and the notices** stay where the shell has them.
- **Closing:** the button "Close", and Esc. Esc in the whole window goes back to the view beside the lane, and the next
  Esc closes it. The focus returns to the tile. What is below the view is `inert`.
- **The open session has no address.** A page that is loaded again shows the board, and no history has an id.
- **The session ends:** the head says "Ended", one last request, the text stays. **It is taken off the board,** or this
  device may not see it any more: the text goes at once, and the view says "This session is gone."
- **The hub goes away:** the text stays, the head says since when, nothing is asked. A cursor is good after a restart.
- **Closing drops the text** from the memory of the page.

### 8. What keeps the text from getting anywhere else

- **Read only for a request, handed only to its answer.** No field of a class holds an entry. The reader gives entries
  or one word of a list, and never an error: V8 quotes the text in the message of a parse error, and Node the path.
- **The log of the hub** gets one line for each session and word: the word, the name of the source, a PID.
- **No action, so nothing in the audit and the store.** The stream carries nothing of it.
- **`packages/agents/AGENTS.md`:** the status reader still takes six fields and no text. The conversation reader is
  one more file where every field that leaves a log is picked by its name.

### 9. The demo hub

A demo hub reads no log. `apps/hub/src/app/demo-conversations.ts` has invented conversations for the projects of the
mockup. They are lines of a log in memory, and the reader of a real hub reads them: so the route, the limits, the
cursors and the cleaning are the same. A new scene, `open-session`, has them.

| Session of the demo | What its conversation shows |
|---|---|
| gantry, needs an answer | The picture: a prompt, three steps, a text and a question with two choices and their descriptions |
| One that needs an answer, without the question | "The terminal shows the question." |
| tidepool, needs permission | No open call |
| larkspur-api, needs permission | One open call, a command of three lines |
| One that needs permission | Three open calls |
| One that is done | A very long answer, 40 kB: headings, lists, a table, code with long lines |
| One that works | 300 entries, so that "Show earlier" has something to ask for. A frame of the scene adds a step |
| One that failed | The error that ended the turn |
| One with hostile text | A script tag, a link with `javascript:`, a picture from another host, characters that turn the text around, 100,000 characters without a space, a list 50 levels deep, 20,000 small code pieces, a text that looks like a button of the page |
| One of an agent without a reader | `no-conversation`. In the third frame it begins to wait |
| One without a word so far | `not-yet` |
| One that needs permission for a plan | The plan, whole |

### 10. Files, branch and diff stat

The branch is a field of the session. The picture also has "6 files changed" with lines added and removed.

- **The log cannot say it:** it has the calls that edit a file, and not what the file was before.
- **git can, and is not safe to run for a page.** `git diff` in a folder can start programs that the folder names
  (`core.fsmonitor`, a filter, a driver for a diff), and an agent writes in that folder. It can take `index.lock`.
- **So the diff stat is cut.** The view has the names of the files that the turn edited. The numbers want an item of
  their own. B-142 has to answer the same question for "Open the folder".

### 11. What this item leaves for the buttons (B-142)

The place in the right column, the sentence that says where the session runs, and `surface` on the session. B-142
names a session by its id in an action. No path and no command is in the contract.

### 12. Tests

- **No text gets out.** Every text of a made-up log has the mark of `packages/agents/test/recording.ts` (`MARK`):
  prompts, answers, thinking, inputs, results, keys, the `credential` field, a line that is no JSON. One integration
  test starts a real hub in a throwaway home with such a session and four devices: a browser here, a browser without
  `content`, a browser elsewhere, and the command line. The first gets the mark in its answer, which proves that the
  test can see it. Then the mark is looked for in the log of the hub, every file of its state folder, every message
  of every stream, and every answer to the other three. The same after requests that go wrong: a reader that throws
  an error with the mark in its message and its path, a log of half lines, an answer that its schema refuses.
- **The tiles stay quick, by what it means and not by a clock** (B-136), with made-up files and the made-up clock:
  (1) a read of a view never returns, and the status reader of the same profile still reads and tells its changes;
  (2) that request is `not-now` at its limit, and the next one at once; (3) with five requests at once, one read is
  open; (4) between two times that the reader gives the thread back, it has parsed 256 kB or one line: counted by a
  function that is handed in.
- **The limits** of decision 1, each at its edge, and each row of the facts above as a made-up line.
- **The page:** the parser with a table of texts, its steps and its nodes; the sentences and the table of what is
  lit; the hostile conversation in the real page, where `scripts/smoke-page.mjs` fails on a request to another host,
  on what the content policy reports, and on an element that the text named.
- **Two journeys:** open with one tap, switch, whole window, Esc twice; and a wait that comes while a view fills the
  window, which the line names.

## Choices that were taken

Each can be changed later, and loses nobody's data.

1. A `GET` with a checked query, a plain cursor, and `no-store` on every answer of the API.
2. Reading in the thread of the hub, in slices. No worker, no process, no cache.
3. The page asks every 2 s while a view is open, with brakes. Nothing new on the stream.
4. Only a signed-in browser on this machine gets a conversation.
5. Opening a conversation is not written into the audit.
6. A parser of our own. No link and no picture in an answer.
7. The open session has no address.
8. The diff stat and the durations are cut. The names of the edited files are shown.
9. Thinking, results of tools and helpers are not shown, and the view says so.
10. A command and a plan are shown whole. They can hold what the owner typed.
11. The lane gets a plain list of the waits, before B-209.

## Open question for the owner

**A view that nobody closes shows a conversation on the screen for as long as the page is open.** That may be a
conversation of a client, on a screen that others can see.

- **A.** It stays until it is closed. This is what gets built if nobody answers.
- **B.** It closes itself after ten minutes without a touch, a key or a scroll.
- **C.** B, and the time is a setting.

Advice: **A now.** The owner opened it, on his own desk, and a view that closes while he reads a long answer is the
worse fault. B is a few lines later, when a week of real use shows that views are left open.

## Risks

- **The view is as late as the log.** In a terminal on Linux a question and the text before it were not there until
  they were answered. The view says so in a sentence, and cannot show them. On Windows the question was there.
- **"Open right now" can be read as the call that waits,** when a helper waits or the log is late. The sentence above it
  says where to look.
- **A rewind is not followed.** Messages that the user took back stay in the view, in the order of the file.
- **A session without a start time of its process** is another session after `/clear`, so its view says "gone".
- **Not seen:** VS Code, the desktop app, the fields of a call on Windows, and a compaction that starts by itself. A
  tool or a line that is not known becomes "Used <name>" or nothing, and breaks nothing.
- **Four profiles and a view are five reads at once,** and Node has four threads for files. Four that hang stop the
  hub. They hang only on a disk that does not answer, and a profile on a network is not read. B-208 set no limit on
  the number of profiles.
- **Nothing is measured on Windows,** where a scanner looks at every file that is opened.
- **CI.** `Windows, checks` has 600 s and took 417 s on #82. This item adds some 40 to 60 s, as a guess. Each group
  reports the time of that job. Above 520 s the orchestrator splits the job before the next group.

## What has to be checked on the real machine

By the owner, on Windows, before it is merged: the pictures; a real session in a terminal, in VS Code and in the
desktop app, opened with one tap, at a permission and at a question; a long answer read with a finger on the Xeneon;
a wait that arrives while a view fills the window; and a log of some hundred megabytes.
