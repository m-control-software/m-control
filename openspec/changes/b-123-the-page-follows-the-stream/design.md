# Design

## Context

[proposal.md](proposal.md) says why, what a user notices and what the owner decides. This file is for whoever writes
the code, and knows only the repository. It leaves out what these say already: the archived design of B-105
([design.md](../archive/2026-12-30-b-105-page-from-the-hub/design.md): "What the first part forces on the later ones",
"A laptop that sleeps", "Traps"), `packages/contracts/src/stream.ts`, `apps/dashboard/AGENTS.md` and
`docs/design/README.md`.

**Tried** means: run here, on Linux, with the built hub of `main` (contract 4) and Chrome for Testing 159, from small
programs under `/tmp`. **Read** and **reasoning** are marked. The whole state machine below was not run as one
program: its parts were.

Written for the advice in the proposal: 1 B, 2 C, 3 B. [If the owner answers otherwise](#if-the-owner-answers-otherwise)
says what changes.

## What was tried

| Tried | Result |
|-------|--------|
| The three kinds of notice, each with a real hub and a stream | `store-replaced`: every browser that is signed in gets it, for as long as that hub runs; none after the next start. `devices-lost`: the old credential gets 4401, `hubId` is a new one, and the notice comes after a new sign-in. `devices-not-opened`: every credential gets 4401, a sign-in gets 500, the health says `ok`. **No page can get that notice** |
| A cursor after a new start, and in a second connection of the same device | A snapshot; `resumed: true`. `hubId` stays over a start and changes when the list is lost, so it names no run |
| A hidden tab (behind another one), the hub frozen meanwhile | Timers still came every 5 s for half a minute. The page knew after 7 s, and when it was shown again it had nothing to ask first |
| A tab hidden for longer | **From about 40 s on, a timer comes once a minute,** also with an open stream. A message of the stream still arrived within 0.2 s, and the close of a killed hub within 10 ms: only timers are slowed. At the moment of showing, a timer that was due ran within 10 ms and the health was answered 4 to 14 ms later |
| A frozen tab (`Page.setWebLifecycleState`), 15 s | `freeze`, then `resume`, and **at `resume` the stream is closed with 1006,** whether the hub sent something meanwhile or not. A hello with the old cursor then got `resumed: true` and what was missed |
| The same under Playwright | **Playwright keeps every tab visible and awake:** `visibilityState` stays `visible` behind another tab, and the freeze does nothing. A Chrome that `launchChrome()` started with `--remote-debugging-port`, and a tab made over a second, bare connection (the `WebSocket` of Node 24, 15 lines), was hidden and frozen as above. Headless too |
| Two tabs at once in a new browser | Two codes: two devices. One code: one tab gets 401. **With `navigator.locks` around "ask, then trade": one device in both cases,** the second tab finds the credential of the first. **Not every time, as building it showed:** decision 6. The `storage` event reached a third tab. `127.0.0.1` is a secure context, so the locks exist |
| The holder of that lock is closed while the hub is frozen | The lock is free at once. **The hub still traded the code of the closed tab:** a device that no browser holds |
| A hub that answers late, the page gives up after 4.5 s | 0 of 5 times a device here: Node dropped the request of a connection that was reset. The verifier of #59 saw one twice, so it is a race, and the page cannot win it by giving up |
| The same, and the page goes on waiting | Answer after 20 s: signed in, one device. After 70 s: 401, no device |
| A hub of contract 5 under a page of 4, two tabs | Each tab loaded itself again once, then said so and stayed. After a hub of 4 the mark in `sessionStorage` was gone |

**Read, not tried:** `online` after a real sleep; a tab that Chrome discards (it is loaded anew, so it is a new visit);
the same in Edge and WebView2.

## Decisions

### 1. One service, and what it gives

`Hub` in `src/hub/hub.ts`, `providedIn: 'root'`. Everything that it needs from the browser comes by injection tokens
(the window with its storages, locks and events, `fetch`, a function that opens a WebSocket, the clock and the timers),
so a test runs it in jsdom with fake timers. Nothing else in the app touches the stream, the storage or the health.

| Signal or function | Is |
|--------------------|----|
| `state()` | Exactly one of the states below |
| `heard()` | When the hub was last heard, by the clock of the browser: the latest message of the stream or answer of the health. `null`: not yet in this visit |
| `isOld()` | `state()` is not `live`. What `sessions()` and `devices()` have is from `heard()` then |
| `sessions()`, `devices()` | What the stream said, as arrays. Kept while the hub is silent, emptied when the browser is not signed in |
| `notices()` | The kinds of `start.notices` that were not closed |
| `close(kind)` | Closes one |
| `offerCode(code)` | For a code that reaches a tab that is open already (B-124). Dropped when `live` |

| `state().is` | Means | The page goes on by itself |
|---|---|---|
| `starting` | Nothing known yet. Five seconds at most | |
| `live` | The stream has begun: `start` with `resumed: true`, or `start` and its snapshot. And the hub was heard in the last seven seconds | |
| `silent` | The stream is closed or lost, or the health unanswered, also when nobody is signed in. Or a sign-in takes longer than 4.5 s | Yes: decision 3 |
| `not-signed-in` (`wasBefore`) | 4401, or no credential | With `wasBefore`: decision 6 |
| `code-refused`, `sign-in-failed` | As in B-105 | With an old credential: decision 6 |
| `not-allowed` | 4403 | No |
| `full` | 1013 | Yes, from 5 s on |
| `unfit` | Another contract version, or a message that is not valid, after the one reload | Yes: decision 5 |

### 2. The stream

One connection at a time. **The old socket is closed before a new one is opened.** The cursor lives in memory only: a
reload starts without one.

- Open, send `hello` with the credential and the cursor, and wait 4.5 seconds at most until the stream has begun: a page that
  was just loaded has five, and Angular needs a part of them.
- **Read `contractVersion` first,** from the parsed JSON of a message with `type: "start"`, before any schema: a hub of
  another version may send what `StreamStart` refuses. Another number → decision 5.
- Every message goes through `StreamMessage.safeParse`. One that fails → decision 5.
- `snapshot` replaces sessions and devices. `changed` puts its entity in the place of the one with the same `hubId` and
  `id`, or adds it. `gone` removes one that is there and is ignored otherwise. **The cursor is taken after the message
  was applied.** That is a pure function in `src/hub/board.ts`.

| The stream ends with | The page | State |
|---|---|---|
| 4401 | Once: connect again at once, also in the first connection of the visit (the hub also sends it for a hello that was late, as after a freeze). Then: trade a code that waits, or decision 6 | `not-signed-in` |
| 4400, 1009 | The page sent what this hub refuses. As a message that is not valid: decision 5 | `unfit` after it |
| 4403 | Trade a code that waits: its words send the user to `mctl hub open`. Otherwise nothing | `not-allowed` |
| 1013 | Again after 5 s, then 10 s, at most 30 s | `full` |
| 1001, 1006, 1011, any other code, none; no first message in 5 s | Again with the cursor after 0.5 s, 1, 2, 4, then every 5 s. The pause starts anew after a stream that lasted 5 s: with every `start`, a hub that ends each stream after its start would be a loop. **After such a stream, and any code but 1001, the first try is at once** and `silent` comes after 300 ms: a tab that was frozen loses its stream when it runs again, and would flicker | `silent` at once |
| `error` of the socket | Nothing: `close` follows | |

Also at once, whatever the pause: when the health answers after it did not, and on every wake-up of decision 3. The
upper limit is 5 s because a refused connection on this machine costs nothing; Phase 7 chooses again.

### 3. Never calm with old data

- **The watch:** `GET /api/health` when the page is loaded and then every 5 s, limited to 2 s. Only `contractVersion` is read: a hub
  of another version may have another `Health`. A failure counts only when nothing was heard since that question was asked, so the
  order of the answers does not matter. A question whose 2 s took much longer by the clock has slept, and is asked again. An answer sets `heard`; its
  `contractVersion` goes to decision 5. No answer while the stream is open → `silent`, **and the stream stays open:** a
  hub that was frozen goes on with it (B-105, tried), so the next answer makes the page `live` again without a new
  connection.
- **A wake-up** is `visibilitychange` to visible, `resume`, `pageshow` with `persisted`, `online`, and a tick of the
  watch that comes more than 2 s late. At a wake-up the page asks the health at once and connects when it has no
  stream. **If `heard` is older than 7 s and no answer has come 300 ms later, the state is `silent`,** with the old
  `heard`. A healthy hub answers in 15 ms (tried), so nothing flickers at a return; a frozen one is told after a third
  of a second, not after two.
- A hidden tab keeps its timers, though they come once a minute. Nobody looks at it, and the stream still tells it
  what changes and when the hub ends.
- **Every time on the page comes from the clock:** "since" is `heard`, "for 3 min" is now minus `heard`, counted anew
  at every tick and every wake-up. Never by adding ticks.

### 4. Notices, and which were closed

- `notices()` is `start.notices` without the closed ones. A `start` with `resumed: true` has the same list.
- **Closed is kept in `localStorage`,** key `m-control.notices-closed`: `{ startedAt, kinds }`. A `start` with another
  `startedAt` empties it. So closed holds in every tab of this browser and over a reload, and ends with the run of the
  hub. The `storage` event closes it in the other tabs.
- **The contract** gets `startedAt: Time` in `StreamStart`: "When this hub was started. The same for as long as it runs."
  The hub has that time already, as `since` in `apps/hub/src/hub.ts`, and hands it to `EventStream`. Version 5,
  `pnpm contracts`, a sample in `packages/contracts/test/samples.ts`.
- A browser whose storage is off keeps closed in memory.
- **`devices-not-opened` has its words and a unit test, and no test with a real hub,** because no page gets it. The
  spec promises the two others.

### 5. Loading again, once

One key in `sessionStorage`, `m-control.loaded-again-for`, with what the reload was for: the version of the hub, or
`invalid:` and the version of the page.

- The reason comes, and the key does not have it: write it, read it back, `location.reload()`. A storage that is off or full
  cannot keep it, so the page is `unfit` without a reload. Nothing is cached, so a new hub brings
  its page.
- The key has it already: `unfit`. No more reload for that reason. The page asks the health on, and when that names
  another version than the key, it starts again from the top.
- **The key goes when stream and health both have the page's own version,** and never when it is `invalid:`. The first draft removed it
  after every good start. That was a loop in two cases, both tried: a hub that sends a message that cannot be read after each good
  start, and a stream and a health that do not agree.
- After a message that is not valid the cursor is dropped, or the hub would send the same message again. When that is `unfit`,
  the page tries the stream again every 60 s, at a wake-up and when the health answers after it did not: the advice there is to start the hub
  again, and a hub of the same version cannot be seen in the health.
- The storage belongs to the tab, so two tabs each load again once (tried).

### 6. The sign-in

`visit.ts` and `who-am-i.ts` go: the stream itself says whether the hub knows the credential.

1. A credential is kept → the stream. `start` → `live`, and a code of the address is not spent.
2. None, or 4401, and a code waits, and the storage can keep → **inside `navigator.locks.request('m-control.sign-in')`:**
   read the storage again; a credential that was not there before → the stream with it, and trade only after its 4401.
   Without `navigator.locks`: the same without the lock. **A tab that has kept a new credential holds the lock for one second
   more.** Without that, three tabs that opened at once made two devices in 3 of 60 tries here, and CI failed at
   that step on Windows: the lock is with the next tab before the text is in the storage of its process. With it, one in 150 of
   150.
3. **The trade has no limit of its own.** After five seconds the state is `silent`, and the request stays. A late
   answer is kept and leads to `live`; a 401 to `code-refused`.
4. The `storage` event for the credential, in a tab that is not `live` → the stream with the new one.
5. **Whoever is not signed in and has an old credential tries the stream again,** also after a code that was refused or a sign-in that failed
   (the words of that stay until a stream has begun): at every wake-up, when the health answers after it
   did not, and every 60 s. A hub that was started again with its list signs the page in without a code (B-105,
   scenario "A hub that could not open its list of devices", now without a reload).

The credential is still never deleted, and is in no log, error or address.

### 7. The seam with B-124

As the orchestrator suggested: `src/hub/` is of this part, `src/shell/` of B-124, which does not know the stream.

| | This part gives | B-124 gives |
|---|---|---|
| State | `Hub`, decision 1 | Nothing |
| Words | `src/hub/words.ts`: every sentence below. `wordsFor` leaves `app.ts` | The look of the page of somebody who is not signed in |
| Components | `<mc-hub-gone>` (the hatched box: what, since when, the command), `<mc-notices>` (the row, and the opened notice) and `<mc-board-says>`, with their styles in `src/hub/hub.css`, reached by one `@import` line in `styles.css`. The row and the opened view are in two places, so they are two components: `<mc-notices>` and `<mc-notices-open>` | Three named places: the top of the lane, the list of the lane, the area of the board |
| A code after `#` in an open tab | `offerCode()` | Notices it, takes it out of the address, hands it over |
| `main.ts` | Removes `VISIT` and `visitHub`; `takeCode` stays, and its code goes to `Hub` by a token | The router |
| `smoke-page.mjs` | `scripts/smoke-page-stream.mjs`, called by one line | The same for its part |

**B-124 is merged first; this part follows.** Its shell has the lane on every layout, and three places for this
part: the top of the lane, the list of the lane, and the area of the board.

- The top of the lane gets `<mc-hub-gone>`; the list of the lane gets the row of `<mc-notices>`, which opens over the
  area of the board. Where the shell shows the state of the sign-in, `VISIT` is swapped for `Hub`.
- **The area of the board gets its sentence from `words.ts`,** by the count of sessions that only `Hub` knows, until
  B-125 draws tiles there. The fixed sentence of B-124, "No agents yet. …", is right only with no session: a demo hub
  of B-106 has some before any tile exists. So this part replaces that sentence by `<mc-board-says>`, a third small
  component of `src/hub/`, and the texts are in decision 8. B-125 removes the component with its first tile.
- The plain line with the counts of B-105's column has no place of its own in the shell: it is that sentence.

In the other order the one column of B-105 would carry the same three components, and B-124 would move them.

**Where the seam does not hold:** `app.ts`, `main.ts` and `styles.css` are changed by both, by a few lines each. And
answer 1 B is a rule for the tiles of B-125, which this part only writes into `docs/design/README.md`.

**As built:** `<mc-hub-gone lane-top>`, `<mc-notices lane-list>`, `<mc-notices-open over-board>` and `<mc-lane-no-agents lane-calm>` in
`src/app.ts`, the last one only for a hub that is `live` and has no session. `<mc-board-says>` is in `src/shell/board.ts`. What is below
an opened notice is `inert`, which needs one element around the router, and the arrow keys pass over it. In a window that is higher than wide the
lane has no height while it has nothing to say. `Visits` of B-124 is gone: `offerCode()` keeps its promise, one trade at a time and the newest code
of those that wait.

### 8. Words

In `words.ts`, and nowhere else. `{time}` is "14:29", with the day when it is not today; `{age}` as the design has it.

| State | Says | Command |
|---|---|---|
| `live` | "This browser is signed in since {day}." | |
| The area of the board, `live`, no session | "No agents yet", the sentence of B-124 below it, and "The hub knows no session, and {m} devices." The lane says "No agents", as B-124 has it | |
| The area of the board, `live`, some | "{n} sessions, not shown yet", "This version of m-control cannot draw a session.", and "The hub knows {n} sessions, and {m} devices." The lane says nothing about agents | |
| The area of the board, not `live` | Nothing: the lane says why, and a count that may be old is not shown | |
| `silent` | "The hub does not answer." "Since {time}, for {age}." Without `heard`: only the first | "`mctl hub status` says more. This page goes on by itself." |
| `not-signed-in`, `code-refused`, `sign-in-failed` | As today. With `wasBefore`: "…the hub does not know it now. `mctl hub status` says whether its list of devices is the reason." | As today |
| `not-allowed` | "The hub lets this browser see nothing." | "Run `mctl hub open` to sign it in anew." |
| `full` | "The hub has too many pages open. This one tries again." | |
| `unfit` | "This page and the hub do not fit together." | "Start the hub again: `mctl hub stop`, then `mctl hub start`." |
| `store-replaced` | Row: "Hub: began an empty store". "The hub began an empty store. Its store was damaged when it started, so what it had kept is gone." | "`mctl hub status` says where the damaged file is." |
| `devices-lost` | Row: "Hub: lost its devices". "The hub lost its list of devices. The file was damaged, so every browser has to sign in again." | The same |
| `devices-not-opened` | Row: "Hub: devices not opened". "The hub could not open its list of devices. Nobody can sign in until it is started again." | "`mctl hub status` says why." There is no damaged file then |

With two or three notices the row says "Hub: 2 notices", and the opened view lists them, each with its "Got it".

### 9. The components

Styles are files and use tokens only (`pnpm raw-values`). Neither changes the size or the place of anything else.

- **`<mc-hub-gone>`:** the heading "Can't tell" as in the approved picture, and the hatched box of the design's "Can't tell" (`--c-hatch`, a dashed edge), `role="status"`. The
  age is not announced at every tick.
- **`<mc-notices>`:** a row that is a button, at least `--touch` high, with a plain edge in `--c-ink` on `--c-field`:
  never `--c-need`, never `--c-fail`. Tap, click, Enter or Space opens the notice over the area of the board; focus goes
  to its text. "Got it" closes it, and so does Esc; the focus returns to the row, or to the lane when the row is gone.
  "Got it" does nothing for the first second, as on a takeover, and again after one of several was closed. Esc works at once: no finger slips onto it.
- `docs/design/README.md` gets two short sections, "When the hub does not answer" and "Notices of the hub", with the
  rule of answer 1 for B-125 and the pictures of the approved options.

### 10. Tests

| Where | What |
|---|---|
| `apps/dashboard/test/`, jsdom, fake timers and a fake hub | Every row of the tables in decisions 1 to 6; `board.ts`; the clock after a jump; the words; the components by keyboard. `hub-model.test.ts`: a page and its hub in random order with fixed seeds, checked after every step |
| `scripts/smoke-page-stream.mjs`, the built page from the built hub | A second browser signs in → the counts change. `mctl hub stop` → said within 2 s; a new start on the same port → `live` within 7 s. The hub is killed → the same. The hub is frozen with `SIGSTOP` for 12 s (**not on Windows**) → said within 10 s, `live` within 7 s after `SIGCONT`. A hub with a damaged `hub.db` → the notice; closed; still closed after a reload and in a second tab; back after a new damage. Two tabs with two codes → one device |
| The same script, a tab over a bare CDP connection | Hidden behind another tab and shown again with the hub stopped meanwhile → said at once. Frozen and resumed → `live` again, and a change that was made meanwhile is there |
| `packages/contracts`, `apps/hub` | `startedAt`: the same in two connections, another one after a new start |
| By hand, for O-15 | Close the lid for a minute with the dashboard open, on Windows: the page is `live` within seconds after waking, or says since when not |

`smoke-page.mjs` starts its hub on port 0 today. A hub that is replaced has to come back on the same address: the
script asks the system for a free port first and names it in `M_CONTROL_HUB_PORT`.

## If the owner answers otherwise

- **1 A or C:** only the text for B-125 in `docs/design/README.md` changes. `isOld()` stays.
- **2 A or B:** `<mc-notices>` shows the full text in its place, without a view that opens. B-124 gives one place.
- **3 A:** no change of the contract or the hub. Closed is a set in memory, emptied by every `start` with
  `resumed: false`. The scenarios "after a reload" and "in a second tab" turn around: the notice is there again.

## Least sure

1. **The 300 ms after a wake-up.** It keeps a healthy page from flickering, and it is a third of a second of old data
   that looks current. Zero is honest and flickers at every return to the tab.
2. **The state machine as a whole** was reasoned from its parts before it was built. Since then `hub-model.test.ts` runs it in random order.
3. **`resume` closes the stream in Chrome 159.** Not documented where I looked. The page does not depend on it: a
   stream that stays open after a freeze is watched like any other.
4. **Real sleep on Windows, Edge and WebView2** were not run. The events are the standard ones.

## Traps

1. **Playwright hides nothing and freezes nothing.** A test of a hidden or frozen tab that drives the tab with
   Playwright passes for the wrong reason. Use the bare connection of "What was tried".
2. **Playwright also starts Chrome with the slowing of timers turned off.** The minute between timers shows only in a
   Chrome that was started by hand. No test here depends on it.
3. **A frozen hub leaves the stream open.** A page that waits for `close` waits for ever. The watch is the only way.
4. **A hub of another version can send a `start` that the schema refuses.** Read the version first.
5. **Port 0 gives a new address at every start,** and a page cannot follow its hub there.
6. **`hubId` is not the run,** and changes when the list of devices is lost.
7. **`AbortSignal.timeout` on the trade of a code** brings back the device that nobody holds.
8. The traps of B-105 still hold, above all: styles of a component are silently missing in the built page.

## Risks / Trade-offs

- **A device without a browser is still possible** when a tab is closed during its sign-in. → B-126 removes devices.
- **The contract grows by a field for a rare event.** → It also serves B-111, and the other way makes closing look
  broken.
- **A retry every 60 s** of a credential that the hub does not know writes nothing to its log (read in
  `stream-ws.ts`). → It ends with the next sign-in.

## Documents

No ADR. `docs/design/README.md` as in decision 9. `apps/dashboard/AGENTS.md`: only `Hub` touches the stream, the
storage and the health; times come from the clock; the trap of Playwright. `CHANGELOG.md`. The archived design of
B-105 is not changed.
