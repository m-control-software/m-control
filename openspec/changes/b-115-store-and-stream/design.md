# Design

## Summary for the owner

- **The item is an L, not an M.** The advice is to cut it into three parts. Part 1 is the event stream, and B-105 and
  B-109 wait for that part only. Part 2 is the store. Part 3 is actions that never run twice.
- **D-09: the store is one SQLite file, opened with `node:sqlite`.** That is part of Node, so no package and no native
  build. In the Node of this repository (24.24.0) it is a "release candidate" and prints no warning. It was tried here:
  40 kills in the middle of writing left the file whole each time.
- **Very little is in the store on day one:** the audit, and later the keys of actions. Sessions are read again from
  their source at each start. Devices stay in `devices.json` (B-114). Settings come with B-111.
- **A change of the store's layout cannot leave it half done.** It runs in one step that happens in full or not at all,
  after a copy was made. Tried.
- **The stream is a WebSocket.** The gate of B-114 refuses a foreign page when the connection is made. The credential
  comes in the first message. Tried with the packages that the hub has, plus `ws`.
- **Who may see what is decided in one small function in the hub,** tested as a table. A device gets no message, no
  count and no sign of timing for what it may not see.
- **A new device shows up on every screen** through a second topic, `devices`.
- **A model with 1.6 million random steps found two mistakes in earlier drafts of this design,** and none in the final
  one (decision 5).
- **Five questions are yours:** the cut, an update that fails because of the store, a rollback after the store was
  changed, a damaged store, and what "shows up" means for a screen that was off.
- **Windows could not be tried here.** What only Windows can show is listed, with the test that shows it.

Words used below: the **store** is the file in which the hub keeps what has to survive a restart. A **migration** is a
change of the layout of that file that a newer version brings. A **cursor** is a short text that marks a place in the
stream. A **run** is the time from one start of the hub to its stop. The **ring** is the list of the latest changes that
the hub keeps in memory.

## Context

[proposal.md](proposal.md) says why, and `specs/` what is true afterwards. What the owner decided before is in B-115,
B-113 and B-114 and is not repeated as a choice here: a WebSocket; a message carries the whole state or says "gone";
every start begins a new history; a snapshot when in doubt; the rules for `local-only`, `title` and `branch`; the
credential in the first message; the five cases of an action that is sent again.

The measure, as in B-113 and B-114: **quality before speed, but nothing that no item up to about B-209 needs.** One
user, one machine today.

Much was tried on Linux, outside of the repository: see [What was tried](#what-was-tried). **What is said about Windows
is reasoning,** and [What only Windows can show](#what-only-windows-can-show) lists it.

## Goals / Non-Goals

**Goals:** every line of "Done when"; a stream that B-105 and B-109 can build on without asking again; a store that
B-111, B-209 and B-405 can add a table to with one small migration; rules for update and rollback that are decided
before the first migration exists.

**Non-Goals:** sessions and their ids (B-109, B-201); any setting (B-111); the page side (B-105); reading the audit in
a command or a page; several hubs in one dashboard (B-706); a remote transport, pairing and expiry (Phase 7);
protection against a process of the same user (B-114, decision 1).

## Decisions

### 1. The store: `node:sqlite`, in one file (D-09)

**What `node:sqlite` is in the Node that we use**

| Question | Answer | How it is known |
|----------|--------|-----------------|
| Is it still experimental? | It is "1.2 – Release candidate" since Node 24.15.0. Before that it was "experimental", and since 22.13 it needs no flag | Read: the API description of Node 24 |
| Does it print a warning? | **No** in 24.24.0. **Yes** in 22.24.0: `ExperimentalWarning: SQLite is an experimental feature` | Tried in both |
| Which SQLite is in it? | 3.54.1 | Tried |
| Is it synchronous? | Yes. While a statement runs, the hub answers nobody. One write of an audit row took 0.06 ms here. One transaction of 2,000,000 rows took 0.8 s, and a health request waited 0.8 s | Tried |
| Does it survive a kill? | 40 kills at random moments while it wrote: the file was whole each time, and no half-written pair of rows was found | Tried, on Linux |
| Does it survive a power loss? | SQLite is built for it, with `synchronous=FULL`. It depends on a disk that does not lie about what it has written | Read. Cannot be tried here |
| Does the hub stay one file? | Yes. The bundler leaves `require("node:sqlite")` as it is | Tried |

**`engines` says `>=24`, and that also allows Node 24.0 to 24.14,** where it is still experimental and most likely
prints the warning. The trial of the installer (decision 4) proves on the real machine that the store works with the
Node that is there, before the switch. A warning would go to `logs/hub.stderr.log` and break nothing. Raising `engines`
to `>=24.15` would be cleaner, but it changes what every machine needs for the whole repository. **Not decided here:**
part 2 looks at which Node the daily machine has, and raises `engines` only if that costs nothing there.

**Compared with the other ways**

| | **`node:sqlite` (advice)** | `better-sqlite3` | SQLite built as WebAssembly | Plain files (JSON, lines) |
|---|---|---|---|---|
| Install | Nothing | A native program, built or downloaded by an install script. The rules of this repository forbid both without a named exception (ADR-0015, `pnpm-workspace.yaml`) | A package without scripts | Nothing |
| The hub stays one file | Yes | No: a `.node` file next to it | No: a `.wasm` file next to it, or a larger bundle | Yes |
| Several changes in one step | Yes | Yes | Yes | No. Each file is replaced by a rename, and two files cannot change together |
| A change of the layout | One mechanism for every later item | The same | The same | A new set of rules per file, as B-114 wrote for `devices.json` |
| Maturity | Release candidate. The file format is SQLite's own and 20 years stable | Used widely for years | Varies. Durable writes to a real file are the weak spot | Our own code |
| Speed | More than enough | A little faster | Slower | Enough for today |
| If it disappoints | See "The exit" | | | |

Plain files would be enough for this item alone. They stop being enough with B-209 (what was acknowledged or snoozed)
and B-405 (todos that must never be lost), and each of those would bring a file format with its own rules for a crash,
a rename on Windows and two versions. That is the cost that SQLite takes away.

**The exit, if `node:sqlite` disappoints.** The code that knows SQLite is one folder, `apps/hub/src/adapters/store/`,
behind interfaces that the rest of the hub uses (decision 11). The file is an ordinary SQLite file. So another driver
can open the same file, and no data has to move: first SQLite as WebAssembly, which needs no exception from the rules,
then `better-sqlite3` with a named exception. Only that folder changes.

**How the file is opened**

| Setting | Value | Why |
|---------|-------|-----|
| Journal | `WAL` | One `fsync` per change instead of two or three. After a clean stop there is one file again (tried). The other mode, `DELETE`, works too and can be chosen later without a migration |
| `synchronous` | `FULL` | A change is on the disk before the hub goes on. The key of an action has to be there before the action runs (decision 8). With `NORMAL` a power loss could lose the last changes, though never damage the file |
| Waiting for a lock (`busy_timeout`) | 1 second | Only the hub writes. A tool of the owner that looks into the file does not block it in this mode. A program that does hold it gets one second, then the request fails with `INTERNAL` and nothing ran |
| Foreign keys | On, which is the default of `node:sqlite` (tried) | |
| Tables | `STRICT` | A text can never end up in a number column |

**What this means for the event loop.** Every write is one small statement at the speed of a person who taps a button.
Nothing in this change writes in a loop. Two rules for later items, in `apps/hub/AGENTS.md`: no query without an index
on a table that grows, and cleaning up old rows in batches. Cleaning 100,000 audit rows at once took 31 ms here.

**The copy before a migration is made by SQLite itself** (`VACUUM INTO`): one complete file. Tried: copying `hub.db`
with a plain file copy while the hub runs gave a file **without any table**, because the latest changes are in
`hub.db-wal`. So the documents say: copy the store only while the hub is stopped, or take a file from `backups/`.

**Stopping within five seconds.** The order of a stop becomes: streams (decision 5, half a second at most), requests
(3 seconds, as today), the store, the log. Closing took 3 ms with a store of 14 MB. If the hub is killed by its own
limit, the next start repairs the file by itself: that is the kill that was tried 40 times.

**A virus scanner on Windows.** Reasoning: a scanner opens a file for a moment and can make an open, a write or a delete
fail. SQLite itself retries such failures for about a second on Windows. Our own code touches the file as a whole in
two places only: when it sets a damaged store aside (a rename, retried as the launcher already does) and when it
deletes an old copy (failure is a warning, the next start tries again). The folder of a store must be on a local disk:
`WAL` does not work on a network share. `M_CONTROL_STATE_DIR` could point to one, and the hub then says what is wrong.

### 2. What is in the store on day one

A table is here only when an item needs it now.

| Table | Part | Needed by | What is in it |
|-------|------|-----------|---------------|
| `store` | 2 | Decision 3 | One row: the layout number, and the oldest layout number whose hub can still use this file |
| `audit` | 2 | B-114 promised it: a device that is added must not go unseen. Part 3 adds the actions | Decision 9 |
| `action_keys` | 3 | "The same action sent twice runs once" | Decision 8. Rows live about 24 hours |

**Not in the store, and why**

| What | Where instead | Why |
|------|---------------|-----|
| Sessions | Memory. Read again from their source at each start | A copy would be stale after every restart. Whether the id of a session needs a table is B-109's and B-201's question; one small migration adds it |
| The list of changes for the stream | Memory | Every start begins a new history (decided with B-113) |
| Cursors | Nowhere. A cursor is with the client | |
| Devices and `hubId` | `devices.json` (B-114) | Decided there: a failed migration must not sign every screen out. B-114 allowed moving `hubId` here; nothing needs that |
| Shared settings | B-111 brings the table, the shape and the topic | **This differs from one line of B-114's design,** which gave the topic `settings` to B-115. A topic needs the shape of what it sends, and no setting exists yet. B-111 adds all three with one migration and one new version of the contract |
| What was acknowledged or snoozed | B-209 | |
| Titles, branches, bodies of requests | Never | ROADMAP §2.8: the hub stores metadata only |

### 3. Migrations, versions, update and rollback

**How a migration runs.** The migrations are a numbered list in the code. A new store runs all of them from the first
one, so a new and an old store take the same road. At each start, after the lock of B-104 and before the port:

1. Open the file and check it (`quick_check`: 16 ms for 200,000 rows here).
2. If its layout number is older than this hub's: make a copy in `backups/`, then run every missing migration **in one
   transaction**. Tried: when the third statement of a migration failed, the new table, the new column and the new
   number were all gone again, and the old rows were there.
3. If that fails for any reason, the store is as it was, the hub does not start, and it says why.

The two newest copies stay in `backups/`; older ones are deleted.

**The cases**

| The hub finds | What it does |
|---------------|--------------|
| No file | Makes it |
| Its own layout | Goes on |
| An older layout | Copy, migrate, go on. Fails → does not start, the store is unchanged |
| A newer layout that says "older hubs can go on" | Goes on, changes no number, and says so once in its log |
| A newer layout that says "older hubs cannot" | Does not start. The message names the two ways: forward again, or the copy from before |
| A file that is damaged or is no store | Question 4 |
| A file that cannot be opened right now (locked, no rights, disk full) | Tries for a second, then does not start. **It never treats this as damage:** the file may be perfectly good |

**Two hubs of two versions** cannot have one store: one hub per state folder is B-104's rule, and the store is opened
after that lock is taken. **The installed hub and the hub of a checkout** have two state folders, so two stores with two
layout numbers, and never touch each other's. A checkout that goes back to older code meets the cases above. For a
development store the message also says that the file can simply be deleted.

**A rollback after a newer version changed the store** (question 3). Each migration says whether a hub from before it
can still use the store. The rule for "can": the migration only adds tables, and columns that are optional or have a
default. A test checks this mechanically by comparing the tables before and after (tried: it found a renamed column, a
dropped column and a new required column without a default). The hub's own SQL always names its columns. The store
keeps the answer as a number, so an older hub can read it without knowing the newer migrations.

So after `mctl rollback`, the older hub simply runs, and what the newer hub wrote stays. Only a migration that takes
something away ends this, and an item that needs one says in its proposal what a rollback then does (the same rule as
for `devices.json` in B-114).

| | **Two numbers, and "adding only" as the normal case (advice)** | The older hub always refuses a newer store | The older hub takes the copy from before the update |
|---|---|---|---|
| After a rollback | The hub runs, with everything | No hub until the owner goes forward again | The hub runs |
| What is lost | Nothing | Nothing, but the rollback is of little use | Everything since the update: audit, keys, later settings and what was snoozed |
| Cost | About 15 lines, one test, and a line in the review rules | Nothing | A second set of rules for "which file is the real one" |

**An update that fails because of the store** (question 2). B-116 decided for now that the new version stays when its
hub does not start after the switch. With a store this can happen more often, so it is decided again:

| | **a. The new version stays (advice)** | b. The installer goes back by itself |
|---|---|---|
| What you see | The reason, that nothing in the store was changed, and the two commands: try again, or `mctl rollback` and `mctl hub start` | "Nothing was changed", and the old hub runs |
| The store | Unchanged: the transaction did not happen | The same |
| Until you act | No hub runs | The old one runs |
| Cost | **No code in the installer.** The hub ends with its reason, and `mctl hub start` and `after-switch.js` already show it | About 40 lines in the part of the installer that must not fail, a new exit code through `launch.js`, which every version shares, and a test for each step that can fail |
| Risk | You have to type two commands | A going-back that fails halfway leaves a state that is harder to explain than "the new version is current and its hub does not run" |

What makes (a) safe is new: a failed migration leaves the store exactly as the old hub left it, so going back always
works. (b) stays possible later; nothing here is in its way.

**What the trial of the installer (`--check`) tries.** It may open no port, take no lock, read no setting and touch no
file, because the hub of the other version runs meanwhile. So it makes a store **in memory**, runs every migration from
the first one, and writes and reads one row through each part that uses the store. It took 0.1 ms here. This finds: a
Node whose `node:sqlite` is missing or different, a mistake in a migration, and a bundle that lost a part.

It does **not** look at the real store. Reading it while the other hub writes would need SQLite's own shared files, so
it would touch files. The cheap trick, reading the layout number from the first 100 bytes, was tried and is wrong: the
file said 0 while the real number was 5, until the next clean stop. What `--check` cannot see, the transaction covers:
the store is unchanged, and the owner is told.

### 4. The stream: a WebSocket through the packages that the hub has

**The library.** `@hono/node-server` 2.1.13, which the hub uses, has `upgradeWebSocket`, built for the package `ws`.
`hono` 5.0.4 has the matching helper.

| | **`ws` 8.23.4 through the adapter (advice)** | `ws` with our own code for the upgrade | Our own WebSocket code |
|---|---|---|---|
| New packages | `ws` (no dependencies, no install script, published 2026-12-18), `@types/ws` for the build | The same | None |
| The gate of B-114 | **The request for the upgrade goes through the same app, so the same code checks `Host` and `Origin`** (tried) | Called by hand, a second place that can forget it | By hand |
| Code of our own | About 150 lines | About 200 | About 500, with the frames, the masks and the limits. That is where security holes are made |

`ws` has two optional native helpers. They are not installed and not needed; the bundle works without them (tried).

**How a client connects**

```
client                                   hub
  | GET /api/stream, Upgrade: websocket   |  the gate: Host, Origin. Refused → 403, connection closed
  | <------------------------------ 101   |  nothing is sent yet
  | { type: "hello", credential, cursor } |  within 2 seconds, 4 kB at most, strict
  | <-- { type: "start", … }              |  then a snapshot, or the changes since the cursor
  | <-- changed / gone …                  |
```

- **The credential is in `hello` and nowhere else,** for every client, also for `mctl`, which could set a header. One
  way is easier to get right than two (B-114, decision 2). `cursor` is `null` when the client has none.
- **At the upgrade, the gate checks what it can:** `Host` and `Origin` (checks 1 and 2 of B-114). A browser cannot send
  `Authorization` there. The other checks follow with `hello`: the credential (4), and that the device has the scope of
  at least one topic (6).
- **After `hello`, a client sends nothing more.** A second message, a message that is not JSON, or a binary one closes
  the stream. Actions go over HTTP (B-113).
- **A refused upgrade gets a status and no body,** and the connection is closed. Tried: this works only while the
  adapter is the only one that listens for upgrades. With a second listener, a refused connection got no answer and
  stayed open. A test over a real socket keeps it that way.

**How a stream ends.** The hub closes with a code, and the code says what the client should do. One table in the
contract, `STREAM_CLOSE`:

| Code | Means | The client |
|------|-------|------------|
| 4400 | `hello` was not valid, or the client sent a second message | Does not try again by itself: it is a fault in the client |
| 4401 | No credential that the hub knows, also when none came within 2 seconds, and when the device was removed while the stream ran | Gets a new credential, as after `401` over HTTP |
| 4403 | The device has the scope of no topic | Does not try again |
| 1001 | The hub stops | Connects again, with its cursor, after a growing pause |
| 1009 | A message was too large | Does not try again |
| 1013 | Too many connections, or this one read too slowly | Connects again later |
| any other, or none | The connection was lost | Connects again, with its cursor |

The codes above 4000 are the HTTP status of the same error plus 4000, so there is one rule and not two.

**Limits**

| What | Limit | Then |
|------|-------|------|
| The first message | 4 kB, within 2 seconds | Closed (1009, 4401). Tried |
| Connections that have not said `hello` yet | 16 | A new one is closed with 1013 |
| Streams of devices | 32 | The same |
| A reader that is too slow | 1 MB waiting to be sent | The connection is cut. Tried: a client that never read was cut after 270 kB in the trial, and the others went on. It connects again and goes on from its cursor |
| A connection that is dead, for example after the laptop slept | A ping every 20 seconds. No answer by the next one → cut | Tried with a shorter time: gone after two periods. A browser answers pings by itself |
| Compression | Off | Nothing to gain on one machine, and one kind of attack less |

Another user of the machine can open connections without a credential and so fill the 16 places again and again. That
user can also take the port while the hub is down (B-114, decision 1). It is the same class, and it is accepted.

**A page cannot see pings,** so it does not notice a hub that has silently gone. On one machine that cannot happen: when
the hub's process ends, the system closes the connection. For a phone (Phase 7) the hub will have to send a small
message of its own from time to time. That is a new kind of message and a new version of the contract then.

**A stop** closes every stream with 1001 first, cuts those that have not gone after half a second, and then goes on as
today. Tried with two live clients, one dead one and one idle connection: one second with a full second of patience, and
the live clients saw 1001.

**A device that is removed** has its streams closed with 4401 at once. No command removes a device yet (B-114 left that
to B-105 or B-202), so this change builds the reaction and tests it through the function that such a command will call.

**The transport behind an interface.** The part that knows what to send is `app/stream.ts`. It gets a device and a
cursor, hands back the first messages, and then calls a function for every later one. It knows nothing of WebSocket.
`adapters/stream-ws.ts` does the handshake, `hello`, the limits and the codes. A transport for other devices (B-702)
is a second adapter for the same part. Nothing more is built for it.

### 5. Cursor, run, snapshot and resume

**The ring.** The hub keeps the current state of everything it shows in memory, and the last 1,000 changes. A change
is: its number in this run, the topic, the entity **before** and the entity **after**. One megabyte at most.

**What a device gets for one change** is decided from that change alone:

| The device could see it before | It can see it after | What it sees is different | Message |
|---|---|---|---|
| no | no | | none |
| no | yes | | `changed` |
| yes | no | | `gone` |
| yes | yes | yes | `changed` |
| yes | yes | no | none |

The last row matters: a device without `content` gets no message when only a title changes, so it cannot even tell that
something happened. The first row is why a gap in the numbers is normal for a client.

**Resume** sends the changes after the cursor, one by one, through the same table. So a session that became `local-only`
while the client was away arrives as `gone`. **Snapshot** sends everything the device may see, with the cursor of that
moment.

**The hub sends a snapshot whenever it is not sure:** no cursor, a cursor of another run, one that is older than the
ring, one that is damaged.

**A cursor is sealed.** It is the number of the change, encrypted with a key that the hub makes at each start and keeps
in memory only (AES-256-GCM from Node, 46 characters). This gives three things at once:

- **It names the run,** as decided with B-113: a cursor of another run cannot be opened, so the client gets a snapshot.
- **A damaged or made-up cursor is noticed,** and gets a snapshot.
- **A client cannot read the number.** Otherwise a device elsewhere could count the changes that it was not shown, which
  is a little knowledge about sessions that it may not see.

It costs about 15 lines, and no contract: "only the hub can read it" is what the contract says already.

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

### 6. Who may see what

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

**A session whose visibility changes while a stream runs** is the table of decision 5: `gone` when it leaves, `changed`
when it comes or when title and branch appear or disappear.

**What a device can still learn about what it may not see**

| What | Learns | |
|------|--------|---|
| A message, a count, a number in the cursor | Nothing | Decisions 5 and 6 |
| The moment of a hidden change | Nothing: no message is sent | |
| `start` with `resumed: false` after a short break | That more than 1,000 changes happened meanwhile, of all kinds together | Accepted. It needs a very busy hub, and says nothing about which sessions |
| How fast the hub answers | In theory, that it is busy | Accepted |
| `hubId` and `contractVersion` in `start` | Both | Any device that is signed in may know them |

Today every device is on this machine, so the rows for "elsewhere" have no real device yet. They are tested with a
device that the test makes.

### 7. A device that signs in shows up on every screen

**A second topic, `devices`,** with the scope `admin`. Its entity is what the hub knows about a device and may show:
`hubId`, `id`, `client` (the kind: command line, browser, other), `place`, `scopes` and `createdAt`. Never a credential
or its digest.

| When | What goes over the stream | To whom |
|------|---------------------------|---------|
| A browser trades its code, or the channel hands out a credential that stays (hooks, B-202) | `changed` on `devices`, with the new device | Every stream of a device with `admin`. Today that is every dashboard |
| A device is removed | `gone` | The same |
| A stream starts or resumes | The devices are in the snapshot, or the changes arrive on resume | |

The device of the command line is in the list from the start and does not "sign in": its credential is made anew at
each start of the hub (B-114).

**A screen that was off at that moment** gets the full list the next time it connects, each device with `createdAt`.
The page remembers, in its own browser, which devices it has shown as new, and marks the others until the owner taps the
note away. That is B-105's work and needs nothing more from the hub. The lasting record is the audit (decision 9).

| | **Each screen remembers for itself (advice)** | The hub remembers that the owner has seen it |
|---|---|---|
| What you notice | A note on every screen, until you tap it away on that screen | One tap anywhere clears it everywhere |
| Cost in the contract | One shape, one topic, one more key in the snapshot | The same, plus an action "seen" and a table for it |
| Fits | Now | With B-209, where "needs me" and "got it" are built anyway. A new device can become one of those items then |

**Why `admin`.** The list says which devices exist and what each may do. A phone that only shows status (Phase 7) has
no need for it. Every dashboard has `admin` today. The command line does not, and asks the local channel instead.

**What it costs in the contract:** version 3 has `KnownDevice`, the topic, `devices` in the snapshot, and two more
kinds of message. Whether `Device` (B-113) and `KnownDevice` become one shape is for the implementer to settle against
the code of B-114.

### 8. Actions that never run twice (part 3)

Every route with `POST` and a scope is an action. `POST /api/sign-in` is public and is none (B-114).

**The order of a request:** the gate, the check of the body, and only then the key. So a request that was refused
before it ran (not signed in, no scope, not valid) does not use its key up.

| The hub finds for this device and key | It does |
|---|---|
| Nothing | Writes the key with "running" to the store, **and waits until that is on the disk.** Then it runs the action, writes the answer next to the key, and answers |
| The same route and body, finished | Sends the stored answer, also when that was an error. Nothing runs |
| The same, still running in this run | Waits for the first one and sends its answer |
| The same, "running" from an earlier run | `OUTCOME_UNKNOWN`, stored as its answer from then on. Nothing runs |
| Another route or another body | `IDEMPOTENCY_KEY_REUSED`. Nothing runs |

- **A key belongs to a device:** the key of the table is the pair. Another device with the same key is a different row.
- **The body is compared by a digest** (SHA-256 of the body after it was read, with its fields in a fixed order). The
  body itself is never stored: later it can be a prompt.
- **The answer is stored for a day, so it may hold no content.** Rule for whoever writes an action, in
  `apps/hub/AGENTS.md` and in the review rules: an answer names ids and states, never a title, a branch or a text.
- **Kept for 24 hours.** Older rows are deleted at the start and once an hour, so a key lives 24 to 25 hours.
- **A stop in the middle.** An action gets the three seconds that every request gets. If it has not finished, its row
  stays "running", and that is exactly the fourth row of the table after the next start.

**How this is proven without a fake action.** Nothing that is shipped pretends to be an action. The mechanism is in
the one place that every route passes (`adapters/api.ts`), and the tests give it routes of their own, as B-104's tests
do already (`apps/hub/test/routes.ts`). For the stop in the middle, a test starts the hub that tests use
(`apps/hub/test/trial-hub.ts`) with a slow action, stops it, starts it again and sends the key again. The first real
action is one changed setting (B-111) or one "got it" (B-209), and its own tests then run through the same code.

### 9. The audit

One row for each thing that must not go unseen. Part 2 writes the devices, part 3 the actions.

| Field | Example | |
|-------|---------|---|
| `at` | a time in UTC | |
| `kind` | `device-added`, `device-removed`, `action` | |
| `deviceId`, `client`, `place` | who did it. For `device-added`, the new device | The audit names the device |
| `action` | the name of the route | Only for an action |
| `key` | the idempotency key | A random id. It links the row to a request |
| `outcome` | `ok`, the code of an error, or `unknown` | Empty while the action runs. A crash leaves it empty, which is honest |
| `subject` | ids that the action names, such as a session | Only fields that the action lists as safe, and only ids and values from closed lists |

**It never holds** a body, a title, a branch, a credential, a code or a digest of one. That is by construction: nothing
gets in that is not on the list above.

**One action, one row,** written in the same step as its key. A repeated request finds the key and writes nothing.

**Kept for one year,** cleaned once a day. At a hundred actions a day that is about 3 MB. Shortening it later loses
nothing that is not lost anyway; this is a default, and one word from the owner changes it.

**Reading it.** No command and no page yet: no item needs one, and the file can be read with any SQLite tool while the
hub runs. `mctl hub audit` is a small item for the day somebody wants it.

**An agent with a shell can delete the store,** as it can do everything else that the owner can (B-114, decision 1).
The audit makes the honest path visible. It is no proof against somebody who is the owner's own account.

### 10. The contract

**Version 3** (B-114 takes 2). No route is added to `ROUTES`, and no error code.

| New | What |
|-----|------|
| `StreamHello` | `type: "hello"`, `credential`, `cursor` (a text or `null`). Strict, as everything that the hub receives |
| `KnownDevice` | Decision 7 |
| The topic `devices` | Scope `admin` |
| `StreamSnapshot.devices` | One more key. Empty for a device without `admin` |
| `changed` and `gone` for `devices` | Two more kinds of message |
| `STREAM` | The path `/api/stream`, and `STREAM_CLOSE` with the codes of decision 4 |

**Additive or breaking?** By the rule of this repository every change raises the version, and a page of another version
loads itself again (B-113). For a client that somebody else might write: the new key and the new shapes add; the two new
kinds of message are a value that an older client does not know, so it treats the hub as another version. No client
exists yet. B-105 is the first.

**What is hard to change later**

| What | Why it is hard | Decision |
|------|----------------|----------|
| The credential in the first message, and `hello` as the only message of a client | Every client is written against it | 4 |
| The close codes, above all 4401 = "get a new credential" | Every client decides by them whether to try again | 4 |
| A message is the whole state or `gone`; no merging; a snapshot when in doubt | Since B-113. Clients rely on "what I have is right" | 5 |
| "No message" for what a device may not see | Loosening it later tells devices more, and cannot be taken back from data they have | 5, 6 |
| The table of who sees what | It is the promise to a client whose sessions are `local-only` (D-15) | 6 |
| The file `hub.db`, its name and that it is SQLite | Older and newer hubs open it after an update and a rollback | 1 |
| The two numbers in the store, and "adding only" as the normal case | A rollback relies on them from the second layout on | 3 |
| The five answers to a repeated action | Since B-113. Clients repeat requests relying on them | 8 |
| What an audit row may hold | Rows stay for a year | 9 |

**Not a contract:** the form of a cursor, the size of the ring, the limits of decision 4 (a client must cope with being
cut at any time anyway), the journal mode, how long keys are kept beyond 24 hours, and the tables themselves.

### 11. Layout

```
packages/contracts/src/stream.ts            StreamHello, the topic devices, STREAM, STREAM_CLOSE
packages/contracts/src/access.ts            KnownDevice

apps/hub/src/domain/view.ts                 viewOf(): who may see what, pure
apps/hub/src/domain/changes.ts              the ring; what one change means for one device, pure
apps/hub/src/app/board.ts                   the current state per topic; the default of sensitivity
apps/hub/src/app/stream.ts                  start, snapshot or resume, then changes; knows no WebSocket
apps/hub/src/adapters/stream-ws.ts          the handshake, hello, limits, pings, close codes
apps/hub/src/adapters/cursor.ts             sealing and opening a cursor
apps/hub/src/adapters/server.ts             a stop ends streams first

apps/hub/src/app/audit.ts, action-keys.ts   the interfaces that the rest of the hub uses (part 2, part 3)
apps/hub/src/adapters/store/                node:sqlite, the migrations, the copies; nothing else knows SQL
apps/hub/src/check.ts                       the store in memory
apps/hub/src/adapters/api.ts                the key of an action, before its handler (part 3)
```

## The cut

**On paper this is an M. It is an L:** three subjects with different risks (a network protocol, a file that outlives
versions, and a guarantee about requests), a new dependency, a new version of the contract, and changes to four specs.
One pull request would be around 3,000 lines with tests, and its review would have to hold all three in mind.

| | What is in it | Size | Risk | Who waits for it |
|---|---|---|---|---|
| **Part 1: the stream** | Decisions 4 to 7 and 10: the WebSocket, the gate at the upgrade, `hello`, cursor and ring, who sees what, the topic `devices`, the limits, the stop. Contract version 3, `ws` | M | A protocol that clients build on. Mostly tried here | **B-105, B-109,** B-201 |
| **Part 2: the store** | Decisions 1 to 3 and 9: `node:sqlite`, migrations, copies, the cases of a start, `--check`, update and rollback, the audit of devices. The ADR for D-09 | M | Files on Windows, and rules that outlive versions | B-111, B-209 (through part 3) |
| **Part 3: actions** | Decision 8, and the actions in the audit. The first real migration | S | Little: one place in `api.ts` and one table | B-111, B-209 |

**Order and dependencies**

```
B-114 ──► part 1 (stream) ──► B-105 ──► B-109 …
     └──► part 2 (store)  ──► part 3 (actions) ──► B-111, B-209
```

Parts 1 and 2 touch different files, apart from `server.ts` and `hub.ts` for the stop and one line each in the specs, so
they can be built one after the other without waiting for B-105, or part 2 next to B-105.

| Way | Good | Bad |
|-----|------|-----|
| A. One item, as it is | One round | An L: a long review, and B-105 waits for a store that it does not use |
| B. Two: the stream, and the store with actions | Fewer rounds than C | The second is an M with two subjects, and the Windows risk and the request guarantee are reviewed together |
| **C. Three, as above (advice)** | Each can be verified alone. B-105 starts after part 1. Part 3 is the first migration of a store that exists, which is a real test of part 2 | Three rounds of review and three archived changes |
| D. The stream now, the store when B-111 needs it | The least work now | D-09 stays open, and the audit that B-114 promised "from B-115 on" comes later |

**Advice: C.** B-115 keeps its number for part 1, so the dependencies of B-105, B-109 and B-201 stay right. Parts 2 and 3
get new numbers; B-111 then depends on part 3. This change is split with it: it keeps the stream, and the deltas for the
store and for actions move into two changes of their own, unchanged. `tasks.md` has a table that says for every
requirement which part it belongs to.

**What B-105 and B-109 really wait for:** part 1, and nothing of parts 2 and 3. B-109 may need one table for the ids of
sessions; that is its own small migration, if part 2 is merged by then, or a derived id if not.

## Tests and the time of CI on Windows

**Which tests need a real process, and which do not**

| Test | Kind | Why |
|------|------|-----|
| Who sees what; the ring; one change for one device; the model with fixed seeds | Unit, no file and no port | Pure functions |
| The cursor: sealed, opened, damaged, of another key | Unit | |
| Migrations: from nothing, from each older layout, one that fails, "adding only" | Unit, with a store in memory and one in a temporary folder | No process needed |
| The cases of a start: newer, newer and not usable, damaged, cut off, locked by another reader | Integration in the test's own process, with files | Needs real files, no hub |
| The stream over a real port: the refusals at the upgrade over a raw socket, `hello`, the two seconds, the limits, a slow reader, a dead one, a removed device, the stop | Integration in the test's own process, as `server.int.test.ts` today | Needs real sockets. The times are parameters, so only one test waits two real seconds |
| Actions: the five cases, two requests at the same moment | Integration in the test's own process, with routes of the test | |
| **A hub that is killed while it writes, and started again** | Real process | Only a kill shows it |
| **A lost connection that resumes; a restart that gives a snapshot; a stop that ends streams in time** | Real process | "Done when" asks for it through a real hub |
| **A stop in the middle of an action, then `OUTCOME_UNKNOWN`** | Real process | |
| **After a stop, the state folder can be deleted** | Real process | On Windows this proves that every file was closed |
| `--check` with the store in memory, next to a hub that runs | Real process, 75 ms today | Exists; gets one more assertion |
| The installer with a hub that fails because of its store | Real process, with the stand-in for the hub that `install-update.int.test.ts` has | |

Tests of the client side use the `WebSocket` that Node 24 has, so no package is needed for them.

**The seconds, estimated.** A start of the trial hub costs about half a second on Linux and more on Windows; B-116
measured 12 seconds more for its file with many hub starts, on four workers.

| Part | Real hub starts | More on Windows, estimated |
|------|-----------------|----------------------------|
| 1 | about 4 | 10 to 15 s |
| 2 | about 5, and one install with a stand-in | 10 to 20 s |
| 3 | about 2 | 5 to 10 s |
| **All** | | **25 to 45 s** |

These are estimates from other people's measurements, not measurements of this code. The job has 10 minutes and takes 5
to 7 today, so it fits, but it eats into what is left; the proposal for the CI time (the other half of this item's
first sentence) matters more with it. Each part measures its own tests in its handoff, and gets three full runs of CI on
its last commit (`cloud.md`).

## What depends on B-114

B-114 is being built on `b-114-access-and-settings` (#49) while this is written. Its approved design was read
(decisions 2, 5, 6 and 10); its code does not exist yet. The deltas here are written as if it were merged.

| What | If B-114 lands differently |
|------|----------------------------|
| `decide()` takes the facts of a request and of a device (its decision 6) | Part 1 needs to call checks 1 and 2 at the upgrade, and 4 and 6 with `hello`. If it is one function that wants everything at once, part 1 asks for it in two steps, or calls it twice |
| The gate treats `/api/stream` at the upgrade as a path that needs no `Authorization` | It must: a browser cannot send one. Part 1 adds that, in `api.ts` |
| The gate compares the target of the request for an upgrade too | Tried here with a simple gate: a whole foreign address as the target was accepted. B-114's own check of the target has to see upgrades. A test in part 1 holds it |
| `devices.json` has `client` and `createdAt` per device, and the list in memory can tell when a device is added or removed | `KnownDevice` needs both fields and both moments. If `createdAt` is missing for the device of the command line, the time of the start is used |
| The contract is at version 2, with `SignIn` and `SignedIn` | This change takes the next number, whatever it is |
| The requirements "Every route and every topic declares its scope" and "An action carries an idempotency key" are changed by B-114 | This change does not modify them. It adds requirements next to them |
| `hub status` has a line for lost devices | The line for a replaced store follows the same form |

When B-114 is archived, the implementer of part 1 reads its code first, merges `main`, and adjusts these points before
writing a test.

## What was tried

On Linux, Node 24.24.0 (and 22.24.0 for the warning), `hono` 5.0.4 and `@hono/node-server` 2.1.13 as in this
repository, `ws` 8.23.4, `@vercel/ncc` 0.38.3. Small programs in a folder under `/tmp`, outside of the repository. No
hub of m-control was started. The disk was a virtual one, so the times say "fast enough", not what a laptop will show.

| Tried | Result |
|-------|--------|
| Loading `node:sqlite` in Node 24.24.0 and 22.24.0 | No warning in 24; `ExperimentalWarning` in 22. SQLite 3.54.1. Foreign keys are on by default |
| Journal modes, with 200 single writes each | `WAL` with `FULL`: 0.06 ms a write. `DELETE` with `FULL`: 0.19 ms. `WAL` with `NORMAL`: 0.006 ms |
| A writer killed 40 times at random moments, in `WAL` and in `DELETE` | The file was whole every time, and two tables that are written together never differed. After a kill, `hub.db-wal` and `hub.db-shm` stay; the next clean stop leaves `hub.db` alone |
| A migration whose third statement fails | The new table, the new column and the new layout number were all undone; the old rows were there |
| A check for "adding only", by comparing the tables before and after | A new table, an optional column and a required column with a default pass. A renamed column, a dropped one and a required one without a default are named |
| A second process that writes while the first holds a change open | "database is locked" after its waiting time. It could still read |
| A plain copy of `hub.db` while it is open | **No table in the copy.** A copy made by SQLite (`VACUUM INTO`, `backup()`) was complete; so was a plain copy after a clean stop |
| A file that is no database; an empty file; a file with a damaged page; a file cut off | The first fails at the first statement with a clear code. An empty file is a new store. **The damaged page was not noticed by a normal read,** only by `quick_check` |
| The layout number in the first 100 bytes of the file | Said 0 while the real number was 5, until a checkpoint. Not usable for `--check` |
| A store in memory with a migration | 0.1 ms, no file |
| A store with 200,000 audit rows (14 MB) | Open 0.3 ms, `quick_check` 16 ms, a copy 26 ms, a clean close 3 ms, deleting 100,000 old rows 31 ms |
| One transaction of 2,000,000 rows while health is asked | 0.8 s, and health waited 0.8 s. The hub answers nobody while SQLite works |
| `upgradeWebSocket` of the adapter with `ws`, and a gate before all routes | The request for the upgrade passes the gate. Refused with 403 and closed: a foreign `Origin`, the `Origin` of another port, `Host: localhost`, two `Host` lines. An unknown path: 404. A plain `GET` of the stream: 404 |
| The same with a second listener for upgrades on the server | A refused upgrade got no answer and stayed open |
| A whole foreign address as the target of the upgrade, with a gate that only looks at `Host` | Accepted. The gate of B-114 has to check the target there too |
| `hello`: good, none, a wrong credential, no JSON, 5 kB, and a second message | Open; closed after 2.0 s; closed at once with the code of decision 4; 1009; closed |
| A client that never reads, flooded with messages | Cut when 270 kB waited (limit 256 kB in the trial); another client stayed open |
| A client that answers no ping, with 0.6 s between pings | Cut after 1.2 s |
| A stop with two live streams, a dead one and an idle connection | 1.0 s with one second of patience. The live clients saw 1001 |
| The bundle: `ws`, `node:sqlite`, Hono and the adapter through `ncc` | One file of 111 kB, and it runs. `node:sqlite` stays a `require` |
| `ws` 8.23.4 installed with the 7-day rule of this repository | Installed. No dependency, no install script |
| The model of decision 5 | The table there |
| A sealed cursor | 46 characters. 10,000 of them in 66 ms. Two for the same place differ |

**Only read or reasoned, not tried:** that `node:sqlite` is a release candidate since 24.15.0 (the API description of
Node); what Node 24.0 to 24.14 print; a power loss; everything about Windows; a virus scanner; a network share; that a
browser answers pings and shows the close codes above 4000 to a page (the standard says so); that zod can build the
union of messages with two kinds of `changed` (decision 7) in a way that the generator of the schema file accepts. The
last one is the first thing part 1 tries.

## What only Windows can show

| What | How |
|------|-----|
| The store: made, migrated, copied, closed; after a stop the state folder can be deleted | The tests of part 2 run there in CI. The last one fails if any file is still open |
| A hub killed while it writes, then started | A test with a real process, on both systems |
| Setting a damaged store aside while another program reads it | A test with a reader that holds the file, as B-114 has for `devices.json` |
| The stream, its limits and its stop | The tests of part 1 run there in CI |
| **Not in CI:** a real virus scanner; a laptop that sleeps with a dashboard open; a power loss | By hand, on the daily machine, as a line of O-15. For sleep: the dashboard shows the right state within a few seconds of waking, which is B-105's check |

## Documents

- **D-09 becomes "Decided"** in `docs/ROADMAP.md`, and gets an ADR with decision 1 and its table (`write-adr`), in
  part 2. The register says that a decision becomes an ADR.
- **ADR-0016** gets a dated note: what an update and a rollback do with the store (decision 3).
- **ADR-0015** gets a dated note: the stream, and that the transport is one adapter.
- `apps/hub/AGENTS.md`: the order of a start and of a stop with the store and the streams; the rules for a migration
  ("adding only" is the normal case; one transaction; name your columns); the rule for the answer of an action.
- `REVIEW.md`: a migration that takes something away needs its own answer for a rollback; an answer of an action holds
  no content.
- `CHANGELOG.md`, and ROADMAP §3 for the rows of the seams that are built now.

## Risks / Trade-offs

- **`node:sqlite` is a release candidate, not stable.** → One folder knows it, the file is plain SQLite, and the exit is
  another driver for the same file (decision 1).
- **A long query stops the whole hub.** → Small statements only, an index for every table that grows, cleaning in
  batches. Rules in the guide of the hub; nothing here is slow.
- **A store that is damaged without anybody noticing.** → `quick_check` at every start. It costs milliseconds.
- **The limits of the stream are guesses.** → They are no contract, and one line each.
- **A dashboard that is silently cut off from the hub** cannot happen on one machine, but can on a phone. → Named for
  Phase 7, with what it costs then.
- **Part 3 has no real caller until B-111 or B-209.** → Tests with routes of their own through the real code path. The
  first real action brings its own.
- **The stream has no client in the repository until B-105.** → Tests with Node's own `WebSocket`, and B-105 follows.
- **Three more files in the state folder while the hub runs,** and a plain copy of one of them is useless. → Said in
  the README; the hub makes its own copies.
- **B-114 is not merged.** → "What depends on B-114" above.

## Open Questions

Five questions for the owner. Each has the advice first.

**1. Do you agree to cut the item into three?**

| | What it leads to |
|---|---|
| **a. Three parts (advice)** | The stream first, then B-105 can start. Then the store, then actions. Three reviews. Two new numbers in the backlog |
| b. Two parts | The stream, then the store together with actions. Two reviews, the second one larger |
| c. One item | One large review. B-105 waits for all of it |

**2. An update whose new hub cannot use the store: does the new version stay?** The store is never changed in that
case; that is new.

| | What you notice |
|---|---|
| **a. It stays (advice)** | The installer says why and that nothing in the store was changed. No hub runs until you type `mctl hub start` again, or `mctl rollback` and `mctl hub start`. No new code in the installer |
| b. The installer goes back by itself | The old hub runs again without you. About 40 lines in the part of the installer that must never fail, and a going-back that can fail halfway |

**3. After `mctl rollback`, the older hub finds a store that the newer one changed. What then?**

| | What you notice | What is lost |
|---|---|---|
| **a. It goes on, as long as the newer version only added things (advice)** | The older hub runs, with everything. A later version that has to take something away says so in its own proposal | Nothing |
| b. It always refuses | No hub until you go forward again | Nothing, but a rollback then gives you the old `mctl` without a hub |
| c. It takes the copy from before the update | The older hub runs | Everything the hub recorded since the update |

**4. The store is damaged (a disk fault, or a program that wrote into it). What does the hub do at its start?**

| | What you notice | What is lost |
|---|---|---|
| **a. It sets the file aside, starts with an empty store, and says so (advice)** | The dashboard works. `mctl hub status` says that the store was replaced and where the old file is, until the next start | The audit so far, though the file is kept. Later: shared settings and what was snoozed, which fall back to their defaults. An action sent in the last day could run a second time if it is sent again |
| b. It does not start | No dashboard until you move the file away by hand, or put a copy from `backups/` in its place | Nothing by itself |

This is the same choice as for `devices.json` in B-114, where the hub starts without it: a status board that is gone
is worse than a list that is empty. A file that is only locked or cannot be read for a moment is never treated this way.

**5. "A device that signs in shows up on every screen": is this what you meant?** A screen that is on shows a note at
once. A screen that was off shows it when it is back. The note stays on each screen until you tap it away there.

| | What you notice |
|---|---|
| **a. Yes, each screen remembers for itself (advice)** | You may tap the same note away on three screens |
| b. One tap anywhere clears it everywhere | Needs the hub to remember it. Better built with B-209, as one more thing that "needs me". Until then it would work as in (a) |

**Decided here without a question, each changed by one word from you:** the audit is kept for one year; no command
shows it yet; the hub's own copies of the store are the two newest.
