# Design

## Summary for the owner

- **This is the event stream alone.** You cut the item in two on 2026-12-29; the store and the actions are B-119.
- **The stream is a WebSocket.** The gate of B-114 refuses a foreign page when the connection is made. The credential
  comes in the first message. This was tried against the code of B-114 as it was merged, in a copy of the repository.
- **Who may see what is one small function in the hub,** tested as a table. A device gets no message, no count and no
  sign of timing for what it may not see.
- **A new device shows up on every screen** through a second topic, `devices`. You decided: in the end one tap closes
  the note on all screens. That comes with B-209; until then each screen keeps its own.
- **A model with 1.6 million random steps** found a mistake in an earlier draft, and none in this design.
- **Taken out since the first round,** because no item needs it yet: the ping every 20 seconds, the reaction to a
  removed device, and one of the two limits on connections.
- **No question is open for this item.** One thing was tried that could have changed the contract, and it did not.

Words used below: a **cursor** is a short text that marks a place in the stream. A **run** is the time from one start of
the hub to its stop. The **ring** is the list of the latest changes that the hub keeps in memory. The **board** is what
the hub shows right now: every session and every device.

## Context

[proposal.md](proposal.md) says why, and `specs/` what is true afterwards. Decided before and not repeated as a choice:
a WebSocket; a message carries the whole state or says "gone"; every start begins a new history; a snapshot when in
doubt; the rules for `local-only`, `title` and `branch`; the credential in the first message (B-113, B-114, B-115).

The measure: **quality before speed, but nothing that no item up to about B-209 needs.** One user, one machine today.

B-114 is merged (29aeb94). Everything below was read against its code, and the connection was tried with it: see
[What the implementer calls](#what-the-implementer-calls) and [What was tried](#what-was-tried). **What is said about
Windows is reasoning.**

## Goals / Non-Goals

**Goals:** "Done when" of B-115; a stream that B-105 and B-109 can build on without asking again; the promise about
`local-only` sessions kept in one place.

**Non-Goals:** sessions and their ids (B-109, B-201); settings (B-111); the store, the audit and actions (B-119); the
page side (B-105); removing a device; several hubs in one dashboard (B-706); a remote transport (Phase 7); protection
against a process of the same user (B-114, decision 1).

## Decisions

### 1. A WebSocket through the packages that the hub has

`@hono/node-server` 2.1.13, which the hub uses, has `upgradeWebSocket`, built for the package `ws`.

| | **`ws` 8.23.4 through the adapter (advice)** | `ws` with our own listener for the upgrade | Our own WebSocket code |
|---|---|---|---|
| New packages | `ws` (no dependencies, no install script, published 2026-12-18), `@types/ws` for the build | The same | None |
| The gate of B-114 | **The request for the upgrade goes through the same app, so the same lines check it** (tried with the merged code) | Called by hand, in a second place | By hand |
| A refused upgrade | Answered and closed by the adapter (tried) | We have to answer and end every socket ourselves; B-114 met this | The same |
| Code of our own | About 150 lines | About 200 | About 500, with the frames and the limits. That is where security holes are made |

`ws` has two optional native helpers. They are not installed and not needed; the bundle works without them (tried).

### 2. How a client connects

```
client                                   hub
  | GET /api/stream, Upgrade: websocket   |  the gate: address and origin. Refused → a status, connection closed
  | <------------------------------ 101   |  nothing is sent yet
  | { type: "hello", credential, cursor } |  within 2 seconds, 4 kB at most, strict
  | <-- { type: "start", … }              |  then a snapshot, or the changes since the cursor
  | <-- changed / gone …                  |
```

- **The credential is in `hello` and nowhere else,** for every client, also for `mctl`, which could set a header. One
  way is easier to get right than two (B-114, decision 2). `cursor` is `null` when the client has none.
- **At the upgrade, the gate checks what it can:** the address and the origin. A browser cannot send `Authorization`
  there. With `hello` the same function checks the credential, and that the device has the scope of at least one topic.
- **After `hello`, a client sends nothing more.** A second message, one that is not JSON, or a binary one closes the
  stream. Actions go over HTTP (B-113).

**How a stream ends.** The hub closes with a code that says what the client should do. One table in the contract:

| Code | Means | The client |
|------|-------|------------|
| 4400 | `hello` was not valid, or the client sent a second message | Does not try again by itself: it is a fault in the client |
| 4401 | No credential that the hub knows, also when none came within 2 seconds | Gets a new credential, as after `401` over HTTP |
| 4403 | The device has the scope of no topic | Does not try again |
| 1001 | The hub stops | Connects again, with its cursor, after a growing pause |
| 1009 | A message was too large | Does not try again |
| 1013 | Too many connections | Connects again later |
| any other, or none | The connection was lost, or the client read too slowly | Connects again, with its cursor |

The codes above 4000 are the HTTP status of the same error plus 4000, so there is one rule and not two.

### 3. Cursor, run, snapshot and resume

**The ring.** The hub keeps the board in memory, and the last 1,000 changes. A change is: its number in this run, the
topic, the entity **before** and the entity **after**.

**What a device gets for one change** is decided from that change alone:

| The device could see it before | It can see it after | What it sees is different | Message |
|---|---|---|---|
| no | no | | none |
| no | yes | | `changed` |
| yes | no | | `gone` |
| yes | yes | yes | `changed` |
| yes | yes | no | none |

The last row matters: a device without `content` gets no message when only a title changes. The first row is why a
place without a message is normal for a client.

**Resume** sends the changes after the cursor, one by one, through the same table. So a session that became `local-only`
while the client was away arrives as `gone`. **What was pulled back since is not told again:** when one of these messages
would show the device more of a session than it may see now, it gets a snapshot. That is decided from the ring and the
board alone. **Snapshot** sends everything the device may see, with the cursor of that
moment. **The hub sends a snapshot whenever it is not sure:** no cursor, a cursor of another run, one that is older than
the ring, one that is damaged.

**A cursor is sealed.** It is the number of the change, encrypted with a key that the hub makes at each start and keeps
in memory only (AES-256-GCM from Node, 46 characters). So a cursor of another run cannot be opened, a damaged or made-up
one is noticed, and a client cannot read the number.

**A model, and what it found.** A small program plays hub and four clients (on this machine and elsewhere, with and
without `content`), with random changes of status, title and sensitivity, lost connections, damaged cursors and
restarts. After every step it compares what each client has with what it may have.

| Variant | Wrong boards in 240,000 steps | |
|---------|---|---|
| **This design** | **0**, and 0 in 1.6 million steps with another ring size | No needless message either |
| An earlier draft: on resume, several changes of one session merged into one message | 17 | The client ended up ahead of its own cursor, and the next resume skipped a `gone`. B-113 allowed merging; **this design does not merge** |
| A cursor that is valid in the next run too | 7,074 | Confirms B-113 |
| No message at all for what a device may not see, also when it had it | 108,659 | Confirms B-113 |
| `gone` for everything a device may not see | 0 wrong, but 26,944 `gone` for things the client never had | Correct, and it tells a device how much it is not shown |

The model becomes a unit test with fixed seeds, about a third of a second.

### 4. Who may see what

One function in `apps/hub/src/domain/`, without any Node built-in: `viewOf(device, topic, entity)` gives the entity as
this device may see it, or nothing. Everything that leaves the hub on the stream goes through it, and then through the
schema of the contract, which drops every other field (B-113, rule 4). It is tested as these tables, row by row.

**Topics.** A device gets a topic only with its scope: `sessions` needs `status`, `devices` needs `admin`. A device
with the scope of no topic is refused (4403); today that is a hook, with `ingest` only.

**Sessions**

| The device is | Sensitivity of the session | Has `content` | Gets the session | `title`, `branch` |
|---|---|---|---|---|
| on this machine | any of the three | yes | yes | yes |
| on this machine | any of the three | no | yes | `null` |
| elsewhere | `local-only` | either | **no** | |
| elsewhere | `status-only` | either | yes | `null` |
| elsewhere | `full` | yes | yes | yes |
| elsewhere | `full` | no | yes | `null` |

`project` goes with the status, always (decided with B-113).

**A session whose sensitivity nobody set is `local-only`.** Inside the hub, a session can arrive without one, from an
observer that cannot know it. The one function that puts a session on the board fills it in. The shape of the contract
has no default, so a session cannot leave the hub without one.

**What a device can still learn about what it may not see**

| What | Learns | |
|------|--------|---|
| A message, a count, a number in the cursor | Nothing | Decisions 3 and 4 |
| The moment of a hidden change | Nothing: no message is sent | |
| `start` with `resumed: false` when something was pulled back | That something which it could have seen for a while, had it been connected, was pulled back or taken off the board. Not which, and nothing of its content. A session that it never could see is no reason for a snapshot | Accepted, after the verdict: the other way was to send it the content |
| `start` with `resumed: false` after a short break | That more than 1,000 changes happened meanwhile, of all kinds together | Accepted. It needs a very busy hub, and says nothing about which sessions |
| How fast the hub answers | In theory, that it is busy | Accepted |
| `hubId` and `contractVersion` in `start` | Both | Any device that is signed in may know them |

Today every device is on this machine, so the rows for "elsewhere" have no real device yet. They are tested with a
device that the test makes. No session exists before B-109 either: the tests put sessions on the board themselves.

### 5. A device that signs in shows up on every screen

**A second topic, `devices`,** with the scope `admin`. Its entity, `KnownDevice`, is what the hub knows about a device
and may show: `hubId`, `id`, `client` (command line, browser, or other), `place`, `scopes` and `createdAt`. Never a
credential or its digest.

| When | What goes over the stream | To whom |
|------|---------------------------|---------|
| A browser trades its code | `changed` on `devices`, with the new device | Every stream of a device with `admin`. Today that is every dashboard |
| A stream starts or resumes | The devices are in the snapshot, or the changes arrive on resume | |

The device of the command line is in the list from the start and does not "sign in": its credential is made anew at
each start of the hub (B-114).

**A screen is one browser that is signed in** (B-114): the window on the Xeneon is one, the browser on the desktop
another, later a phone a third. A screen that was off at that moment gets the full list the next time it connects, each
device with `createdAt`. What the page does with it is B-105's work: it shows a note for each device that is new to it.

**Decided by the owner on 2026-12-29:** in the end, one tap on that note closes it on every screen. That comes with
B-209, which builds "needs me" and "got it" anyway: the hub remembers it then, and that is B-209's contract, not this
one. Until then each screen keeps its own: the page remembers in its browser which devices it has shown. The stream is
the same either way.

**Why `admin`.** The list says which devices exist and what each may do. A phone that only shows status (Phase 7) has
no need for it. Every dashboard has `admin` today. The command line does not, and asks the local channel instead.

**Removing a device is not here.** Nothing can remove one yet: B-114 left that to B-105 or B-202. The item that adds it
also adds `gone` for `devices` to the contract and closes the streams of that device with 4401. Both are a few lines
then, and nothing here stands in their way.

### 6. A notice of the hub to its clients: not here, and B-119 can add it without a break

The owner decided for B-119 that a damaged store has to be told without asking, also on every screen of the dashboard.
That needs something that the hub tells its clients. Should the stream have a place for it from the start?

| | A place in the contract now | **B-119 adds it (chosen)** |
|---|---|---|
| What B-115 builds | A shape for a notice, with kinds that mean something today: the two faults of `devices.json` | Nothing |
| What B-119 does | Adds the kind for the store, so a new version of the contract anyway: the list of kinds is closed | Adds one list to `start`, with the kinds it needs |
| Does an older client break? | | **No.** `start` is a message of the hub, and a client ignores a field that it does not know (B-113). The only client is the dashboard, released together with the hub |
| The faults of `devices.json` on a screen today | They would reach almost nobody: when the list of devices is lost or cannot be opened, no browser is signed in, so no dashboard has a stream | B-119 gives them the same place, for the screen that signs in afterwards |

So nothing is saved by building it here, and B-119 breaks nobody. The one thing this item has to keep true is in the
contract already: `start` stays a shape that may get more fields. The design of B-119 has the rest: all notices that
are known today are found at the start of a hub and stay true until it stops, so a list in `start` is enough, and a
topic is not needed before B-209.

### 7. Limits, and what was taken out

What earns its place, and why:

| What | Limit | Why it stays |
|------|-------|--------------|
| The first message | 4 kB, within 2 seconds | Decided with B-114. Otherwise an open connection costs nothing to hold |
| Streams at the same time | 64, the next one is closed with 1013 | A page with a fault in its reconnecting would otherwise fill the memory of a process that runs all day, unseen. Two lines |
| A reader that is too slow | 1 MB waiting to be sent, then the connection is cut | A frozen tab and a busy hub would otherwise grow without an end. Three lines. The client connects again and goes on from its cursor |
| Compression | Off | A setting, no code. Nothing to gain on one machine |
| The sealed cursor | | About 7 lines more than a plain one. Without it "no count of what you may not see" is not true, and this item tests that sentence |
| The ring of 1,000 changes | | "Done when" asks for resume. A megabyte at most |

Taken out since the first round:

| What | Why it can wait |
|------|-----------------|
| A ping every 20 seconds | On one machine the system closes the connection when either side ends, and a sleeping laptop puts both to sleep. It is needed for a phone, and comes with the remote transport (B-702). A page cannot see pings anyway, so that item also needs a small message of the hub's own |
| A second limit, for connections that have not said `hello` | They live 2 seconds. One limit covers both |
| Closing the stream of a removed device | Nothing removes a device yet (decision 5) |

None of the limits is part of the contract: a client has to cope with being cut at any time anyway.

**A stop** closes every stream with 1001 first, cuts those that have not gone after half a second, and then goes on as
today. Tried in the first round: the live clients saw 1001. Without this, a stop ends an open stream without any code
(tried with the merged code: the server treats it as an idle connection).

### 8. The contract

**Version 3.** No route is added to `ROUTES`, and no error code.

| New | What |
|-----|------|
| `StreamHello` | `type: "hello"`, `credential`, `cursor` (a text or `null`). Strict, as everything that the hub receives |
| `KnownDevice` | Decision 5 |
| The topic `devices` | Scope `admin` |
| `StreamSnapshot.devices` | One more key. Empty for a device without `admin` |
| `changed` for `devices` | One more kind of message |
| `STREAM` | The path `/api/stream`, and the codes of decision 2 |

**Tried, because it could have changed the contract:** the union of messages with a second kind of `changed`. Written
the plain way, as one list by `type`, it compiles, and the generator writes the schema file without a word, **but zod
fails when the first message is checked** ("Duplicate discriminator value"). Written in two steps, first by `type` and
then by `topic`, it works: zod accepts and refuses the right messages, and the generator writes it as a choice of a
choice. The messages themselves are the same in both, so nothing in this design changes. The test with samples catches
the first form.

**Additive or breaking?** By the rule of this repository every change raises the version, and a page of another version
loads itself again (B-113). No client exists yet. B-105 is the first.

**What is hard to change later**

| What | Why it is hard | Decision |
|------|----------------|----------|
| The credential in the first message, and `hello` as the only message of a client | Every client is written against it | 2 |
| The close codes, above all 4401 = "get a new credential" | Every client decides by them whether to try again | 2 |
| A message is the whole state or `gone`; no merging; a snapshot when in doubt | Since B-113. Clients rely on "what I have is right" | 3 |
| "No message" for what a device may not see | Loosening it later tells devices more, and cannot be taken back from data they have | 3, 4 |
| The table of who sees what | It is the promise to a client whose sessions are `local-only` (D-15) | 4 |
| `start` may get more fields | B-119 relies on it | 6 |

**Not a contract:** the form of a cursor, the size of the ring, and the limits.

### 9. Layout

```
packages/contracts/src/stream.ts            StreamHello, the topic devices, STREAM
packages/contracts/src/access.ts            KnownDevice

apps/hub/src/domain/view.ts                 viewOf(): who may see what, pure
apps/hub/src/domain/changes.ts              the ring; what one change means for one device, pure
apps/hub/src/app/board.ts                   the current state per topic; the default of sensitivity
apps/hub/src/app/stream.ts                  start, snapshot or resume, then changes; knows no WebSocket
apps/hub/src/app/devices.ts                 lists its devices, and tells when one is added
apps/hub/src/adapters/stream-ws.ts          hello, the limits, the close codes
apps/hub/src/adapters/cursor.ts             sealing and opening a cursor
apps/hub/src/adapters/api.ts                the stream as one more thing that the gate lets in
apps/hub/src/adapters/server.ts             the WebSocket server; a stop ends streams first
```

**The transport behind an interface** is the line between `app/stream.ts` and `adapters/stream-ws.ts`. The first gets a
device and a cursor, hands back the first messages, and then calls a function for every later one. It knows nothing of
WebSocket. A transport for other devices (B-702) is a second adapter for it. Nothing more is built for that.

## What the implementer calls

Read against `main` at 29aeb94, and tried in a copy of the repository with `ws` added (about 30 lines changed there).

| Step | What to call | Seen |
|------|--------------|------|
| The WebSocket server | In `startServer`: `createAdaptorServer({ fetch, websocket: { server } })`, with a `WebSocketServer` of `ws` made with `noServer`, the largest message and no compression | |
| **The environment of the adapter** | `fetch` gets a second argument from the adapter, and the helper for the upgrade needs that very object. Today `startServer` passes the address in its place. **Add the address to the adapter's object and pass that on.** | Without it: 500 for every upgrade. With a copy of the object: 200 and closed, no WebSocket. With the object itself: 101 |
| The gate at the upgrade | Nothing new. The request goes through `createApi`, and its middleware calls `decide()`. Register the function of the stream in `routeOf` with `{ scope: 'public' }`, as `gate.test.ts` does in "a connection that sends its credential later" | Refused with 403 and closed: a foreign `Origin`, the `Origin` of another port, `Sec-Fetch-Site: cross-site`, `Host: localhost`, two `Host` lines, **and a whole foreign address as the target**. An unknown path: 401 |
| The gate with `hello` | `decide(context.env, { ...factsOf(headers, url), authorization: "Bearer " + credential }, { scope }, find)`, once for the scope of each topic. The device is in the first verdict that passed. When none passed, the code of the first one closes the stream: 4000 plus `ERROR_STATUS[code]` | A dashboard and a device with `admin` only: `start`. A hook: 4403. An unknown credential, and two credentials in one text: 4401 |
| The devices | `Devices` has `find()`, `signIn()` and `onSignIn(device)`, which gets no `client` and no `createdAt`. It has no list and no way to remove. **Add:** a list of its devices as `KnownDevice`, and the same shape in `onSignIn`. Both fields are in every entry of `devices.json`, also in that of the command line | Read |
| Words that this hub does not know | `devices.json` may hold a `client`, a `place` or a scope of a newer hub. `client`: anything but `cli` and `browser` is `other`. Scopes: only the known ones, as `find()` does. A device at an unknown place cannot sign in at all, so it is not in the list | Read |
| `hubId` | From `Devices`. While `devices.json` cannot be opened, the hub has another `hubId` until it is started again (B-114). `start` simply carries what the hub has; B-105 must not keep anything by `hubId` across a reconnect | Read |
| The stop | `server.stop()` ends an upgraded connection as an idle one. Close the streams first, inside `stop()`, before `closeWhenIdle` | Tried: a stop took 1 ms, and the stream got no code |
| While the hub starts or stops | The stream exists only together with the server, so there is no moment in which a `hello` meets a hub that is not running. The channel's `NOT_RUNNING` has no counterpart here | Read |
| `--check` | `checkHub` builds the API with `createApi`. The stream is part of that, and opens no port there | Read |
| **A test of B-114 that changes** | `server.int.test.ts`, "answers an upgrade that it refuses, and can stop while the client stays": it waits for the refused connections to close at the stop. The adapter closes them at once now. The test keeps its five answers and loses that wait | Tried: it times out as it is |

The first round worried that the gate might not check the target of an upgrade. It does: the request reaches
`factsOf()` with its whole address.

## Tests

| Test | Kind | Why |
|------|------|-----|
| Who sees what; the ring; one change for one device; the model with fixed seeds | Unit, no file and no port | Pure functions |
| The cursor: sealed, opened, damaged, of another key | Unit | |
| The contract: samples for every new shape, and a message of each kind through the union | Unit | Catches the union that fails only when it is used |
| The stream over a real port: the refusals at the upgrade over a raw socket, `hello`, the two seconds, the limits, a slow reader, the stop | Integration in the test's own process, as `server.int.test.ts` today | Needs real sockets. The times are parameters, so only one test waits two real seconds |
| **A lost connection that resumes; a restart that gives a snapshot; a stop that ends streams in time; no file holds a change or a cursor** | Real process, with `apps/hub/test/trial-hub.ts` | "Done when" asks for it through a real hub |

Tests of the client side use the `WebSocket` that Node 24 has, so no package is needed for them. The trial hub gets a
way to put sessions on its board; nothing that is shipped does.

**The time of CI.** B-117 is splitting the Windows job into three that run side by side: every step but the integration
tests, and the integration tests in two halves. Its aim is about 3 minutes, of the 10 that each job may take. This item
adds about four starts of a real hub and one wait of two seconds to one of the two halves: **an estimated 10 to 15
seconds there,** and under 2 seconds of unit tests. That is an estimate from B-116's measurements, not a measurement of
this code. The handoff gives the real seconds, and the last commit gets three full runs of CI (`cloud.md`). B-117 also
proves that no test file is left out of the halves; a new file here is picked up by that.

## What was tried

On Linux, Node 24.24.0. Small programs in a folder under `/tmp`, and a copy of the repository there with `ws` 8.23.4
added. Nothing of it is on the branch. No hub of m-control was started.

| Tried | Result |
|-------|--------|
| **Second round, with the merged code of B-114:** the upgrade through `createApi` and `startServer` | The table in "What the implementer calls" |
| The union of messages with a second topic, three ways, through zod and `scripts/contracts-schema.mjs` | Decision 8 |
| The existing tests of the hub's API and server, with the WebSocket server added | 144 pass. One fails, for the reason in "What the implementer calls" |
| `upgradeWebSocket` with `ws` and a gate before all routes (first round, with a simple gate) | Refused upgrades get their status and are closed. With a second listener for upgrades on the server, a refused upgrade got no answer and stayed open: the adapter has to stay the only one |
| `hello`: good, none, a wrong credential, no JSON, 5 kB, and a second message | Open; closed after 2.0 s; closed at once with its code; 1009; closed |
| A client that never reads, flooded with messages | Cut when 270 kB waited (limit 256 kB in the trial); another client stayed open |
| A stop with two live streams, a dead one and an idle connection | 1.0 s with one second of patience. The live clients saw 1001 |
| The bundle: `ws`, Hono and the adapter through `ncc` | One file, and it runs |
| `ws` 8.23.4 installed with the 7-day rule of this repository | Installed. No dependency, no install script |
| The model of decision 3 | The table there |
| A sealed cursor | 46 characters. 10,000 of them in 66 ms. Two for the same place differ |

**Only read or reasoned, not tried:** everything about Windows; that a browser shows the close codes above 4000 to a
page (the standard says so); a real browser as the client, which B-105 brings.

## What only Windows can show

| What | How |
|------|-----|
| The stream, its limits and its stop | The tests run there in CI |
| **Not in CI:** a laptop that sleeps with a dashboard open | By hand, with B-105: the dashboard shows the right state within a few seconds of waking |

## Documents

- **ADR-0015** gets a dated note: the stream, and that the transport is one adapter.
- `apps/hub/AGENTS.md`: the order of a stop with streams; that everything on the stream goes through `viewOf()`; that
  nobody else listens for upgrades.
- `packages/contracts/AGENTS.md`: a second kind of a message goes into the union in two steps.
- `CHANGELOG.md`, and ROADMAP §3 for the rows of the seams that are built now.

## Risks / Trade-offs

- **The limits are guesses.** → They are no contract, and one line each.
- **A dashboard that is silently cut off from the hub** cannot happen on one machine, but can on a phone. → B-702, with
  the ping that was taken out here.
- **The stream has no client in the repository until B-105,** and no session until B-109. → Tests with Node's own
  `WebSocket` and sessions of the test. The list of devices is real from the first day.
- **The adapter's helper for WebSocket is young,** and one object passed on wrongly breaks every connection without an
  error. → A test over a real port, and the way out is our own listener with `ws` (decision 1, second column).
- **A cursor cannot be read by a person who looks for a fault.** → The hub logs the number when it refuses to resume.

## Open Questions

None.

## What was found while building

| Found | What was built |
|-------|----------------|
| A cursor that another device got would have been a good one. A browser that signs in again is a new device, perhaps with other scopes, and it would have gone on from a board that it never had | A cursor is sealed for one device, with its place and scopes, as well as for one run. Any other one brings a snapshot. The item asks for that: "or the device may now see other things" |
| **On resume, a device got content that had been pulled back since** (the verifier). A `full` session got a new title and then became `local-only`, while a device elsewhere was away. It got the title, and then `gone` | A snapshot, as decision 3 says now. The model checks each message against what the device may see at the moment of sending. Before the fix, it found this 17 to 23 times in 10,000 steps |
| The adapter makes a bodiless `GET` of every upgrade, so an upgrade of a route would have run its function for nothing (the verifier) | After the gate, an upgrade of anything but the stream gets 400, before any function runs |
| A client that offers a subprotocol cannot connect, because the hub takes up none | Kept, and in the contract: a client offers none |
| `devices.json` takes any text as `createdAt`, and the contract only a time | `createdAt` can be `null`, for "not known". A hub never writes that |
| From its first listener for upgrades on, Node hands over every one, also the offer of HTTP/2 that some programs send with each request. The adapter answers those with 400 | `shouldUpgradeCallback` of Node takes only a WebSocket. The others stay plain requests, as before |
| The adapter makes a `GET` of every upgrade, and cannot make a request of a target with a user name | Such a target gets 500 and not 403, and another method 405. Neither gets a stream |
| `ws` sends back the first `Sec-WebSocket-Protocol` of a client, and somebody could put a credential there | None is sent back |
| A client that hung up by half and does not read has no timer in `ws`, so a stop would have waited for it until its limit | The stop cuts by itself whoever is left after half a second |
| `@types/ws` does not know `closeTimeout` yet | It is typed by hand. Three tests fail without it |
