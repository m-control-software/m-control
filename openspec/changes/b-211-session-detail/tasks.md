# Tasks

This is the plan for the implementer. The proposal stops here first: nothing below is built before the owner has
answered `design.md`, "Open question for the owner", or left it at A.

A test comes first in each task, and is seen failing. Each group leaves the branch green for the steps that it names,
and is pushed by itself. `design.md` has the decision behind each task. Build on `main` after B-208 (#87) is merged.
No task changes the store, `mctl`, `agent-status`, the model of B-201 or the table of statuses.

Run one step with `pnpm verify --only=<step>`. After each push, note in the pull request how long the job
`Windows, checks` took (600 s is its limit, 417 s on #82). Above 520 s, stop and tell the orchestrator.

## 1. The contract

- [ ] 1.1 `packages/contracts/src/conversation.ts`: `ConversationEntry` with its four kinds, `SessionConversation`,
      and the query of the route, as decision 3 and the delta of `hub-api` say. Every field always present; what the hub
      sends is a `z.object`, the query a `z.strictObject` of texts. Samples in `packages/contracts/test/samples.ts`: one of
      each kind, a `call` that asks, an answer for each word of `readable`, a `reset`. Tests: the limits of an entry
      (`tool` 80, `about` 300 and one line, text 512 kB), a kind that is not in the list is not valid. Verify:
      `pnpm vitest run packages/contracts test/contracts`
- [ ] 1.2 `packages/contracts/src/routes.ts`: `GetRoute` gets an optional `query`; the route `sessionConversation`,
      `GET /api/session-conversation`, scope `content`. `scripts/contracts-schema.mjs` writes the parameters into
      `openapi.json`. Raise `CONTRACT_VERSION`, run `pnpm contracts`. Tests: the list of public routes is as before;
      the parameters are in the description. Verify: the same command, and `pnpm verify --only=contracts`

## 2. The reader, in `packages/agents`

- [ ] 2.1 **First, what the recordings do not have.** Run the real Claude Code 2.1.358 here on Linux in a throwaway
      home with a made-up key and a made-up service, as the attack on B-203 did, and note in the pull request, as names
      and kinds and never as content: the fields of a call and of a result; the fields of the input of `Read`, `Edit`,
      `Write`, `Bash`, `Grep`, `Glob`, `AskUserQuestion` and `Agent`; whether the time of a line is when it happened; what
      a compaction leaves; where the lines of a helper are. Where it differs from the table of `design.md`, "What was checked, and how",
      correct the table of decision 3 and say so. If it cannot be run, stop and say so.
- [ ] 2.2 `packages/agents/src/claude-conversation.ts`, pure: lines to entries, as decision 3 and the deltas of
      `claude-sessions` say. The table from the name of a tool to `does` and to the field of `about` is here and nowhere
      else. Tests on the lines of both recordings through `lineOf()` of `packages/agents/test/recording.ts`, extended by
      the fields of 2.1: one test for each row of the table; a tool that nobody knows; a field of another kind; one
      answer in three lines; Esc; a denied call; an error that ended a turn; a helper; a file inside and outside of the
      folder of the session, with `\` and with `/`; the cleaning of text; the order by time. **With `MARK` in every other
      value and key, and in the `credential` field, no entry and nothing that is thrown has it.** Verify:
      `pnpm vitest run packages/agents/test/claude-conversation.test.ts`
- [ ] 2.3 `packages/agents/src/claude-conversations.ts`: the windows of decision 1 over files that are handed in, with a
      function that is handed in for giving the thread back. Tests with made-up files, one for each limit at its edge:
      2 MB parsed; a line of 1 MB and one byte; a line above 16 MB; 200 entries; 1 MB of text, with the latest entry
      kept; a last line without its end; a line that is no JSON; forwards from a place, and nothing new without a read;
      a file that is shorter than the place, a place that is no start of a line, another log for the session, a log that
      is gone. **Between two calls of the function for giving back, at most 256 kB or one line is parsed.** What comes out
      for a fault is one word of the list. Verify: `pnpm vitest run packages/agents/test/claude-conversations.test.ts`
- [ ] 2.4 Finding the log: share the rule of `ClaudeLogs.find()` with the new reader, which keeps its own memory by
      session. Tests: found while the session file says `busy`; only in the folder of its profile; a link is not opened;
      the tests of `claude-logs.test.ts` pass unchanged. `packages/agents/src/node/logs.ts` gets `readAt(folder, name,
      from, bytes)`; integration tests on a temporary folder in `claude-node.int.test.ts`: a file of 300 MB made with a
      hole, a file that grows between two reads, and on Windows a log that another process has open for appending.
      Verify: `pnpm vitest run packages/agents`
- [ ] 2.5 `Source` gets an optional `conversation()`, and `Sources` gets `conversationOf(id, place)`, which finds the
      source that holds the id. One read open at a time, four that wait, the limit of 2 s, and a read that has not
      returned keeps its place: here, so that every source gets it. Tests with the made-up clock: the four points of
      "The tiles stay quick" in decision 12; a source without `conversation()`; an id that nobody holds; a reader that
      throws an error with `MARK` in its message; a hundred requests change no status and no time of a session.
      `packages/agents/AGENTS.md`: the second half of the rule for a log. Verify: `pnpm vitest run packages/agents`,
      `pnpm mutation --only=agents`

## 3. The hub

- [ ] 3.1 `apps/hub/src/adapters/api.ts`: the query of a `GET` is checked for every route, a function of a route gets
      the device and the query, and every answer says `no-store`. Tests in `api.test.ts` with routes of their own: a
      name that is not declared, a name twice, a value of the wrong shape, a query for a route without one; no message
      and no line of the log has what was sent; the gate still decides by the function that Hono runs. Verify:
      `pnpm vitest run apps/hub/test/api.test.ts`
- [ ] 3.2 `apps/hub/src/domain/view.ts`: `mayReadConversation(device, session)`, on this machine and with the session
      in its view. `apps/hub/src/app/conversations.ts`: the use case. It asks the board, then the sources or the demo,
      seals and opens the cursor (one more kind in `adapters/cursor.ts`, bound to the device and the session), and
      throws `Refused` with `NOT_FOUND` for everybody else. Tests: each scenario of "Only a device on this machine with
      the scope content gets a conversation"; a cursor of another device, of another session and of another run is a
      `reset`. One word for the log, `session-conversation-not-read`, with a word of the list, the source and a PID.
      Verify: `pnpm vitest run apps/hub`
- [ ] 3.3 `apps/hub/src/app/demo-conversations.ts` and the scene `open-session`, as decision 9 says: invented, the
      same in every run, through the same limits and cleaning. `compose.ts` gives a demo hub these and a real hub the
      sources, never both. `apps/hub/src/check.ts` reads one made-up log, for a device with `content` and for one
      without. Tests: the delta of `hub`, "A demo hub has made-up conversations" and "The trial of a version tries a
      conversation". Verify: `pnpm vitest run apps/hub test/hub-demo.int.test.ts`
- [ ] 3.4 `test/hub-conversation.int.test.ts`, with a real hub in a throwaway home: the test of decision 12, "No text
      gets out", with three devices and the three requests that go wrong; and a log that hangs, made with a FIFO on
      Linux, while the session file of the same profile changes and the stream tells it. Verify:
      `pnpm vitest run test/hub-conversation.int.test.ts`, and on Windows by CI

## 4. The page

- [ ] 4.1 `apps/dashboard/src/session/markdown.ts`, pure: the parser of decision 6, text to a tree of typed nodes, with
      a counter of its steps. Tests: a table of texts for each form; a link and a picture are text; HTML is text; the
      hostile texts of decision 9; **the steps are at most a fixed multiple of the length,** for each of them at 1 kB,
      10 kB and 100 kB. Verify: `pnpm --filter @m-control/dashboard test`
- [ ] 4.2 `apps/dashboard/src/hub/conversation.ts` and a method of `Hub`: ask, ask for older, follow. It holds the
      entries of the open view and nothing else, and drops them on close, on `gone`, and when the stream ends with 4401
      or 4403. Tests with `fake-hub.ts`: no request before a view is open; every 2 s and at once on a change of the
      session; none while the tab is hidden or the hub does not answer; a `reset` replaces everything; a result joins
      its call by the id; `hub-model.test.ts` with a view that opens and closes in random order. Verify: the same
      command
- [ ] 4.3 `apps/dashboard/src/session/words.ts` and `steps.ts`: entries to the steps of decision 4. Tests: each sentence;
      calls of one kind in a row; a command with each outcome and without a time; `other`; a permission with and
      without its call; the last prompt that is not there. Verify: the same command
- [ ] 4.4 The view, in the place `over-board` of `mc-shell`: the head with the names in full, the steps, the last
      word, the right column, the sentences for a conversation that cannot be shown. A tile and a name in the lane
      open it; a tile looks as a control (`tile.css`, `tile.ts`). Close and Esc, the focus back on the tile, `inert`
      below. Every state on `#/kitchen-sink`, a line in `pages.ts`. Verify: `pnpm --filter @m-control/dashboard test`,
      `pnpm build`, `pnpm look`, `node scripts/smoke-page.mjs`
- [ ] 4.5 The whole conversation and the switch: "Show earlier" without a jump, "New below", the buttons "Up", "Down"
      and "To the end", the keys, code and tables that scroll sideways. A check of the real page in
      `scripts/smoke-page-session.mjs`: the line under the pointer stays when older ones arrive; the last line of a long
      answer is reached with the button alone and with the keys alone in 2560 × 720; the hostile conversation makes no
      request to another host, nothing that the content policy reports, and no element that the text names. Verify:
      `node scripts/smoke-page.mjs`
- [ ] 4.6 The whole window: the line at the top from the signal of the lane, Esc in two steps, the marks of a demo and
      of a hub that does not answer. Verify: the same, and `pnpm look`

## 5. Journeys, pictures and what is written down

- [ ] 5.1 Two journeys in `apps/dashboard/e2e/session.spec.ts`: one tap opens a session with its steps and its last
      word, switch, whole window, Esc twice, the focus; and a wait that arrives while a view fills the window, by a
      frame of the demo. Verify: `pnpm e2e`
- [ ] 5.2 `scripts/ui-shot.mjs`: `--open=<title>` and `--whole-window`. Make the pictures of the scene `open-session`
      for the strip, the desktop and the ultrawide window, dark and light: the question, the long answer, the whole
      conversation, the whole window with a wait, the hostile text. Look at each, and link them in the pull request for
      the owner.
- [ ] 5.3 `docs/design/README.md`: "Acting on a session" says what the view shows and that the mockup differs;
      `apps/hub/AGENTS.md` and `apps/dashboard/AGENTS.md`: the rules that a review has to know (no text kept, no
      `[innerHTML]` for a message, one read at a time); `docs/architecture/constraints.md` if a hard rule is new;
      `CHANGELOG.md`.
- [ ] 5.4 `REVIEW.md`: what only a reviewer can judge here, such as a new field that leaves a log.
- [ ] 5.5 `scripts/measure-sessions.mjs`: what a request for a conversation costs on this machine, on made-up lines
      and, with `--logs`, on the real logs: numbers and nothing else. Run it on Linux and put the numbers into the pull
      request.

## 6. The end

- [ ] 6.1 `pnpm verify`. Go through "Done when" of the item and the scenarios of the deltas, and note the evidence for
      each.
- [ ] 6.2 Archive the change with `openspec-archive-change`, with a sync of the specs, on the branch.
- [ ] 6.3 The HANDOFF, with what was not checked here: Windows, a terminal, VS Code and the desktop app with a real
      session, the Xeneon and a finger, the window of B-108, and a real log of some hundred megabytes.
