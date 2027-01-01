# Tasks

Nothing below is built before the owner has answered `design.md`, "Open question for the owner", or left it at A.

**Two implementers, one branch.** The first has groups 1 to 3, the second groups 4 and 5. Neither changes a file of
the other:

| | Files |
|---|---|
| **First** | `packages/contracts/`, `packages/agents/`, `apps/hub/`, `test/`, `scripts/contracts*.mjs` |
| **Second** | `apps/dashboard/`, `scripts/smoke-page*.mjs`, `scripts/ui-shot.mjs`, `docs/design/README.md`, `CHANGELOG.md`, `REVIEW.md` |

- The second starts with 4.1 to 4.3 as soon as group 1 is pushed: they need the shapes of the contract and nothing
  else. 4.4 and later need group 3, for the demo.
- Each ticks only its own boxes here. What one needs from the other goes to the orchestrator, not into the file.
- Pull before each push, and merge: never rebase a pushed branch.

A test comes first in each task, and is seen failing. Each task leaves the branch green for the steps that it names.
`design.md` has the decision behind each task. No task changes the store, `mctl`, `agent-status`, the model of B-201 or
the table of statuses. Run one step with `pnpm verify --only=<step>`. After each group, note in the pull request how
long the job `Windows, checks` took. Above 520 s, stop and tell the orchestrator.

## 1. The contract (first)

- [ ] 1.1 `packages/contracts/src/conversation.ts`: `ConversationEntry` with its four kinds, `SessionConversation`, the
      query of the route and the shape of a cursor, as decision 3 and the delta of `hub-api` say. Every field always
      present. Samples in `packages/contracts/test/samples.ts`: one of each kind, a `call` that asks, a command with
      its whole text, an answer for each word of `readable`, a `reset`, one with `more`. Tests: the limits of an entry;
      a kind that is not in the list; a cursor that is a path. Verify: `pnpm vitest run packages/contracts test/contracts`
- [ ] 1.2 `packages/contracts/src/routes.ts`: `GetRoute` gets an optional `query`; the route `sessionConversation`.
      `scripts/contracts-schema.mjs` writes the parameters into `openapi.json`. `CONTRACT_VERSION` 10, `pnpm contracts`.
      Tests: the public routes are as before; the parameters are in the description. **Push: the second implementer
      starts here.** Verify: the same command, `pnpm verify --only=contracts`

## 2. The reader, in `packages/agents` (first)

- [ ] 2.1 `packages/agents/src/claude-conversation.ts`, pure: lines to entries, as decision 3 and the deltas of
      `claude-sessions` say. The table of the tools and the list of tags are here and nowhere else. Tests on made-up
      lines, one for each row of the facts in `design.md`, "What was checked, and how", and on the lines of both
      recordings through `lineOf()`: each tool of the table; a tool that nobody knows; a field of another kind; one
      answer in three lines; both forms of Esc; a denied call; an error that ended a turn; a helper; a prompt with
      `origin`, with another `origin`, without one, with a tag, and as an attachment; a command of the user; a
      compaction; a picture; a file inside and outside of the folder, with `\`, `/` and another case; the cleaning of
      text. **With `MARK` in every other value and key, and in the `credential` field, no entry and nothing that is
      thrown has it.** Verify: `pnpm vitest run packages/agents/test/claude-conversation.test.ts`
- [ ] 2.2 `packages/agents/src/claude-conversations.ts`: the windows of decision 1 over files that are handed in, with a
      function that is handed in for giving the thread back. Tests, one for each limit at its edge: 2 MB parsed, and a
      line above it alone; a line of 8 MB and one byte; 65 levels of brackets, also inside of a text, where they do not
      count; a line above 16 MB; 200 entries; 1 MB of text with the latest kept; a last line without its end; a line
      that is no JSON; forwards with `more`, and 700 entries in four requests, each once; nothing new without a read;
      a cursor of another log, beyond the end, not at a line start; a log that is gone. **Between two calls of the
      function for giving back, at most 256 kB or one line is parsed.** Verify:
      `pnpm vitest run packages/agents/test/claude-conversations.test.ts`
- [ ] 2.3 Finding the log: share the rule of `ClaudeLogs.find()` with the new reader, which keeps its own memory by
      session. Tests: found while the session file says `busy`; only in the folder of its profile; a link is not
      opened; not looked for on every request; `claude-logs.test.ts` passes unchanged. `node/logs.ts` gets
      `readAt(folder, name, from, bytes)`, with integration tests in `claude-node.int.test.ts`: a file of 300 MB made
      with a hole, one that grows between two reads, and on Windows a log that another process has open for appending.
      Verify: `pnpm vitest run packages/agents`
- [ ] 2.4 `Sessions` gets a lookup by id that includes ended sessions. `Source` gets an optional `conversation()`, and
      `Sources` gets `conversationOf()`: one read open at a time, four that wait, the limit of 2 s, a read that has not
      returned keeps its place, and a fault is told once for each session and word. Tests with the made-up clock: the
      four points of "The tiles stay quick" in decision 12; an ended session; a source without `conversation()`; an id
      that nobody holds; a reader that throws an error with `MARK` in its message; a hundred requests change no status
      and no time. `packages/agents/AGENTS.md`: the second half of the rule for a log. Verify:
      `pnpm vitest run packages/agents`, `pnpm mutation --only=agents`

## 3. The hub (first)

- [ ] 3.1 `apps/hub/src/adapters/api.ts`: the query of a `GET` is checked for every route, a function of a route gets
      the device and the query, and every answer says `no-store`. Tests in `api.test.ts` with routes of their own: a
      name that is not declared, a name twice, a value of the wrong shape, a query for a route without one; no message
      and no line of the log has what was sent. Verify: `pnpm vitest run apps/hub/test/api.test.ts`
- [ ] 3.2 `apps/hub/src/domain/view.ts`: `mayReadConversation()`: a browser, on this machine, with the session in its
      view. `apps/hub/src/app/conversations.ts`: the use case. It asks before and after the read who may have it, and
      throws `Refused` with `NOT_FOUND` for everybody else. The word `session-conversation-not-read` for the log. Tests:
      each scenario of "Only a signed-in browser of this machine gets a conversation". Verify:
      `pnpm vitest run apps/hub`
- [ ] 3.3 `apps/hub/src/app/demo-conversations.ts` and the scene `open-session`, as decision 9 says, with a frame that
      adds a step. `compose.ts` gives a demo hub these and a real hub the sources, never both. `check.ts` reads one
      made-up log, as a browser and as the command line. Tests: the delta of `hub`. **Push: the second implementer
      needs the demo from here.** Verify: `pnpm vitest run apps/hub test/hub-demo.int.test.ts`
- [ ] 3.4 `test/hub-conversation.int.test.ts`, with a real hub in a throwaway home: "No text gets out" of decision 12,
      with four devices and the three requests that go wrong; an ended session; and a log that hangs, a FIFO on Linux,
      while the session file of the same profile changes and the stream tells it. `apps/hub/AGENTS.md`: no text is
      kept, one read at a time. Verify: `pnpm vitest run test/hub-conversation.int.test.ts`, and on Windows by CI

## 4. The page (second)

- [ ] 4.1 `apps/dashboard/src/session/markdown.ts`, pure: the parser of decision 6, with a counter of its steps and
      the cap of 2,000 nodes. Tests: a table of texts for each form, among them a list item that goes on in the next
      line, fenced code inside a list item, and `---`; a link, a picture and HTML are text; the hostile texts of
      decision 9; **the steps are at most a fixed multiple of the length,** at 1 kB, 10 kB and 100 kB; 20,000 small
      code pieces make 2,000 nodes. Verify: `pnpm --filter @m-control/dashboard test`
- [ ] 4.2 `apps/dashboard/src/session/words.ts` and `steps.ts`, pure: entries to the steps of decision 4, the last
      answer, and the table of what is lit. Tests: each sentence; calls of one kind in a row; sixty commands with one
      that failed; `other`; each row of the table, and a session that works with an open call; several texts after the
      last call; a question with its descriptions; the last prompt that is not there. Verify: the same command
- [ ] 4.3 `apps/dashboard/src/lane/waits.ts` and its words, pure: the rows of decision 7 from the sessions, and which
      rows a room of n gets. Tests: the order; the title where a project has several; more than fit, with the newest
      last; one wait; none. Verify: the same command
- [ ] 4.4 `apps/dashboard/src/hub/conversation.ts` and a method of `Hub`: ask, ask for older, follow, with the brakes
      of decision 3. It holds the entries of the open view, and drops them on close, on `gone`, and when the stream
      ends with 4401 or 4403. Tests with `fake-hub.ts`: no request before a view is open; every 2 s and at once on a
      change; `more` is asked for at once; none while the tab is hidden or the hub does not answer; 10 s for `not-yet`,
      the growing pause for `not-now`; 2,000 entries; a result joins its call; `hub-model.test.ts` with a view that opens
      and closes in random order. Verify: the same command
- [ ] 4.5 The list of the waits in the lane, in the place `lane-list`, measured to its room; and a tile that opens and
      looks as a control. Every state on `#/kitchen-sink`. Verify: `pnpm build`, `pnpm look`, `node scripts/smoke-page.mjs`
- [ ] 4.6 The view, in the place `over-board`: the head with the names in full, the steps, the last answer, what is
      lit and in sight, the right column, the sentences. Close and Esc, the focus back on the tile, `inert` below.
      Every state on `#/kitchen-sink`. Verify: the same
- [ ] 4.7 The whole conversation and the switch: "Show earlier" without a jump, "New below" with "To the end", the
      keys, code and tables that scroll sideways. `scripts/smoke-page-session.mjs`, on the real page: the line under
      the pointer stays when older ones arrive; the last line of a long answer is reached with the keys alone in
      2560 × 720; a question below a long text is on the screen when the view opens; the hostile conversation makes
      no request to another host, nothing that the content policy reports, and no element that the text named.
      Verify: `node scripts/smoke-page.mjs`
- [ ] 4.8 The whole window: the line at the top, Esc in two steps, the marks of a demo and of a hub that does not
      answer. `apps/dashboard/AGENTS.md`: no `[innerHTML]` for a message, and where the sentences are. Verify: the
      same, `pnpm look`

## 5. Journeys, pictures and what is written down (second)

- [ ] 5.1 Two journeys in `apps/dashboard/e2e/session.spec.ts`: one tap opens a session with its steps and its last
      answer, switch, whole window, Esc twice, the focus; and a wait that arrives while a view fills the window, by a
      frame of the demo, which the line names. Verify: `pnpm e2e`
- [ ] 5.2 `scripts/ui-shot.mjs`: `--open=<title>` and `--whole-window`. The pictures of the scene `open-session` for
      the strip, the desktop and the ultrawide window, dark and light: the question, each row of what waits, the long
      answer, the whole conversation, the whole window with two waits, the lane with more waits than fit, the hostile
      text. Look at each, and link them in the pull request for the owner.
- [ ] 5.3 `docs/design/README.md`, "Acting on a session": what the view shows, why "It passed in 48 s" and the diff
      stat of the picture are not there, and the list of the waits. `CHANGELOG.md`. `REVIEW.md`: what only a reviewer
      can judge, such as a new field that leaves a log.

## 6. The end (second, after both are done)

- [ ] 6.1 `pnpm verify`. Go through "Done when" of the item and the scenarios of the deltas, and note the evidence for
      each.
- [ ] 6.2 Archive the change with `openspec-archive-change`, with a sync of the specs, on the branch.
- [ ] 6.3 The HANDOFF, with what was not checked here: Windows, VS Code and the desktop app with a real session, a
      permission and a question in each, the Xeneon and a finger, and a real log of some hundred megabytes.
