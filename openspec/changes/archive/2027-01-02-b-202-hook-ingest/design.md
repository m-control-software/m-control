# Design

## Context

Written against `main` as it was going to be after #90 and #93 (`origin/b-142-buttons-of-an-open-session`): contract version
11, three routes for a session, `isAction()` in `apps/hub/src/adapters/api.ts`, and a `Source` that answers two more
questions. Where this builds on them is marked **(#93)**.

What the code and the rules say today:

- **A credential that the hub issues is in no file** (`docs/architecture/constraints.md` §3), and the proof of the hub is
  sent to nobody (`packages/core/src/hub-channel.ts`).
- **Only this account can use the local channel,** and it already hands out what a client begins with: the credential of
  `mctl`, in memory and until the hub stops.
- **Every `POST` with a scope is an action** **(#93)**: one run for each key, its answer kept for a day, one record in
  the audit.
- **A status comes from the table only** (`packages/agents/src/status.ts`), from facts that a source gives. A hidden wait
  is the worst mistake.
- **The port of the hub can change** between starts, and a stopped hub leaves it free for any program of any user.
- `tools/agents/agent-status/hooks/claude-session-hook.js` starts PowerShell to find a process: 3.5 to 5.4 s.

What the agents do, from their public documentation. Checked on 2027-01-02; a page that the fetch served from a
stored copy has the date of that copy.

| Fact | Where | State |
|---|---|---|
| Claude Code has 35 events. Handlers: `command`, `http`, `mcp_tool`, `prompt`, `agent` | `code.claude.com/docs/en/hooks`, live | Confirmed |
| A `command` with `args` is started without a shell. It came with version 2.1.139 | same, and the changelog, live | Confirmed |
| `SessionStart` takes only `command` and `mcp_tool` | same | Confirmed |
| `PermissionRequest` runs when Claude Code is about to ask, **or would refuse a call because nobody can be asked** | same | Confirmed, and seen |
| `PermissionRequest` has `tool_name` and `tool_input`, and **no id of the request and no `tool_use_id`** | same | Confirmed |
| Standard output of a `PermissionRequest` hook is read as its decision; of `UserPromptSubmit` and `SessionStart` it goes into the context | same | Confirmed |
| `Notification` has `notification_type`: `permission_prompt`, `idle_prompt`, `elicitation_dialog`, `agent_needs_input` and ten more. `permission_prompt` comes after about six seconds of waiting | same | Confirmed for that one. What the others mean is not on the page: see decision 8 |
| `Stop` does not run after an interrupt; `Interrupt` and `StopFailure` do. `Interrupt` needs version 2.1.335 and is about the main chat only | same | Confirmed |
| Default time limit 600 s; `SessionEnd` 1.5 s. A hook that fails or cannot start does not block | same | Confirmed |
| `allowManagedHooksOnly` blocks the hooks of the user, of a project and of plugins | same | Confirmed |
| An `http` hook takes a header from a variable only with `allowedEnvVars`; its failure does not block | same | Confirmed |
| A changed settings file is "normally" picked up while Claude Code runs | same | Confirmed by the page, not tried |
| Copilot CLI: `~/.copilot/hooks/*.json`; `http` needs HTTPS, plain `http` only to this machine with `COPILOT_HOOK_ALLOW_LOCALHOST=1`, and never for `preToolUse` and `permissionRequest`; it also reads `.claude/settings.json` of a repository. **Its `permissionRequest` runs before its own rules are checked,** so it says nothing about a wait. A payload in its own format has no name of the event | `docs.github.com/en/copilot/reference/hooks-reference`, copy of 2026-10-27 | Confirmed for that date |
| Grok Build: `~/.grok/hooks/*.json`, handlers `command` and `http`; reads Claude's and Cursor's hook files "as well"; sets `GROK_HOOK_EVENT`, `GROK_SESSION_ID` and two more for every hook. **Its payload has other names:** `hookEventName`, `sessionId`. It has no event for a request. How to turn that reading off is not on the page | `docs.grok.com/build/features/hooks.md`, copy of 2027-01-02 | Confirmed |
| Cursor's format, which the Agents window of Grok Build has: `~/.cursor/hooks.json`, handlers `command` and `prompt`, no `http`. **Every payload has `user_email`,** `cursor_version` and `hook_event_name`, and the id of the chat is `conversation_id`. The page does not say which event comes when it waits; the environment has `CURSOR_VERSION` and also `CLAUDE_PROJECT_DIR` | `docs.grok.com/build/agents-window/hooks.md`, copy of 2027-01-01 | Confirmed |
| Codex: `~/.codex/hooks.json`, 14 events, handlers `command` and `mcp_tool`, no `http`; a hook runs only after the user trusted it in Codex, again after each change. No field names the harness. The names of the fields are those of Claude Code, and its hooks of a helper have the id of the chat | `learn.chatgpt.com/docs/hooks.md`, copy of 2027-01-01 | Confirmed; **how to tell Codex from the payload is not** |

## Goals / Non-Goals

**Goals:** one way from a hook of any agent to the hub that keeps every rule above; a rule for what an event may do
that cannot hide a wait; nothing personal on its way or at rest.

**Non-Goals:** everything in the table "What this part leaves out" of `proposal.md`.

## Decisions

### 1. Every hook goes through one program. No hook of the type `http`

An agent runs `node <home>/.m-control/app/launch.js --hook apps/hook/report.js <harness>`. `launch.js` and `--hook` are
as ADR-0016 left them.

Why not `http` where an agent has it, as the item says:

- **The credential would be in the settings file of the agent,** which every tool of the user reads and which people
  paste into issues. Through a variable it would be in a profile script instead. Both break the rule that a credential
  of the hub is in no file.
- **The address would be in that file too,** and the port changes. Only the hub knows the new one, and only the CLI may
  write hooks (ADR-0015).
- **An `http` hook posts the whole payload,** the prompt, the input of a tool and, for Cursor, the mail address of the
  user, **to whoever has the port.** A stopped hub leaves the port to any program of any user of the machine. The
  program asks first who is there.
- It would cover little: Claude's `SessionStart` takes no `http`, Copilot needs a variable and refuses it for
  permissions, Codex and Cursor have none.

### 2. The credential comes over the local channel, each time

The program reads the proof from `hub.json`, sends `{"command":"hook"}` on the channel, and believes only an answer
with that proof. The answer has a credential with `ingest` alone and the port. Then one `POST`. It does not ask
for `status` first, as `mctl` does before a command: this command holds nothing secret, and the event goes out only
after the proof.

- **Where it lies:** in the memory of the hub and, for some milliseconds, of the program. In no file, argument or
  variable.
- **Who can read it:** whoever can use the channel: this account and an administrator. That program can already ask for
  the credential of `mctl` and for a code for a browser, which can do more.
- **How it is withdrawn:** it ends with the hub. Nothing stored has to be removed, so `mctl hub devices` does not list
  it, as it lists no open code.
- **What a thief can do:** send events. By decision 4 that can make a tile say "probably waits", and nothing else: it
  reads nothing, hides no wait, ends no session, starts nothing.

Alternatives:

- **The event itself over the channel, and no route.** One round trip less, and no credential at all. Not taken: ADR-0015
  makes a hook a client of the API with a scope, and B-214 has to wait for an answer, with the checks of the gate. The
  channel takes 1 kB and a few commands on purpose, and the body would be checked by a second piece of code.
- **A credential in a file of the state folder,** readable by the user only. Simple, and it breaks the rule for nothing:
  the channel is already there.
- **One stored device for hooks in `devices.json`.** Then its credential would have to be somewhere for the program.

### 3. The program takes words by their shape, and the hub knows what they mean

The program knows three places in a payload: the name of the event, the id of the session and the type of a notification.
What they are called is a table with one line for each harness, because it differs: `hook_event_name`, `session_id` and
`notification_type` for Claude Code, and other names for Grok Build and its Agents window. Only Claude's line is in it now.
It sends each only when it is letters, digits, `_`
and `-`, 128 at most. The contract has the same shape, as a pattern. What `PermissionRequest` means is a list in
`packages/agents`, next to the reader of that agent.

So the program needs no change for a new event, a prompt can never be in a field that is sent, and the hub checks
again what the program checked: a body is what a stranger sent.

The harness is the word in the command, unless the environment or the payload says that another agent runs it:
`GROK_HOOK_EVENT` or `GROK_SESSION_ID`, `CURSOR_VERSION`, or a field `cursor_version`. Then nothing is sent, until
B-205 brings the events of that agent.

Alternative: the program maps every agent's event to a word of m-control. Not taken: each new event of an agent would
need a new program, and the lists would be in a file that may import nothing and is tested less.

Limits: 1 MB of input, 1 kB of body, 300 ms for the channel, 500 ms for the `POST`, 1 s in all, then `process.exit(0)`.
The entry in the settings gets a time limit of 5 s, so that the agent ends a program that cannot end itself.

### 4. What an event may do: add a wait and name its kind, and nothing else

The files stay the base. In `packages/agents`, hook facts are applied to a reading before the table, so a status
still comes from the table only:

| The files say | A hook says | The tile |
|---|---|---|
| A request of a kind they do not know, or a dialog | asks for a permission, or for an answer | Waits with that kind, as sure as the request of the files. Also where the dialog would count as a menu |
| Nothing is open | that somebody is waited for | Waits, "probably", until the next news |
| Nothing is open | only that the agent asks | As the files say: nobody may be there to answer |
| Whatever they say | anything else | As without it. No event ends a wait |

So each agent gives two lists of events that ask: those that name a kind, and those of them that may add a wait. That came
from the recording (decision 8), and the owner's yes to question 2 stands: a hook alone may make a tile wait, marked
"probably".

- **A lie** can make a calm tile say "probably waits". It cannot make a waiting tile calm.
- **A late event** counts from when it arrived: the hub takes no time from an event. Tried 15 times with an answer 5.9 to
  6.6 s after the prompt: no notification came after the answer, and three came within 50 ms of it. When the hub reads the
  answer after the event, the mark goes with the request. When it has read it before, **an event adds nothing for 5 s:** it
  was about that request. 5 s is the time limit that part 2 gives a hook, and both are one number (`HOOK_LIMIT_MS`).
  The limit is on the event and never on a wait: nobody can tell a long real wait from a wrong one. What it could take
  away is a second real wait that was open at the same time and that the files miss. Claude Code shows one prompt at a
  time, its file has the next one 109 ms after the answer, and a helper that asks while the chat is idle is in the file too
  (`two-requests`, `helper-in-background`).
- **What is left:** a mark without an end is possible only when the hub never read the real wait at all, or when a program
  of the user sends a made-up event.
- **An event is about what is open when it comes.** A turn that began and asked between two reads is no news after the event.
  Both are decided without the clock of the day where it can be: a model with random order found that a clock that is set back
  hid a wait. Only the first read after an event has to compare times; what is new in the next one has happened after it.
- **Two requests:** an event has no id, so the hub holds at most one wait of each kind for a session by hooks. The
  number of open requests is not told (left out, see `proposal.md`).
- **"An event never changes the text of an open request and never closes the request of another hook"** holds because
  no text is kept and no event closes anything. B-214 gives each request an id of the hub and binds the answer to it.

The join is the id that the agent gives its session, `agentId` of `Parts`, across the profiles of that agent. No PID:
the parent of the program is the agent only when no shell is between them, and the id is exact.

Alternatives:

- **Only name the kind.** No false "probably waits" ever. Not advised: the wait that the files do not show, seen in auto
  mode, would stay hidden where a hook knows it. This is open question 2.
- **Hooks as a full second source,** which also says "working", "done" and "ended". Then a late `Stop` hides a wait, and
  two clocks decide one status. The files say all of it within a second.
- **A session from a hook alone.** For Claude it would double the tile of the files. B-206 decides it for Codex.

### 5. A hook event is no action

`isAction()` **(#93)** gets the exception `scope !== 'ingest'`, and the start check of the hub that refuses an action
without a key does not apply to it. Otherwise every event would write a key, an answer and an audit record: some
thousand rows on a busy day, in a table that is there to say who approved what. Nothing is lost: an event twice is an
event once (decision 4).

### 6. Where the code goes

| What | Where | Why |
|---|---|---|
| The program | `apps/hook/report.js`, CommonJS, no `package.json` | A version is made from `apps`, `packages`, `tools` and the launcher; a tool needs a manifest. `launch.js` loads it with `require` |
| Rule for it | `scripts/boundary-rules.mjs`: `apps/hook/` imports Node built-ins only | The item asks for it |
| `HookEvent`, `HookEventTaken`, the route | `packages/contracts/src/hook-event.ts`, `routes.ts` | |
| Hook facts, and what they do to a reading | `packages/agents/src/hook-facts.ts`, pure; `Sources` takes an event and tells at once | Next to the table |
| Claude's lists | `packages/agents/src/claude-events.ts` | Next to its reader |
| The waiting events, the counters | `apps/hub/src/app/hook-events.ts` | A use case |
| The command `hook` | `packages/core/src/hub-channel.ts`, `apps/hub/src/adapters/channel.ts` | |
| `mctl hub hooks try` | `apps/mctl/src/commands/hub-hooks.ts`; `withDemoCommands()` of core stays as it is, because hooks have no demo | |
| The program in a version | `scripts/install.mjs` | It copies named files only, and would have left the program out |

`try` cannot learn from the program whether an event arrived, because that prints nothing and always ends with 0. So the hub
counts the events of the harness `test`, and says the number in its `status` on the channel. It is also how `try` tells a hub
from before.

The program copies from core how the channel of a state folder is named. A test gives both the same folders and
compares the names, on Windows and on Linux.

### 7. The 200 ms, and who measures them

`mctl hub hooks try` starts the program five times exactly as an agent does, with the harness `test`, which the hub
answers and drops. It prints the middle and the slowest time. It needs no agent and no allowed hook, so it runs on the
machine where the policy blocks Claude's.

- **CI, both systems:** the program ends within its second with a hub, without one and with one that hangs; no number
  below that is asserted, because a shared runner is no measure.
- **The owner, on the machine that counts:** `mctl hub hooks try`, with the hub running and stopped. Below 200 ms in the
  middle is the "Done when" of the item.
- If it is above: most of it is the start of Node. Then the entry for Claude gets `async: true`, so that the agent does
  not wait, and the order of two events is not sure any more. That would be decided then, with the numbers.

### 8. The recording

- **What:** for each of seven events that say anything about a wait or the end of a turn, the three words that the program
  would send, the sorted names of the fields of the payload, without a value, and the distance in time to the lines of
  the session file and of the log around it. Together with them, because the rule is about their order.
- **How:** `scripts/record-claude-sessions.mjs --part=hooks`. It starts Claude Code with `CLAUDE_CONFIG_DIR` set to a
  folder that it makes and that is empty, puts one hook entry there, and so changes no setting of the user. As for
  B-133, it makes every value new: ids are stand-ins, times are distances, words come from lists. No raw payload is
  written at any moment.
- **Where:** Linux, with the real Claude Code and the made-up service that B-203 was attacked with, by the session that
  builds this. **Not on Windows:** the one Windows machine blocks the hooks. What differs there is the paths, and no
  path is taken. That gap stays open until a Windows machine runs hooks.
- **Who proves that nothing personal is left:** `pnpm leaks`, which gets a rule for each field of the new kind of line,
  as it has for B-133, and the verifier, who reads the file: it is some dozen lines.
- **It decides four things before any code:** whether `session_id` of a payload is the `sessionId` of the session file,
  which the join assumes; what the notification types mean; whether a permission in auto mode runs
  `PermissionRequest`; and whether anything says that a permission was given. If the recording contradicts the
  delta of `claude-sessions`, the delta is corrected on the branch, and the owner is told.

**What it said** (14 situations, `claude-code-sessions-linux-hooks.jsonl`; what was only tried is marked):

| Question | Answer |
|---|---|
| Is `session_id` the `sessionId` of the file? | Yes, for a helper too: it has the one of its chat |
| What do the types mean? | `permission_prompt`: a prompt stands for 6 to 7 s, also that of a question. `agent_needs_input`: the dialog of auto mode, just as late. `idle_prompt`: nobody is asked anything (tried). `elicitation_dialog` was not seen |
| A permission in auto mode | A call that is let through: no event but `PostToolUse`. A prompt that a rule of the user forces: `PermissionRequest`, and the file shows it at the same moment. When the check cannot run: a dialog and then prompts, **none with `PermissionRequest`.** The check itself, with a yes or a no, was not seen: the made-up service cannot give its answer, and none was forged |
| Does anything say that a permission was given? | No. The file says `busy` within 50 ms, and `PostToolUse` comes when the tool has finished |

And three things that nobody had asked:

- **`Stop` comes while a helper still waits,** in the recording twice. So the end of a turn ends no wait. In the check of
  this item `PermissionDenied` went too, for the same reason: it is about one call, no recording has it, and where a person
  was asked the files say that it is over. With it the whole idea of an event that says "has moved on" is gone.
- **`PermissionRequest` comes when nobody is asked.** In `claude -p` the call was refused by itself, the file said `busy`
  before and after, and no event said so until the turn ended. As first proposed, the tile would have waited all that time.
- **`PermissionRequest` comes for a question,** and so does `permission_prompt`. The file says `input needed` then, and it
  counts. Only where a file shows a wait without a kind could a question be called a permission. That was not seen. No cheap
  rule closes it: the one word that would help is the name of the tool, and that stays in the program.

## Risks / Trade-offs

- **A permission that is given in auto mode may leave "probably waits" until the turn ends.** → The recording does not show
  it: where somebody was asked, the file said so and said when that was over. What the check of auto mode does with a yes was
  not seen. `PermissionRequest` adds nothing, so it could come from a notification only.
- **The environment of an agent is inherited.** A Claude Code that is started in a shell of Grok Build can have the variables
  by which the program tells Grok. → Nothing is sent then, and the files say all of it as before.
- **A hook runs with the environment of its agent,** which can send HTTP through a proxy. → The program uses no agent of Node
  that reads it, and a test has such a proxy.
- **A program that an agent starts some times in every turn can look wrong to a security product** on a managed
  machine. → It starts nothing, opens one pipe and one connection to this machine. O-9 shows the owner of the
  organization the file.
- **An older Claude Code may ignore `args`** and run `node` alone with the payload on standard input, which ends with
  a syntax error and no effect. → It is 2.1.139. Part 2 refuses below it.
- **Vendor pages change fast,** and four of five were stored copies, also when they were read again before the code.
- **The name of the channel is computed twice.** → The test of decision 6.

## Steps for the owner

None to merge this part. After an install of a version that has it, on the machine that counts:

1. `mctl hub status`. You should see that a hub runs.
2. `mctl hub hooks try`. You should see "the hub took the event" and two times. Say both numbers.
3. `mctl hub stop`, then `mctl hub hooks try`. You should see "no hub runs", a time far below a second, and the prompt
   back at once. Then `mctl hub start`.

With a real agent on Windows nothing can be checked there while the policy stands.

## Open questions for the owner

**Both are answered, on 2027-01-02:** the first one with C, parts 1 and 2 now, and the second one with A, yes. What follows is
what was asked.

### 1. What of B-202 is built now?

Nothing in B-202 changes what the board shows on the machine that you use, because its Claude hooks are blocked and
the other agents have no tiles yet.

| | What happens | What it leads to |
|---|---|---|
| **A. Nothing yet** | You approve this design. B-204 (Copilot) and B-205 stop waiting for B-202 and start from files. This part is built with the first item that needs a hook: B-214 when O-9 is asked, B-206 if Codex is wanted, or B-205 if Grok's waits turn out to be in hooks only | The next weeks go to tiles that you will see. The design waits, and its first task reads the vendor pages again |
| **B. Part 1 now** | One item of size M, like B-203. You get `mctl hub hooks try` and nothing on the board | The security part is built and attacked while it is fresh; every later agent plugs in. One night that shows nothing |
| **C. Parts 1 and 2 now** | Two items of size M. Also `install`, `remove`, `status` for Claude | On your machine `status` says "blocked by policy", and `remove` takes the old, dead hooks out of your settings. On a machine without the policy the tile names the kind of a wait at once |
| **D. The item as written** | C, and `http` hooks, the count of requests in the contract and the page, and the hooks of every agent in one go: at least three items of size M | Not advised: decision 1, and the count has no source yet |

**Advice: A.** B if you want the ground laid before B-214.

### 2. May a hook make a tile wait on its own word?

| | What happens | What it leads to |
|---|---|---|
| **A. Yes, as "probably waits"** | When a hook says that the agent asks and the files show nothing, the tile waits, marked as not sure, until the files or a hook say something new | A wait that the files miss is shown. Now and then a tile may say "probably waits" for the rest of a turn after you have answered |
| **B. No, it only names the kind** | A hook changes a tile only when the files show that something is open | Never a false wait from a hook. A wait that the files miss stays hidden, as today |

**Advice: A.** A false "probably" costs a look; a hidden wait costs the time that the agent stands still.
