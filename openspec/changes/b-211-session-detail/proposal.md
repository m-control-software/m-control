# Proposal

## Why

A tile says who waits, for how long and where. It does not say for what. To know what a session is doing, the owner
has to find its window. B-203 left the text of a session to this item, and the owner decided on 2027-01-01 what
opening a session shows. From now on the hub reads the text of his conversations, some of which belongs to clients,
so most of this change is about where that text may go: to one answer for a signed-in browser of this computer, after
a tap, and nowhere else.

## What Changes

- **A tile opens its session,** with a tap, a click or Enter, and so does a name in the lane. Until now a tile was no
  control.
- **The view opens with the steps of the last turn in short, and the last answer or question of the agent in full.**
  A switch shows the whole conversation. A button lets the view fill the whole window.
- **The project, the title and the branch are there in full.**
- **A new wait is seen at once while a view is open:** the lane stays, and in the whole window one line takes its
  place.
- **One new route, `GET /api/session-conversation`,** for a device with `content` on this machine. A `GET` can have a
  checked query now. Every answer of the API says `no-store`.
- **New shapes in the contract for a conversation,** without a word of Claude Code: what somebody said, what the agent
  called, how a call ended, a note. The chat of Phase 3 uses the same.
- **The reader of Claude Code reads a part of a log for a request,** with limits in bytes, entries and time. It keeps
  nothing. The status reader of B-203 does not change, and still takes no text.
- **The text of a message is shown as text.** A small parser of the page formats it. No HTML, no link, no picture.
- **A demo hub has invented conversations,** one of them hostile.
- **Not in it:** the buttons (B-142), writing to a session (Phase 3), the diff stat (cut, `design.md` decision 10),
  thinking, what a tool gave, and the work of helpers.

## What a user notices

| Situation | Today | After |
|---|---|---|
| A tap on a tile, or on a name in the lane | Nothing | The session opens in the place of the board. The lane stays |
| A session that asked a question | "Needs an answer" | The steps of the turn, and the question with its choices, lit |
| A session that waits for a permission, in VS Code or the desktop app | "Needs permission" | "Wants to run: …", lit |
| The same in a terminal | "Needs permission" | "Needs permission. The terminal shows for what." The log has the call only after the answer |
| A session that is done | "Done" | The steps, and the answer in full, formatted |
| A session that works | "Working" | The steps so far, a new one within two seconds. An answer appears when it is whole, not while it is written |
| A long answer | — | It scrolls with a finger, with two buttons and with the keys. "Whole window" gives it the window |
| A wait arrives while a view fills the window | — | The line at the top shows the count and the wait at once |
| A session without a log, or of an agent without a reader | — | One sentence that says so |
| The page is loaded again | — | The board. No conversation without a tap |
| A browser on another machine, later | — | No conversation, whatever the session allows |

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub-api`: a `GET` with a query; the route for the conversation of a session and who gets it; the shapes of a
  conversation; `no-store`.
- `hub`: what the hub does with the text of a conversation, and that a view never holds up the reading of sessions;
  the conversations of a demo; the trial of a version.
- `claude-sessions`: a part of a log is read for a conversation, with its limits; what leaves a log for it. The rule
  of six fields is narrowed to the status.
- `agent-sessions`: a source can give the conversation of a session.
- `dashboard`: a tile opens its session; the view, the whole conversation, the whole window, how text is shown, and
  what happens when the session or the hub goes.

## Impact

- `packages/contracts`: `conversation.ts`, a `query` on `GetRoute`, one route, a new `CONTRACT_VERSION`.
- `packages/agents`: the conversation of a log (pure), the windows of a log, one more function in `node/logs.ts`, and a
  way from the id of a session to its source. `AGENTS.md` there gets the second half of the rule for a log.
- `apps/hub`: `api.ts` checks a query and hands the device to a function; a use case for conversations; demo
  conversations; `check.ts`; one new word for the log.
- `apps/dashboard`: a folder `session/` with the view, the sentences and the parser; `Hub` gets a method; tiles and
  the lane open; the kitchen sink.
- `scripts/measure-sessions.mjs`, `scripts/smoke-page*.mjs`, `scripts/ui-shot.mjs`, two journeys.
- No change of the store, of `mctl`, of `agent-status`, or of the model and the table of statuses.
- It is built on top of B-208 (#87): a session belongs to a profile, and its log is looked for in the folder of that
  profile.
- `BACKLOG.md`, by the orchestrator: the diff stat leaves this item.
